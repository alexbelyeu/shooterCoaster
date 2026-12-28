import * as THREE from 'three'

const { smoothstep } = THREE.MathUtils
/** Steps from the middle out: enough for the soft edge to be round and even. */
const RINGS = 14
/** How far in from its `uv.x` edges a light hides what is behind it (`testing/lineOfSight.ts`): its body does, its soft edge and rays don't. */
export const SOLID_FROM = 0.1

/**
 * A champion's light (`Champion.glow`), facing +z: white hot in the middle, `color` in its body, `edge` where it goes soft at
 * `radius`, and `rays` of the same light fading out to `reach`. One flat fan, coloured and faded per vertex (RGBA), for `useUnlit(true)`.
 */
export function lightDisc(color: string, edge: string, radius: number, reach: number, rays: number): THREE.BufferGeometry {
  const disc = new THREE.RingGeometry(0, reach, 4 * rays, RINGS)
  const { position, uv } = disc.attributes
  const [body, rim, c] = [new THREE.Color(color), new THREE.Color(edge), new THREE.Color()]
  const colors = new Float32Array(position.count * 4)
  for (let i = 0; i < position.count; i++) {
    const [x, y] = [position.getX(i), position.getY(i)]
    const r = Math.hypot(x, y)
    const d = r / radius
    const far = r / reach
    uv.setX(i, 0.5 + d / 2) // what `SOLID_FROM` is measured on
    // A ray narrows as it goes out.
    const ray = (0.5 + 0.5 * Math.cos(rays * Math.atan2(y, x))) ** (1 + 2 * far)
    c.set('#ffffff').lerp(body, smoothstep(d, 0.1, 0.65)).lerp(rim, smoothstep(d, 0.6, 1.1))
    c.toArray(colors, 4 * i)
    colors[4 * i + 3] = Math.max(1 - smoothstep(d, 0.75, 1.15), (0.25 + 0.75 * ray) * (1 - far))
  }
  disc.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  return disc
}
