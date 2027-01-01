import { describe, expect, it } from 'vitest'
import { COLOR_RAMP, TEMPLE_SITE, templeToWorld, templeTurn, worldToTemple } from './config'
import { pathDistance } from './foliage'
import { createGroundMaterial } from './jungleShaders'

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
    expect(templeToWorld(0, 0)).toEqual({ x: TEMPLE_SITE.x, z: TEMPLE_SITE.z })
    const stair = templeTurn(0, 1)
    const toOrigin = Math.hypot(TEMPLE_SITE.x, TEMPLE_SITE.z)
    expect(stair.x).toBeCloseTo(-TEMPLE_SITE.x / toOrigin, 9)
    expect(stair.z).toBeCloseTo(-TEMPLE_SITE.z / toOrigin, 9)
  })
})

describe('the jungle floor under the sun and the moon (#2355, #2942)', () => {
  const material = createGroundMaterial()
  const shader = { uniforms: {}, vertexShader: '#include <common>', fragmentShader: '#include <common>\n#include <lights_fragment_end>' }
  material.onBeforeCompile(shader as never, null as never)
  material.dispose()

  it('breaks the direct light into patches, leaving the sky light alone', () => {
    expect(shader.fragmentShader).toContain('reflectedLight.directDiffuse *=')
    expect(shader.fragmentShader).not.toContain('indirectDiffuse')
  })

  it('draws the path where `pathDistance` keeps the plants off it (#2771)', () => {
    const drawn = /float d = abs\((.*)\);/.exec(shader.fragmentShader)![1]
    const at = new Function('at', 'max', `return Math.abs(${drawn})`)
    for (const [x, z] of [[-100, 600], [-440, 560], [-300, 100], [700, -1900]]) {
      expect(at({ x, y: z }, Math.max)).toBeCloseTo(pathDistance(x, z), 6)
    }
  })

  it('tells the cliffs from every green of the ramp by their blue, so only they are drawn as rock (#3203)', () => {
    const [from, to] = /smoothstep\(([\d.]+), ([\d.]+), ground\.b \/ ground\.g\)/.exec(shader.fragmentShader)!.slice(1).map(Number)
    for (const { color } of COLOR_RAMP.stops) expect(color.b / color.g).toBeLessThan(from)
    expect(COLOR_RAMP.cliffColor.b / COLOR_RAMP.cliffColor.g).toBeGreaterThan(to)
  })
})
