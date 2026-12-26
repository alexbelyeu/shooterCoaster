import { describe, expect, it } from 'vitest'
import { TEMPLE, templeToWorld, templeTurn, worldToTemple } from './config'
import { pathDistance } from './foliage'
import { createGroundMaterial } from './jungleShaders'
import { ATMOSPHERES } from '../../atmosphere'
import { NIGHT_ATMOSPHERES } from '../../nightPreset'

describe('the temple model frame', () => {
  it('round-trips a point world → model → world and model → world → model', () => {
    let worst = 0
    for (let i = 0; i < 64; i++) {
      const x = Math.sin(i * 1.7) * 2000
      const z = Math.cos(i * 2.3) * 2000
      const m = worldToTemple(x, z)
      const w = templeToWorld(m.x, m.z)
      const p = templeToWorld(x, z)
      const back = worldToTemple(p.x, p.z)
      worst = Math.max(worst, Math.hypot(w.x - x, w.z - z), Math.hypot(back.x - x, back.z - z))
    }
    expect(worst).toBeLessThan(1e-9)
  })

  it('stands the model at the temple, its stair (+z) facing the origin', () => {
    expect(templeToWorld(0, 0)).toEqual({ x: TEMPLE.x, z: TEMPLE.z })
    const stair = templeTurn(0, 1)
    const toOrigin = Math.hypot(TEMPLE.x, TEMPLE.z)
    expect(stair.x).toBeCloseTo(-TEMPLE.x / toOrigin, 9)
    expect(stair.z).toBeCloseTo(-TEMPLE.z / toOrigin, 9)
  })
})

describe('the jungle is daylit by day and moonlit by night (#2355)', () => {
  const ground = (atmosphere: Parameters<typeof createGroundMaterial>[0]) => {
    const material = createGroundMaterial(atmosphere)
    const shader = { uniforms: {}, vertexShader: '#include <common>', fragmentShader: '#include <common>\n#include <lights_fragment_end>' }
    material.onBeforeCompile(shader as never, null as never)
    material.dispose()
    return { brightness: material.color.g, shader: shader.fragmentShader }
  }

  it('breaks the sun into patches by day, leaving the sky light alone', () => {
    const day = ground(ATMOSPHERES.jungle)
    expect(day.brightness).toBe(1)
    expect(day.shader).toContain('reflectedLight.directDiffuse *=')
    expect(day.shader).not.toContain('indirectDiffuse')
  })

  it('draws the path where `pathDistance` keeps the plants off it (#2771)', () => {
    const drawn = /float d = abs\((.*)\);/.exec(ground(ATMOSPHERES.jungle).shader)![1]
    const at = new Function('at', 'max', `return Math.abs(${drawn})`)
    for (const [x, z] of [[-100, 600], [-440, 560], [-300, 100], [700, -1900]]) {
      expect(at({ x, y: z }, Math.max)).toBeCloseTo(pathDistance(x, z), 6)
    }
  })

  it("darkens the Night Ride's ground, with no sun patches", () => {
    const night = ground(NIGHT_ATMOSPHERES.jungle!)
    expect(night.brightness).toBeLessThan(0.5)
    expect(night.shader).not.toContain('directDiffuse')
  })
})
