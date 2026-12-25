import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import { createRng } from '@/utils/rng'
import { patchShader } from '../../shared/patchShader'
import { mergePainted, painted } from '../../shared/paintedParts'

/**
 * The wave that froze as it broke (#2568): level 4's lift climbs up its barrel, the wall on the right, the lip curling over the
 * rails with its spray hung in icicles, the left open to the sky. It peels: a swell at either end, whole over the car from 5 to 7 s.
 */

const { smoothstep } = THREE.MathUtils

/** The lift's rails, and the wave along them. */
const RAILS_Z = 300
const railsY = (x: number) => Math.min(330, Math.max(20, 107 + x * 0.68))
const WAVE = { from: -180, whole: 40, to: 240, end: 480, step: 20 } as const
/** Its section, off the rails to the right and up from them: over from the foot of its back, across the crest, and down the barrel to its own foot (both feet in the ground). */
const SECTION = [
  [420, 0], [230, 50], [130, 165], [20, 215], [-80, 185], [-135, 100],
  [-95, 130], [-20, 155], [60, 125], [110, 60], [122, -20], [100, 0],
] as const
const BACK = SECTION[0][0]
const LIP = 5
const FOAM = '#c4f2ff'

export function frozenWave(groundFn: HeightFunction): THREE.BufferGeometry {
  const rng = createRng(2568)
  const rings = Math.round((WAVE.end - WAVE.from) / WAVE.step)
  const n = SECTION.length - 1
  const body = new THREE.PlaneGeometry(1, 1, n, rings)
  const at = body.attributes.position
  const icicles: THREE.BufferGeometry[] = []
  for (let r = 0; r <= rings; r++) {
    const x = WAVE.from + r * WAVE.step
    const size = smoothstep(x, WAVE.from, WAVE.whole) * (1 - smoothstep(x, WAVE.to, WAVE.end))
    // It stands up before it leans out, so the lip comes over the rails well above the rider.
    const tall = 1 - (1 - size) ** 3
    for (let k = 0; k <= n; k++) {
      const [side, up] = SECTION[k]
      const inGround = k % n === 0
      const ragged = inGround ? 0 : rng() * 22
      const z = RAILS_Z + BACK + (side - BACK) * size + ragged
      const ground = groundFn(x, z)
      const y = ground + (inGround ? -20 : (railsY(x) - ground + up + ragged) * tall)
      at.setXYZ(r * (n + 1) + k, x + ragged, y, z)
      if (k === LIP && size > 0.9) {
        const long = 30 + rng() * 60
        icicles.push(painted(new THREE.ConeGeometry(6, long, 5), FOAM, [x, y - long / 2 + 12, z + 6], [Math.PI, 0, 0]))
      }
    }
  }
  const c = new THREE.Color()
  // Deep blue at the foot, near white at the crest.
  const ice = painted(body, (x, y) => c.setHSL(0.54, 0.8, 0.32 + 0.56 * smoothstep(y - railsY(x) - rng() * 50, -70, 180)))
  return mergePainted([ice, ...icicles])
}

/** Ice with the sky's light through it: every face glows in its own colour, the ones in shadow too. */
export function createWaveMaterial(): THREE.Material {
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, emissive: '#c0c0c0' })
  patchShader(material, 'frozen-wave', {}, {}, { emissivemap_fragment: 'totalEmissiveRadiance *= vColor.rgb;' })
  return material
}
