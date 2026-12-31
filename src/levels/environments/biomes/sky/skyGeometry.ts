import * as THREE from 'three'
import { geometryOf, mergePainted, painted, paintedBox, sunShaded, type Paint } from '@/levels/environments/shared/paintedParts'
import { createRng } from '@/utils/rng'
import { AIRSHIP, HARBOUR, ISLAND_CROWN, ISLAND_HOLLOW, ISLAND_PATH, ISLAND_TURF, ISLAND_TURF_EDGE, ISLAND_SIDES, LIGHTHOUSE, MAST, STATION } from './config'
import { CLOSE_KEEL, keelGeometry } from './islandKeel'
import { harbourShore, HEM_SIDES, onHarbourTurf } from './skyLayout'
import type { TurfMesh } from './islandTurf'
import { CAP_BASE_Y, CAP_RADIUS, CAP_TIP_Y, FLAGS, type Flag } from './gustTells'

// Sky Harbour's props as vertex-coloured geometry (#1172), each one merged mesh: the island (unit radius, turf top at
// y 0), the harbour's lighthouse, mooring mast and pier, and the moored airship. Callers dispose.

/** An upright cylinder of `sides` with its foot (not its middle) at `at`. */
export const cylinder = (rTop: number, rBottom: number, h: number, sides: number, color: Paint, at: [number, number, number], open = false) =>
  painted(new THREE.CylinderGeometry(rTop, rBottom, h, sides, 1, open), color, [at[0], at[1] + h / 2, at[2]])

/** A keel's depth under its turf, in island radii. */
export const KEEL_DEPTH = HARBOUR.depth / HARBOUR.radius

/** The material the islands and harbour props are painted in (their vertex colours, flat shaded). Callers dispose. */
export function islandMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true })
}

/** How deep the turf band hangs over the keel's top, in island radii: ragged, so the edge doesn't read as a drawn line. */
const HEM = [0.05, 0.15] as const

/**
 * A floating island of unit radius: a turf band (its top at y 0, its hem ragged) over `keelGeometry`'s rock, seeded by
 * `seed`. `turfTop`: false leaves the band open on top for `turfGeometry`'s hills; the Kite Fortress's carried islands
 * and the Storm Roc's rocks keep a flat top, over the rock of seed 17: four strata, ochre and slate under dark soil (#3173).
 */
export function islandGeometry(turfTop = true, seed = 17): THREE.BufferGeometry {
  return sunShaded(mergePainted([hemGeometry(turfTop), keelGeometry(seed, HEM[0], KEEL_DEPTH)]))
}

/** How bright the rim's lanterns make the hauled island's rock at night: all over, and more on what faces out at them, falling off towards its middle. */
const LANTERN_LIGHT = { all: 0.7, out: 5 } as const
/** The lanterns hung round its rim. */
const LANTERNS = 26

/**
 * The island the Kite Fortress hauls over the rails (#2565), the car close under it: its rock cut fine in ledges, so it reads as
 * rock with half the view full of it (#3242). At night its own lanterns light it, painted in. Callers dispose.
 */
export function hauledRockGeometry(night: boolean): THREE.BufferGeometry {
  const g = sunShaded(mergePainted([hemGeometry(true), keelGeometry(17, HEM[0], KEEL_DEPTH, CLOSE_KEEL)]))
  if (!night) return g
  const { position: p, normal: n, color: c } = g.attributes
  for (let i = 0; i < c.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const k = LANTERN_LIGHT.all + LANTERN_LIGHT.out * Math.max(0, x * n.getX(i) + z * n.getZ(i)) * (x * x + z * z)
    c.setXYZ(i, c.getX(i) * k * 1.4, c.getY(i) * k, c.getZ(i) * k * 0.6)
  }
  return g
}

/** Where its lanterns hang, unit radius: round the hem, alternately high and low. */
export const lanternGeometry = () => geometryOf({
  position: Array.from({ length: LANTERNS }, (_, k) => {
    const a = (k / LANTERNS) * Math.PI * 2
    return [Math.sin(a), k % 2 ? -HEM[1] : -HEM[0], Math.cos(a)]
  }).flat(),
})

/**
 * Every island in `islands` (each placed by its matrix) as one mesh, its turf band open on top for `turfGeometry`'s hills,
 * each over its own keel, so no two hang on the same rock (#2078); Harbour Island (seed 0) with its bay (#2908). Callers dispose.
 */
export function islandsGeometry(islands: readonly { matrix: THREE.Matrix4; seed: number }[]): THREE.BufferGeometry {
  const hem = hemGeometry(false)
  const parts = islands.map(({ matrix, seed }) => {
    const g = mergePainted([hem.clone(), keelGeometry(seed, HEM[0], KEEL_DEPTH)])
    if (seed === 0) {
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const shore = harbourShore(p.getX(i), p.getZ(i))
        p.setXYZ(i, p.getX(i) * shore, p.getY(i), p.getZ(i) * shore)
      }
    }
    return g.applyMatrix4(matrix)
  })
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
    const toEdge = Math.cos(side / 2) / Math.cos((a % side) - side / 2)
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
  const turfTopColor = new THREE.Color(ISLAND_TURF)
  const turfEdge = new THREE.Color(ISLAND_TURF_EDGE)
  return painted(turf, (_x, y) => (y > -0.01 ? turfTopColor : turfEdge))
}

/**
 * Every island's turf as one mesh (`islandTurf.ts`, #1839), drawn in the lawn's material: lit on the crowns, darker in
 * the hollows, the paths worn to a dry tan. Callers dispose.
 */
export function turfGeometry(meshes: readonly TurfMesh[]): THREE.BufferGeometry {
  const hollow = new THREE.Color(ISLAND_HOLLOW)
  const crown = new THREE.Color(ISLAND_CROWN)
  const path = new THREE.Color(ISLAND_PATH)
  const c = new THREE.Color()
  const parts = meshes.map((m) => {
    const colors = new Float32Array(m.rise.length * 3)
    for (let i = 0; i < m.rise.length; i++) c.copy(hollow).lerp(crown, Math.min(1, m.rise[i] / 0.05)).lerp(path, m.worn[i]).toArray(colors, i * 3)
    return geometryOf({ position: m.positions, color: colors }).setIndex(new THREE.BufferAttribute(m.index, 1))
  })
  const g = mergePainted(parts)
  g.computeVertexNormals()
  return g
}

/**
 * The pier the station stands on (#1276), under the rails off Harbour Island's east shore: from the turf east, over the
 * edge, to past the run-in. Its deck lies under the station's platforms (their underside 9.5 over the turf), sleepers
 * carrying them, with a rail along each side; posts stand on the turf and pilings hang past the edge, braced to each other.
 */
const PIER = { from: STATION.x - 50, to: STATION.x + 140, width: 30, deck: HARBOUR.top + 8.6, thick: 1.2, piling: 34 } as const

function pierParts(): THREE.BufferGeometry[] {
  const z = STATION.z
  const length = PIER.to - PIER.from
  const mid = (PIER.from + PIER.to) / 2
  // Along each side: a stringer under the planks, a sleeper from the deck up into the station's platforms (54 long, their middle
  // 8 behind the car's start: `mechanicsGeometry.ts`), the railing's top rail, and a bollard at the far end
  const parts = [-1, 1].flatMap((s) => [
    paintedBox('#5a4230', [mid, PIER.deck - PIER.thick - 0.7, z + s * PIER.width * 0.3], [length, 1.4, 1.6]),
    paintedBox('#5a4230', [STATION.x + 8, PIER.deck + 0.5, z + s * 9.6], [54, 1.2, 2.4]),
    paintedBox('#7d5735', [mid, PIER.deck + 4, z + s * (PIER.width / 2 - 1)], [length - 2, 0.6, 0.6]),
    cylinder(1.1, 1.3, 2.8, 8, '#3b3640', [PIER.to - 4, PIER.deck - 0.4, z + s * (PIER.width / 2 - 4)]),
  ])
  const plank = 3.2
  for (let k = 0, x = PIER.from + plank / 2; x < PIER.to; k++, x += plank) {
    parts.push(paintedBox(k % 3 ? '#93693f' : '#7d5735', [x, PIER.deck - PIER.thick / 2, z], [plank - 0.35, PIER.thick, PIER.width]))
  }
  // Posts every 16 along both sides: down to the turf on the island, a piling hanging below the deck past its edge
  const step = 16
  for (let x = PIER.from + 2; x <= PIER.to - 2; x += step) {
    for (const s of [-1, 1]) {
      const pz = z + s * (PIER.width / 2 - 1)
      const ground = onHarbourTurf(x, pz) ? HARBOUR.top - 1 : null
      const bottom = ground ?? PIER.deck - PIER.piling
      // Topped inside the planks and footed inside the deck, so no face lies in another's plane
      const head = PIER.deck - PIER.thick / 2
      parts.push(paintedBox('#4e3a2a', [x, (head + bottom) / 2, pz], [1.8, head - bottom, 1.8]))
      parts.push(paintedBox('#5a4230', [x, PIER.deck + 1.8, pz], [0.7, 4.4, 0.7]))
      // Past the edge, a brace from this piling's foot up to the next one's head
      if (ground === null && x + step <= PIER.to - 2) {
        const rise = PIER.piling * 0.9 - 1.5
        const brace = new THREE.BoxGeometry(0.9, Math.hypot(step, rise), 0.9)
        parts.push(painted(brace, '#4e3a2a', [x + step / 2, PIER.deck - 1.5 - rise / 2, pz], [0, 0, -Math.atan2(step, rise)]))
      }
    }
    if (!onHarbourTurf(x, z)) parts.push(paintedBox('#4e3a2a', [x, PIER.deck - PIER.piling * 0.6, z], [1, 1, PIER.width - 2]))
  }
  return parts
}

/** The lighthouse (white tower in red bands, gallery, lamp room, red cap), the mooring mast and the station's pier, in world units on the harbour's turf. */
export function harbourGeometry(): THREE.BufferGeometry {
  const top = HARBOUR.top
  const band = (_x: number, y: number) => (Math.floor(((y + LIGHTHOUSE.height / 2) / LIGHTHOUSE.height) * 6) % 2 ? '#c8352e' : '#f6f1e6')
  const mast = MAST.height
  const parts = [
    // Lighthouse: a stone footing, the banded tower, the gallery, the lamp room's glazing bars and the cap
    cylinder(LIGHTHOUSE.radius * 1.9, LIGHTHOUSE.radius * 2.2, 24, 12, '#a8977f', [LIGHTHOUSE.x, top, LIGHTHOUSE.z]),
    painted(new THREE.CylinderGeometry(LIGHTHOUSE.radius * 0.72, LIGHTHOUSE.radius, LIGHTHOUSE.height, 12, 6), band, [LIGHTHOUSE.x, top + 24 + LIGHTHOUSE.height / 2, LIGHTHOUSE.z]),
    cylinder(LIGHTHOUSE.radius * 1.15, LIGHTHOUSE.radius, 8, 12, '#2c2a30', [LIGHTHOUSE.x, top + 24 + LIGHTHOUSE.height, LIGHTHOUSE.z]),
    ...[0, 1, 2, 3, 4, 5].map((k) => {
      const a = (k / 6) * Math.PI * 2
      return paintedBox('#2c2a30', [LIGHTHOUSE.x + Math.sin(a) * LIGHTHOUSE.radius * 0.6, top + 24 + LIGHTHOUSE.height + 23, LIGHTHOUSE.z + Math.cos(a) * LIGHTHOUSE.radius * 0.6], [2.5, 30, 2.5])
    }),
    cylinder(0, CAP_RADIUS, CAP_TIP_Y - CAP_BASE_Y, 12, '#c8352e', [LIGHTHOUSE.x, CAP_BASE_Y, LIGHTHOUSE.z]),
    // Mooring mast: a tapered dark iron tower, cross braces, and a head cap the airship's nose is tied to
    cylinder(4, 14, mast, 4, '#3b3640', [MAST.x, top, MAST.z]),
    ...[0.25, 0.5, 0.75].map((f) => paintedBox('#5a525e', [MAST.x, top + mast * f, MAST.z], [34 * (1 - f * 0.7), 3, 3])),
    cylinder(9, 6, 12, 8, '#c8352e', [MAST.x, top + mast, MAST.z]),
    ...pierParts(),
    // The windsocks' and pennants' staffs (#1468, `gustTells.ts`); their cloth follows, swung by `flagSwing.ts`
    ...FLAGS.map((f) => cylinder(f.length * 0.025, f.length * 0.035, f.y - f.base + 2, 5, '#2c2a30', [f.x, f.base - 1, f.z])),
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
  const cloth = painted(new THREE.ConeGeometry(0.16, 1, 10, 5, true), band, [f.x + f.length / 2, f.y, f.z], [0, 0, -Math.PI / 2], [f.length, f.length, f.length * f.flat])
  return tagFlag(cloth, f.x, f.y, f.z, i + 1)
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
  return new THREE.CylinderGeometry(LIGHTHOUSE.radius * 0.55, LIGHTHOUSE.radius * 0.55, 28, 10).translate(LIGHTHOUSE.x, LAMP_ROOM_Y, LIGHTHOUSE.z)
}

/**
 * The moored airship about its nose (the origin, at the mast head), its tail down the wind along -z: a cream envelope
 * in red bands, four fins, a wooden gondola slung under it and two propeller pods. `low`: fewer facets, for the ones at
 * anchor round the far islands (`skyDressingGeometry.ts`).
 */
export function airshipGeometry(low = false): THREE.BufferGeometry {
  const env = new THREE.SphereGeometry(1, low ? 10 : 20, low ? 6 : 12).scale(AIRSHIP.radius, AIRSHIP.radius, AIRSHIP.length / 2).translate(0, 0, -AIRSHIP.length / 2)
  const stripe = (_x: number, y: number, zz: number) => (Math.abs(y) < AIRSHIP.radius * 0.18 && zz < -AIRSHIP.length * 0.15 && zz > -AIRSHIP.length * 0.85 ? '#c8352e' : '#f2e6cf')
  const fin = (rot: number) => {
    const g = new THREE.BoxGeometry(2, AIRSHIP.radius * 0.9, AIRSHIP.length * 0.16).translate(0, AIRSHIP.radius * 0.75, 0)
    return painted(g, '#c8352e', [0, 0, -AIRSHIP.length * 0.88], [0, 0, rot])
  }
  return sunShaded(mergePainted([
    painted(env, stripe),
    ...[0, Math.PI / 2, Math.PI, -Math.PI / 2].map(fin),
    paintedBox('#6b4a2e', [0, -AIRSHIP.radius * 1.2, -AIRSHIP.length * 0.45], [AIRSHIP.radius * 0.5, AIRSHIP.radius * 0.32, AIRSHIP.length * 0.26]),
    ...[0.38, 0.52].map((back) => paintedBox('#3b3640', [0, -AIRSHIP.radius * 0.95, -AIRSHIP.length * back], [3, AIRSHIP.radius * 0.3, 3])),
    ...[1, -1].map((s) => painted(new THREE.CapsuleGeometry(AIRSHIP.radius * 0.16, AIRSHIP.radius * 0.4, low ? 1 : 2, low ? 5 : 8).rotateX(Math.PI / 2), '#3b3640', [s * AIRSHIP.radius * 0.95, -AIRSHIP.radius * 0.55, -AIRSHIP.length * 0.62])),
  ]))
}

/** A unit waterfall sheet: 1 wide, hanging 1 down from its lip at the origin, facing +z. */
export function fallGeometry(): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(1, 1, 1, 8).translate(0, -0.5, 0)
}
