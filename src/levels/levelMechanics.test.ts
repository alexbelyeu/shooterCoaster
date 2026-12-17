import { existsSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getAllLevels } from './LevelRegistry'
import { runMechanics, worldMechanics, type LevelMechanic } from './levelMechanics'

const BIOMES = 'src/levels/environments/biomes'
const stub = (flags: Partial<LevelMechanic> = {}): LevelMechanic => ({ Component: () => null, ...flags })

describe('level mechanics (#1726)', () => {
  it("every mechanic a level lists is a module in its own world's mechanics/ folder", () => {
    for (const level of getAllLevels()) {
      for (const id of Object.keys(level.mechanics ?? {})) {
        expect(existsSync(`${BIOMES}/${level.biome}/mechanics/${id}.ts`), `${level.id}: ${id}`).toBe(true)
      }
    }
  })

  it('every mechanics/ module is listed by a level of its world (none ships unused)', () => {
    for (const biome of readdirSync(BIOMES)) {
      const dir = `${BIOMES}/${biome}/mechanics`
      if (!existsSync(dir)) continue
      for (const file of readdirSync(dir).filter((f) => !f.endsWith('.test.ts'))) {
        const id = file.replace(/\.ts$/, '')
        expect(getAllLevels().some((l) => l.biome === biome && id in (l.mechanics ?? {})), `${biome}/${id}`).toBe(true)
      }
    }
  })

  it('keys a world by file name', () => {
    const a = stub()
    expect(worldMechanics({ './mechanics/mammoth.ts': a })).toEqual({ mammoth: a })
  })

  it('mounts what the level lists, less the day-only ones at night and the ones Boss Rush leaves out', () => {
    const world = { day: stub({ dayOnly: true }), stage: stub({ notInBossRush: true }), always: stub() }
    const wanted = { day: true, stage: true, always: true } as never
    const ids = (run: { bossOnly: boolean; night: boolean }) => runMechanics('l', wanted, world, run).map((m) => m.id)
    expect(ids({ bossOnly: false, night: false })).toEqual(['day', 'stage', 'always'])
    expect(ids({ bossOnly: false, night: true })).toEqual(['stage', 'always'])
    expect(ids({ bossOnly: true, night: false })).toEqual(['day', 'always'])
    expect(runMechanics('l', undefined, world, { bossOnly: false, night: false })).toEqual([])
  })

  it('throws on a mechanic its world lacks, which would silently never mount', () => {
    expect(() => runMechanics('l', { gone: true } as never, {}, { bossOnly: false, night: false })).toThrow(/gone/)
  })
})
