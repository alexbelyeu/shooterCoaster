import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import { mergePainted, painted, paintedAt, paintedPolygon, pose } from '../../shared/paintedParts'

/**
 * The wreck level 3's first lift climbs through (#2413): a galleon gone down by the stern, her bow wedged up between two sea
 * stacks (`LIFT_STACKS`). In her own frame x runs up the rails, y off them and z across, with the rails at y = z = 0;
 * `wreck.test.ts` holds her to the shipped track.
 */
export const WRECK = { position: [-30, 92, 350], rotation: [0, 0, 0.36] } as const

/** Ribs `BAY` apart, `HALF` wide and `DEPTH` deep from `RIM` over the rails. */
const BAYS = 12
const BAY = 29
const HALF = 46
const DEPTH = 42
const RIM = 8
const STRAKES = 13
const WOOD = [0xa86f40, 0x8f5b34, 0xc08850]
const SAIL = [0xd9503a, 0xf2e6c8]

const ribX = (k: number) => (k - BAYS / 2) * BAY
/** The hull's share of its width at rib `k`: full to amidships, drawn in to the bow. */
const beam = (k: number) => 1 - 0.6 * Math.max(0, (k - 7) / (BAYS - 7)) ** 2
/** Radians the sides run on past the rim at rib `k`: curling in over the rider fore and aft, broken away to open sea amidships. */
const curl = (k: number) => (k > 3 && k < 8 ? -0.3 : 0.5)

export function createWreckGeometry(): THREE.BufferGeometry {
  const rng = createRng(2413)
  const parts: THREE.BufferGeometry[] = []
  const add = (geo: THREE.BufferGeometry, at: [number, number, number], rotation?: [number, number, number]) =>
    parts.push(painted(geo, WOOD[1], at, rotation))
  const spar = () => new THREE.CylinderGeometry(2.4, 3.4, 150, 7)
  /** A flat strip from one edge (`a` to `b`) to the other (`c` to `d`). */
  const strip = (color: number, a: number[], b: number[], c: number[], d: number[]) =>
    parts.push(paintedPolygon([...a, ...b, ...c, ...b, ...d, ...c], color))
  const hull = (k: number, a: number) => [ribX(k), RIM - Math.sin(a) * DEPTH, Math.cos(a) * HALF * beam(k)]

  for (let k = 0; k <= BAYS; k++) {
    const past = curl(k)
    const width = HALF * beam(k)
    // Snapped off short of its tip on one side, port and starboard in turn.
    const rib = new THREE.TorusGeometry(1, 0.055, 4, 10, Math.PI + past * 2 - rng() * 0.5)
    rib.rotateZ(Math.PI - past).rotateY(Math.PI / 2)
    parts.push(paintedAt(rib, WOOD[1], pose([ribX(k), RIM, 0], undefined, [HALF, DEPTH, k % 2 ? width : -width])))
    if (k === BAYS) break
    const step = (Math.PI + past) / STRAKES
    for (let j = 0; j < STRAKES; j++) {
      if (rng() < 0.45) continue
      const a = j * step - past / 2
      const b = a + step * 0.85
      strip(WOOD[j % 3], hull(k, a), hull(k + 1, a), hull(k, b), hull(k + 1, b))
    }
    // What is left of the deck's beams, overhead.
    if (past > 0 && k % 2) add(new THREE.BoxGeometry(5, 4, width * 1.8), [ribX(k), 30 + k, 0])
  }
  add(new THREE.BoxGeometry(BAYS * BAY, 6, 5), [0, RIM - DEPTH, 0])
  // The mainmast close by the rider's left and its torn sail overhead and the foremast fallen across the rails.
  add(spar(), [-30, 40, -20])
  add(spar(), [-30, 96, 0], [Math.PI / 2, 0, 0])
  for (let i = 0; i < 6; i++) {
    const z = i * 18 - 54
    strip(SAIL[i % 2], [-26, 96, z], [-26, 96, z + 18], [-14, 38 + rng() * 30, z], [-14, 38 + rng() * 30, z + 18])
  }
  add(spar(), [80, 34, 0], [1.1, 0, 0])
  return mergePainted(parts)
}
