import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { EnemyFleet } from './enemyFleet'

/** Every module of enemy or boss geometry and materials: each ships in the core (`SharedEnemyAssets`) or one world's chunk. */
const ASSET_MODULES = import.meta.glob<Record<string, unknown>>(['./*Assets.ts', './drakeRoar.ts', '../bosses/*Assets.ts'], { eager: true })

const warmable = (v: unknown): boolean => v instanceof THREE.Material || v instanceof EnemyFleet || v instanceof THREE.Mesh

describe('ShaderWarmup lists (#1188)', () => {
  it.each(Object.keys(ASSET_MODULES))('%s lists every material, fleet and specimen it exports in its one *_WARMUP, and has none with nothing to warm', (path) => {
    const exports = ASSET_MODULES[path]
    const lists = Object.keys(exports).filter((name) => name.endsWith('_WARMUP'))
    const warms = Object.entries(exports).some(([name, value]) => !name.endsWith('_WARMUP') && [value].flat().some(warmable))
    expect(lists).toHaveLength(warms ? 1 : 0)
    if (!warms) return
    const listed = new Set((exports[lists[0]] as unknown[]).flat())
    const missing = Object.entries(exports)
      .filter(([name, value]) => name !== lists[0] && [value].flat().some((v) => warmable(v) && !listed.has(v)))
      .map(([name]) => name)
    expect(missing).toEqual([])
  })
})
