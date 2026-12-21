import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergePainted, painted, paintedAt, pose, sunShaded } from '@/levels/environments/shared/paintedParts'
import { createRng } from '@/utils/rng'
import { AIRSHIP, HARBOUR, ISLAND_COLORS, ISLAND_SIDES, LIGHTHOUSE, MAST, STATION } from './config'
import { keelGeometry } from './islandKeel'
import { onHarbourTurf } from './skyLayout'
import type { TurfMesh } from './islandTurf'
import { CAP_BASE_Y, CAP_RADIUS, CAP_TIP_Y, FLAGS, type Flag } from './gustTells'

// Sky Harbour's props as vertex-coloured geometry (#1172), each one merged mesh: the island (unit radius, turf top at
// y 0), the harbour's lighthouse, mooring mast and pier, and the moored airship. Callers dispose.

/** A keel's depth under its turf, in island radii. */
export const KEEL_DEPTH = HARBOUR.depth / HARBOUR.radius

const UP = new THREE.Vector3(0, 1, 0)

/** From `a` to `b`: how long, and the matrix that lays a middle-centred +y thing of that length between them. */
export function between(a: THREE.Vector3, b: THREE.Vector3): { length: number; matrix: THREE.Matrix4 } {
  const along = b.clone().sub(a)
  const length = along.length()
  const matrix = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.divideScalar(length)))
  return { length, matrix: matrix.setPosition(a.clone().add(b).multiplyScalar(0.5)) }
}

/** The material the islands and harbour props are painted in (their vertex colours, flat shaded). Callers dispose. */
export function islandMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true })
}

/** How deep the turf band hangs over the keel's top, in island radii: ragged, so the edge doesn't read as a drawn line. */
const HEM = [0.05, 0.15] as const
/** The band's sides: three to each of the 14-gon's, laid on its edges so the turf (`turfGeometry`) meets it. */
const HEM_SIDES = ISLAND_SIDES * 3

/**
 * A floating island of unit radius: a turf band (its top at y 0, its hem ragged) over `keelGeometry`'s rock, seeded by
 * `seed`. `turfTop`: false leaves the band open on top for `turfGeometry`'s hills; the Kite Fortress's carried islands
 * and the Storm Roc's rocks keep a flat top.
 */
export function islandGeometry(turfTop = true, seed = 0): THREE.BufferGeometry {
  return sunShaded(mergePainted([hemGeometry(turfTop), keelGeometry(seed, HEM[0], KEEL_DEPTH)]))
}

/**
 * Every island in `islands` (each placed by its matrix) as one mesh, its turf band open on top for `turfGeometry`'s hills,
 * each over its own keel, so no two hang on the same rock (#2078). Callers dispose.
 */
export function islandsGeometry(islands: readonly { matrix: THREE.Matrix4; seed: number }[]): THREE.BufferGeometry {
  const hem = hemGeometry(false)
  const parts = islands.map(({ matrix, seed }) => mergePainted([hem.clone(), keelGeometry(seed, HEM[0], KEEL_DEPTH)]).applyMatrix4(matrix))
  hem.dispose()
  return sunShaded(mergePainted(parts))
}

/** The turf band (its top at y 0, its hem's teeth alternately deep and shallow), painted; `turfTop` false leaves it open on top. */
function hemGeometry(turfTop: boolean): THREE.BufferGeometry {
  const rng = createRng(1172)
  const sides = ISLAND_SIDES
  const turf = new THREE.CylinderGeometry(1, 0.975, HEM[1], HEM_SIDES, 1).translate(0, -HEM[1] / 2, 0)
  // The band onto the 14-gon's edges, its hem's teeth alternately deep and shallow
  const hem = Array.from({ length: HEM_SIDES + 1 }, (_, k) => HEM[0] + (HEM[1] - HEM[0]) * (k % 2 ? 0.15 + rng() * 0.3 : 0.6 + rng() * 0.4))
  hem[HEM_SIDES] = hem[0]
  const tp = turf.attributes.position
  const side = (2 * Math.PI) / sides
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i)
    const z = tp.getZ(i)
    if (Math.hypot(x, z) < 1e-4) continue
    const a = (Math.atan2(x, z) + 2 * Math.PI) % (2 * Math.PI)
    const toEdge = Math.cos(side / 2) / Math.cos(((a % side) + side) % side - side / 2)
    const bottom = tp.getY(i) < -HEM[1] / 2
    tp.setXYZ(i, x * toEdge, bottom ? -hem[Math.round((a / (2 * Math.PI)) * HEM_SIDES)] : 0, z * toEdge)
  }
  if (!turfTop) {
    // Drop the top cap (CylinderGeometry's second group) so the hills' turf is the only top
    const [band, , under] = turf.groups
    const index = turf.index!.array
    turf.setIndex([...index.slice(band.start, band.start + band.count), ...index.slice(under.start, under.start + under.count)])
    turf.clearGroups()
  }
  const turfTopColor = new THREE.Color(ISLAND_COLORS.turf)
  const turfEdge = new THREE.Color(ISLAND_COLORS.turfEdge)
  return paintedAt(turf, (_x, y) => (y > -0.01 ? turfTopColor : turfEdge), pose([0, 0, 0]))
}

/**
 * Every island's turf as one mesh (`islandTurf.ts`, #1839), drawn in the lawn's material: lit on the crowns, darker in
 * the hollows, the paths worn to a dry tan. Callers dispose.
 */
export function turfGeometry(meshes: readonly TurfMesh[]): THREE.BufferGeometry {
  const hollow = new THREE.Color(ISLAND_COLORS.hollow)
  const crown = new THREE.Color(ISLAND_COLORS.crown)
  const path = new THREE.Color(ISLAND_COLORS.path)
  const c = new THREE.Color()
  const parts = meshes.map((m) => {
    const colors = new Float32Array(m.rise.length * 3)
    for (let i = 0; i < m.rise.length; i++) c.copy(hollow).lerp(crown, Math.min(1, m.rise[i] / 0.05)).lerp(path, m.worn[i]).toArray(colors, i * 3)
    return new THREE.BufferGeometry()
      .setAttribute('position', new THREE.BufferAttribute(m.positions, 3))
      .setAttribute('color', new THREE.BufferAttribute(colors, 3))
      .setIndex(new THREE.BufferAttribute(m.index, 1))
  })
  const g = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/**
 * The pier the station stands on (#1276), under the rails off Harbour Island's east shore: from the turf east, over the
 * edge, to past the run-in. Its deck lies under the station's platforms (their underside 9.5 over the turf), sleepers
 * carrying them, with a rail along each side; posts stand on the turf and pilings hang past the edge, braced to each other.
 */
const PIER = { from: STATION.x - 50, to: STATION.x + 140, width: 30, deck: HARBOUR.top + 8.6, thick: 1.2, piling: 34 } as const

function pierParts(): THREE.BufferGeometry[] {
  const { from, to, width, deck, thick, piling } = PIER
  const z = STATION.z
  const length = to - from
  const mid = (from + to) / 2
  const parts: THREE.BufferGeometry[] = [
    // Two stringers under the planks, then the planks across them in two tones
    ...[-1, 1].map((s) => painted(new THREE.BoxGeometry(length, 1.4, 1.6), '#5a4230', [mid, deck - thick - 0.7, z + s * width * 0.3])),
    // Sleepers from the deck up into the station's platforms (54 long, their middle 8 behind the car's start: `mechanicsGeometry.ts`)
    ...[-1, 1].map((s) => painted(new THREE.BoxGeometry(54, 1.2, 2.4), '#5a4230', [STATION.x + 8, deck + 0.5, z + s * 9.6])),
  ]
  const plank = 3.2
  for (let k = 0, x = from + plank / 2; x < to; k++, x += plank) {
    parts.push(painted(new THREE.BoxGeometry(plank - 0.35, thick, width), k % 3 ? '#93693f' : '#7d5735', [x, deck - thick / 2, z]))
  }
  // Posts every 16 along both sides: down to the turf on the island, a piling hanging below the deck past its edge
  const step = 16
  for (let x = from + 2; x <= to - 2; x += step) {
    for (const s of [-1, 1]) {
      const pz = z + s * (width / 2 - 1)
      const ground = onHarbourTurf(x, pz) ? HARBOUR.top - 1 : null
      const bottom = ground ?? deck - piling
      // Topped inside the planks and footed inside the deck, so no face lies in another's plane
      const head = deck - thick / 2
      parts.push(painted(new THREE.BoxGeometry(1.8, head - bottom, 1.8), '#4e3a2a', [x, (head + bottom) / 2, pz]))
      parts.push(painted(new THREE.BoxGeometry(0.7, 4.4, 0.7), '#5a4230', [x, deck + 1.8, pz]))
      // Past the edge, a brace from this piling's foot up to the next one's head
      if (ground === null && x + step <= to - 2) {
        const rise = piling * 0.9 - 1.5
        const brace = new THREE.BoxGeometry(0.9, Math.hypot(step, rise), 0.9)
        parts.push(painted(brace, '#4e3a2a', [x + step / 2, deck - 1.5 - rise / 2, pz], [0, 0, -Math.atan2(step, rise)]))
      }
    }
    if (!onHarbourTurf(x, z)) parts.push(painted(new THREE.BoxGeometry(1, 1, width - 2), '#4e3a2a', [x, deck - piling * 0.6, z]))
  }
  // The railing's top rails, and two bollards at the far end
  for (const s of [-1, 1]) {
    parts.push(painted(new THREE.BoxGeometry(length - 2, 0.6, 0.6), '#7d5735', [mid, deck + 4, z + s * (width / 2 - 1)]))
    parts.push(painted(new THREE.CylinderGeometry(1.1, 1.3, 2.8, 8), '#3b3640', [to - 4, deck + 1, z + s * (width / 2 - 4)]))
  }
  return parts
}

/** The lighthouse (white tower in red bands, gallery, lamp room, red cap), the mooring mast and the station's pier, in world units on the harbour's turf. */
export function harbourGeometry(): THREE.BufferGeometry {
  const { x, z, height: h, radius: r } = LIGHTHOUSE
  const top = HARBOUR.top
  const band = (_x: number, y: number) => (Math.floor(((y + h / 2) / h) * 6) % 2 ? '#c8352e' : '#f6f1e6')
  const mast = MAST.height
  const parts = [
    // Lighthouse: a stone footing, the banded tower, the gallery, the lamp room's glazing bars and the cap
    painted(new THREE.CylinderGeometry(r * 1.9, r * 2.2, 24, 12), '#a8977f', [x, top + 12, z]),
    paintedAt(new THREE.CylinderGeometry(r * 0.72, r, h, 12, 6), band, pose([x, top + 24 + h / 2, z])),
    painted(new THREE.CylinderGeometry(r * 1.15, r * 1.0, 8, 12), '#2c2a30', [x, top + 24 + h + 4, z]),
    ...[0, 1, 2, 3, 4, 5].map((k) => {
      const a = (k / 6) * Math.PI * 2
      return painted(new THREE.BoxGeometry(2.5, 30, 2.5), '#2c2a30', [x + Math.sin(a) * r * 0.6, top + 24 + h + 23, z + Math.cos(a) * r * 0.6])
    }),
    painted(new THREE.ConeGeometry(CAP_RADIUS, CAP_TIP_Y - CAP_BASE_Y, 12), '#c8352e', [x, (CAP_BASE_Y + CAP_TIP_Y) / 2, z]),
    // Mooring mast: a tapered dark iron tower, cross braces, and a head cap the airship's nose is tied to
    painted(new THREE.CylinderGeometry(4, 14, mast, 4), '#3b3640', [MAST.x, top + mast / 2, MAST.z]),
    ...[0.25, 0.5, 0.75].map((f) => painted(new THREE.BoxGeometry(34 * (1 - f * 0.7), 3, 3), '#5a525e', [MAST.x, top + mast * f, MAST.z])),
    painted(new THREE.CylinderGeometry(9, 6, 12, 8), '#c8352e', [MAST.x, top + mast + 6, MAST.z]),
    ...pierParts(),
    // The windsocks' and pennants' staffs (#1468, `gustTells.ts`); their cloth follows, swung by `flagSwing.ts`
    ...FLAGS.map((f) => painted(new THREE.CylinderGeometry(f.length * 0.025, f.length * 0.035, f.y - f.base + 2, 5), '#2c2a30', [f.x, (f.base + f.y) / 2, f.z])),
  ]
  for (const part of parts) tagFlag(part, 0, 0, 0, 0)
  return sunShaded(mergePainted([...parts, ...FLAGS.map(flagCloth)]))
}

/**
 * A windsock's or pennant's cloth (#1468) at rest, streaming along +x from its hoist: an open cone in red and cream
 * bands (a pennant's flattened, in red and gold), tagged so the harbour's material swings it (`flagSwing.ts`).
 */
function flagCloth(f: Flag, i: number): THREE.BufferGeometry {
  const light = f.flat < 1 ? '#f2b33d' : '#f6f1e6'
  const band = (_x: number, y: number) => (Math.floor((0.5 - y) * 5) % 2 ? light : '#c8352e')
  const at = pose([f.x + f.length / 2, f.y, f.z], [0, 0, -Math.PI / 2], [f.length, f.length, f.length * f.flat])
  return tagFlag(paintedAt(new THREE.ConeGeometry(0.16, 1, 10, 5, true), band, at), f.x, f.y, f.z, i + 1)
}

/** Every harbour vertex's `aFlag`: its flag's hoist and its number from 1, or 0 for what never moves. */
function tagFlag(g: THREE.BufferGeometry, x: number, y: number, z: number, flag: number): THREE.BufferGeometry {
  const tag = new Float32Array(g.attributes.position.count * 4)
  for (let i = 0; i < tag.length; i += 4) tag.set([x, y, z, flag], i)
  g.setAttribute('aFlag', new THREE.BufferAttribute(tag, 4))
  return g
}

/** The lamp room's light's height, its middle. */
export const LAMP_ROOM_Y = HARBOUR.top + 24 + LIGHTHOUSE.height + 23

/** The lamp room's light: one bright cylinder the bloom takes. */
export function lampGeometry(): THREE.BufferGeometry {
  const { x, z, radius: r } = LIGHTHOUSE
  return new THREE.CylinderGeometry(r * 0.55, r * 0.55, 28, 10).translate(x, LAMP_ROOM_Y, z)
}

/**
 * The moored airship about its nose (the origin, at the mast head), its tail down the wind along -z: a cream envelope
 * in red bands, four fins, a wooden gondola slung under it and two propeller pods. `low`: fewer facets, for the ones at
 * anchor round the far islands (`skyDressingGeometry.ts`).
 */
export function airshipGeometry(low = false): THREE.BufferGeometry {
  const { length: l, radius: r } = AIRSHIP
  const env = new THREE.SphereGeometry(1, low ? 10 : 20, low ? 6 : 12).scale(r, r, l / 2).translate(0, 0, -l / 2)
  const stripe = (_x: number, y: number, zz: number) => (Math.abs(y) < r * 0.18 && zz < -l * 0.15 && zz > -l * 0.85 ? '#c8352e' : '#f2e6cf')
  const fin = (rot: number) => {
    const g = new THREE.BoxGeometry(2, r * 0.9, l * 0.16).translate(0, r * 0.75, 0)
    return paintedAt(g, '#c8352e', pose([0, 0, -l * 0.88], [0, 0, rot]))
  }
  return sunShaded(mergePainted([
    paintedAt(env, stripe, pose([0, 0, 0])),
    ...[0, Math.PI / 2, Math.PI, -Math.PI / 2].map(fin),
    painted(new THREE.BoxGeometry(r * 0.5, r * 0.32, l * 0.26), '#6b4a2e', [0, -r * 1.2, -l * 0.45]),
    painted(new THREE.BoxGeometry(3, r * 0.3, 3), '#3b3640', [0, -r * 0.95, -l * 0.38]),
    painted(new THREE.BoxGeometry(3, r * 0.3, 3), '#3b3640', [0, -r * 0.95, -l * 0.52]),
    ...[1, -1].map((s) => painted(new THREE.CapsuleGeometry(r * 0.16, r * 0.4, low ? 1 : 2, low ? 5 : 8).rotateX(Math.PI / 2), '#3b3640', [s * r * 0.95, -r * 0.55, -l * 0.62])),
  ]))
}

/** A unit waterfall sheet: 1 wide, hanging 1 down from its lip at the origin, facing +z. */
export function fallGeometry(): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(1, 1, 1, 8).translate(0, -0.5, 0)
}
