import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { getAllLevels } from '@/levels/LevelRegistry'
import { BIOME_TYPES } from '@/types/level'
import { BIOMES } from './biomeRegistry'
import { forgetWorldFailures, loadedWorld, loadWorld, WORLD_CHUNKS, type World } from './worlds'

describe('world chunks (#862)', () => {
  it.each(BIOME_TYPES)('%s: its world holds its biome and every enemy, bystander and boss its levels spawn', async (biome) => {
    const { world } = await WORLD_CHUNKS[biome]()
    expect(world.biome).toBe(BIOMES[biome])
    const needed = getAllLevels()
      .filter((level) => level.biome === biome)
      .flatMap((level) => [
        ...level.enemies.flatMap((wave) => [wave.type, ...(wave.bystanders ? [wave.bystanders.type] : [])]),
        ...(level.boss ? [level.boss.type] : []),
      ])
    const held = [...Object.keys(world.enemies), ...Object.keys(world.bosses)]
    expect(needed.filter((type) => !held.includes(type))).toEqual([])
  })

  it('no game module imports the all-biome registries or every ride: a world reaches the game only through its chunk', () => {
    const src = join(__dirname, '../..')
    const registries = /from '[^']*\/(biomeRegistry|enemyComponents|bossComponents|shippedLevels)'/
    const offenders: string[] = []
    for (const entry of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry) || entry.startsWith('dev/')) continue
      if (registries.test(readFileSync(join(src, entry), 'utf8'))) offenders.push(entry)
    }
    expect(offenders).toEqual([])
  })

  it.each(BIOME_TYPES)('%s: its warmup holds the *_WARMUP of every asset module its enemies and boss import (#1211)', async (biome) => {
    const { world } = await WORLD_CHUNKS[biome]()
    const warmed = new Set<unknown>(world.warmup)
    // Every enemy can reach the stone (`hitFlash.ts`), but only the Medusa's gaze puts it on one, and she is the gym's (#2558).
    const drawable = castAssetModules(biome).filter((path) => biome === 'gym' || !path.endsWith('/stoneAssets.ts'))
    const missing = drawable.filter((path) =>
      Object.entries(ASSET_MODULES[path]).some(([name, list]) => name.endsWith('_WARMUP') && (list as unknown[]).some((v) => !warmed.has(v))))
    expect(missing).toEqual([])
  })
})

const SRC = join(__dirname, '../..')

/** Every module of enemy or boss geometry and materials a world can ship (`warmable.test.ts`); the core's `SharedEnemyAssets` is warmed by the core. */
const ASSET_MODULES = import.meta.glob<Record<string, unknown>>(
  ['../../entities/enemies/*Assets.ts', '../../entities/enemies/drakeRoar.ts', '../../entities/bosses/*Assets.ts', '!../../entities/enemies/SharedEnemyAssets.ts'],
  { eager: true },
)

/** The asset modules (as `ASSET_MODULES` keys) a world's enemy and boss components reach through their imports under `src/entities/`. */
function castAssetModules(biome: string): string[] {
  const imports = (file: string): string[] =>
    [...readFileSync(file, 'utf8').matchAll(/^import (?!type )[^']*'(@\/entities\/[^']+|\.{1,2}\/[^']+)'/gm)].map(([, spec]) =>
      spec.startsWith('@/') ? join(SRC, spec.slice(2)) : join(dirname(file), spec))
  const resolve = (base: string): string | undefined => [`${base}.ts`, `${base}.tsx`].find((f) => existsSync(f))
  const queue = [join(SRC, 'levels/environments/biomes', biome, 'world.ts')]
  const seen = new Set<string>()
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file) || (seen.size > 0 && !file.startsWith(join(SRC, 'entities')))) continue
    seen.add(file)
    queue.push(...imports(file).map(resolve).filter((f) => f !== undefined))
  }
  return [...seen].map((f) => relative(__dirname, f).replace(/\\/g, '/')).filter((key) => key in ASSET_MODULES)
}

describe('loadWorld (#889)', () => {
  it('a world chunk that fails stays failed for the render waiting on it, until the boundary forgets it', async () => {
    const real = WORLD_CHUNKS.gym
    const offline = vi.fn(() => Promise.reject<{ world: World }>(new Error('offline')))
    WORLD_CHUNKS.gym = offline
    try {
      const first = loadWorld('gym')
      await expect(first).rejects.toThrow('offline')
      expect(offline).toHaveBeenCalledTimes(1)
      // After it settles, the next render still reads the same rejection (and throws it to `LevelSceneBoundary`),
      // instead of a fresh promise that suspends again.
      expect(loadWorld('gym')).toBe(first)
      expect(offline).toHaveBeenCalledTimes(1)

      forgetWorldFailures()
      WORLD_CHUNKS.gym = real
      const world = await loadWorld('gym')
      expect(loadedWorld('gym')).toBe(world)
    } finally {
      WORLD_CHUNKS.gym = real
    }
  })

  it('forgetting failures keeps a load still in flight', async () => {
    const real = WORLD_CHUNKS.desert
    let arrive: (m: { world: World }) => void = () => {}
    const slow = vi.fn(() => new Promise<{ world: World }>(resolve => (arrive = resolve)))
    WORLD_CHUNKS.desert = slow
    try {
      const pending = loadWorld('desert')
      forgetWorldFailures()
      expect(loadWorld('desert')).toBe(pending)
      const { world } = await real()
      arrive({ world })
      await expect(pending).resolves.toBe(world)
      expect(slow).toHaveBeenCalledTimes(1)
    } finally {
      WORLD_CHUNKS.desert = real
    }
  })
})
