import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** The spawner, `EnemyBase` and `LevelScene` ship in shared JS (`budgets.json` `sharedJsGzipKB`): a world's rules reach them as a `BiomeDefinition` spec, never an import. */
describe('what the shared spawner imports', () => {
  it.each(['EnemySpawner.tsx', 'waveEnemies.ts', 'wavePlacement.ts', 'spawnRun.ts', 'spawnRun.hot.ts', '../enemies/EnemyBase.tsx', '../../canvas/LevelScene.tsx'])("takes no value from a biome's folder or the city's surveillance in %s", (file) => {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8')
    const valueImports = src.split('\n').filter((l) => /^import (?!type )/.test(l))
    expect(valueImports.filter((l) => /biomes\/|\/surveillance'/.test(l))).toEqual([])
  })
})
