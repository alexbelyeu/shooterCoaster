import * as THREE from 'three'
import { mergePainted, painted, paintedAt } from '@/levels/environments/shared/paintedParts'
import { withRim } from '@/entities/enemies/enemyRim'
import { BLIMP_LAYOUT, blimpHullRadius } from './bossSpecs'
import type { Warmable } from '@/entities/enemies/warmable'

const { hullX, hullRx, hullR, gondolaY, balloonScale, balloons } = BLIMP_LAYOUT

// Orange-leaning: the park's blue sky light turns a lemon gold olive.
const GOLD = '#ffa81f'
// Darker than the towed balloons' lemon so they read as the targets against the hull.
const BRASS = '#b06a14'
const CRIMSON = '#c8102e'
const CREAM = '#fff1cf'
const BRONZE = '#6b4a1f'
const WINDOW = '#1d2a4a'
const BUNTING = [CRIMSON, CREAM, '#2a6fd6', GOLD]

/** Gores around the hull, alternating gold and brass. */
const GORES = 12
const LATHE_SIDES = GORES * 2
/** Panel lines: rings of brass along the hull (u, -1 tail to 1 nose). */
const PANEL_RINGS = [-0.62, -0.25, 0.12, 0.48]

const gold = new THREE.Color(GOLD)
const brass = new THREE.Color(BRASS)
const crimson = new THREE.Color(CRIMSON)

/** One rib of the envelope from tail to nose, closer together at the ends where it curves most. */
function envelopeProfile(): THREE.Vector2[] {
  const rows = 26
  return Array.from({ length: rows + 1 }, (_, i) => {
    const x = hullX - hullRx * Math.cos((Math.PI * i) / rows)
    return new THREE.Vector2(blimpHullRadius(x), x)
  })
}

/** Panel lines as colour: gold and brass gores, brass rings, a crimson stripe down each flank; lighter on top. */
function paintEnvelope(x: number, y: number, z: number): THREE.Color {
  const u = (x - hullX) / hullRx
  const r = Math.hypot(y, z) || 1
  const gore = Math.floor(((Math.atan2(z, y) / (2 * Math.PI) + 1) * LATHE_SIDES) % LATHE_SIDES)
  let c = (gore >> 1) % 2 === 0 ? gold : brass
  if (Math.abs(z / r) > 0.97) c = crimson
  if (u > 0.9 || PANEL_RINGS.some((p) => Math.abs(u - p) < 0.035)) c = brass
  return c.clone().multiplyScalar(0.8 + 0.22 * (y / r))
}

function envelopeGeo(): THREE.BufferGeometry {
  // The lathe turns about y; laid along x, its y becomes the hull's x.
  const g = new THREE.LatheGeometry(envelopeProfile(), LATHE_SIDES)
  g.rotateZ(-Math.PI / 2)
  return paintedAt(g, paintEnvelope, new THREE.Matrix4())
}

const tailX = hullX - hullRx
const noseX = hullX + hullRx
const GONDOLA_HALF = 62

function finGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(-84, 0),
    new THREE.Vector2(-96, 62),
    new THREE.Vector2(-58, 62),
  ])
  return new THREE.ExtrudeGeometry(shape, { depth: 5, bevelEnabled: false }).translate(0, hullR * 0.55, -2.5)
}

function cable(from: THREE.Vector3, to: THREE.Vector3, radius: number, color: string): THREE.BufferGeometry {
  const d = new THREE.Vector3().subVectors(to, from)
  const g = new THREE.CylinderGeometry(radius, radius, d.length(), 4)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
  const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1))
  return paintedAt(g, color, m)
}

/** A flat pennant hanging point down, facing the side. */
const pennant = (at: THREE.Vector3, color: string) =>
  painted(new THREE.ConeGeometry(7, 15, 3).scale(1, 1, 0.2), color, [at.x, at.y - 8, at.z], [Math.PI, 0, 0])

/** A garland of pennants sagging between two points, on its cord. */
function bunting(from: THREE.Vector3, to: THREE.Vector3, sag: number): THREE.BufferGeometry[] {
  const flags = Math.round(from.distanceTo(to) / 17)
  const points = Array.from({ length: flags + 1 }, (_, i) => {
    const t = i / flags
    return new THREE.Vector3().lerpVectors(from, to, t).setY(from.y + (to.y - from.y) * t - sag * 4 * t * (1 - t))
  })
  return [
    ...points.slice(1).map((p, i) => cable(points[i], p, 0.9, BRONZE)),
    ...points.slice(1, -1).map((p, i) => pennant(p, BUNTING[i % BUNTING.length])),
  ]
}

export const BLIMP_HULL_GEO = mergePainted([
  envelopeGeo(),
  ...[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => painted(finGeo(), CRIMSON, [tailX + 100, 0, 0], [a, 0, 0])),
  // Engine nacelles on outriggers, a brass spinner at the back of each.
  ...[1, -1].flatMap((side) => [
    painted(new THREE.CylinderGeometry(10, 7, 46, 8), BRONZE, [hullX - 50, -hullR * 0.72, side * hullR * 0.95], [0, 0, Math.PI / 2]),
    painted(new THREE.BoxGeometry(6, 4, hullR * 0.5), BRONZE, [hullX - 50, -hullR * 0.72, side * hullR * 0.7]),
    painted(new THREE.ConeGeometry(7, 14, 8), BRASS, [hullX - 80, -hullR * 0.72, side * hullR * 0.95], [0, 0, Math.PI / 2]),
  ]),
  ...[-38, 38].map((dx) => painted(new THREE.BoxGeometry(4, 34, 4), BRONZE, [hullX + dx, gondolaY + 30, 0])),
  // The tail cone the propeller turns on.
  painted(new THREE.CylinderGeometry(6, 9, 14, 8), BRONZE, [tailX + 2, 0, 0], [0, 0, Math.PI / 2]),
  // Bunting from the nose down to the gondola and from the gondola back to the lower fin.
  ...bunting(new THREE.Vector3(noseX - 18, -hullR * 0.45, 0), new THREE.Vector3(hullX + GONDOLA_HALF, gondolaY + 14, 0), 18),
  ...bunting(new THREE.Vector3(hullX - GONDOLA_HALF, gondolaY + 14, 0), new THREE.Vector3(tailX + 50, -hullR * 1.3, 0), 22),
])

// Low metalness: a metallic envelope mirrors the green park and reads olive, not gold.
export const BLIMP_HULL_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.45, flatShading: true, emissive: '#2a1600' }),
  { color: '#fff4d0', intensity: 0.45, power: 3 },
)

/** Where the propeller turns (about x), just behind the tail cone. */
export const BLIMP_PROP_AT: [number, number, number] = [tailX - 8, 0, 0]

/** Four pitched brass blades with cream tips round a hub, on its axis (x). */
export const BLIMP_PROP_GEO = mergePainted([
  painted(new THREE.SphereGeometry(8, 8, 6), BRASS),
  ...[0, 1, 2, 3].flatMap((k) => {
    const a = (k * Math.PI) / 2
    const along = (d: number): [number, number, number] => [0, Math.cos(a) * d, Math.sin(a) * d]
    return [
      painted(new THREE.BoxGeometry(3, 34, 14), BRASS, along(22), [a + 0.55, 0, 0]),
      painted(new THREE.BoxGeometry(3, 9, 14), CREAM, along(43), [a + 0.55, 0, 0]),
    ]
  }),
])

/** The glint sweeping along the hull: an arc over the top of a unit ring, placed and scaled each frame (GoldenBlimp.tsx). */
export const BLIMP_GLINT_GEO = (() => {
  // An open cylinder about y laid along x: θ in (π, 2π) ends up on top.
  const g = new THREE.CylinderGeometry(1.03, 1.03, 1, 16, 1, true, Math.PI - 0.5, Math.PI + 1)
  g.rotateZ(-Math.PI / 2)
  return g
})()

export const BLIMP_GLINT_MAT = new THREE.MeshBasicMaterial({
  color: '#fff3c4',
  transparent: true,
  opacity: 0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
})

/**
 * The gondola's target (#1889), on its side to the rider (+z: the blimp flies broadside on, ahead of the car): a painted
 * gallery bullseye on a board ringed with marquee bulbs, under a hatch of two doors. Layers 1 unit apart, the board on the
 * windows' faces.
 */
export const BLIMP_TARGET = { y: -6, radius: 28, board: 37, bulbRing: 33, bulbs: 16, z: 23.4 } as const
const TAR = '#24140c'
const OXBLOOD = '#5a1420'

export const BLIMP_GONDOLA_GEO = mergePainted([
  painted(new THREE.BoxGeometry(GONDOLA_HALF * 2, 38, 44), CREAM),
  painted(new THREE.CircleGeometry(BLIMP_TARGET.board, 28), TAR, [0, BLIMP_TARGET.y, BLIMP_TARGET.z]),
  // A row of windows down each side, cream mullions between.
  ...[-1, 1].flatMap((side) =>
    [-45, -27, -9, 9, 27, 45].map((x) => painted(new THREE.BoxGeometry(13, 12, 2), WINDOW, [x, 4, side * 22.2])),
  ),
  painted(new THREE.BoxGeometry(GONDOLA_HALF * 2 + 6, 5, 50), GOLD, [0, 21, 0]),
  painted(new THREE.BoxGeometry(GONDOLA_HALF * 2 + 4, 7, 48), CRIMSON, [0, -20, 0]),
  // A rounded brass keel.
  painted(new THREE.CylinderGeometry(20, 20, GONDOLA_HALF * 2 - 8, 10, 1, false, Math.PI / 2, Math.PI), BRASS, [0, -23, 0], [0, 0, Math.PI / 2]),
  painted(new THREE.ConeGeometry(22, 30, 4), GOLD, [GONDOLA_HALF + 8, -2, 0], [0, 0, -Math.PI / 2]),
  painted(new THREE.ConeGeometry(18, 18, 4), CRIMSON, [-GONDOLA_HALF - 5, -2, 0], [0, 0, Math.PI / 2]),
])

export const BLIMP_GONDOLA_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.6, flatShading: true }),
)

export const BLIMP_GONDOLA_EXPOSED_MAT = withRim(
  new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.2,
    roughness: 0.5,
    flatShading: true,
    emissive: '#ff9a00',
    emissiveIntensity: 1.2,
  }),
  { color: '#ffd27a', intensity: 0.9, power: 2 },
)

/** The bullseye on the board: its own unlit mesh, so the open gondola's glow doesn't wash its rings out. */
export const BLIMP_BULLSEYE_GEO = mergePainted(
  [BLIMP_TARGET.radius, 22, 15, 8, 3.5].map((r, i) =>
    painted(new THREE.CircleGeometry(r, 28), i === 4 ? GOLD : i % 2 ? CREAM : CRIMSON, [0, BLIMP_TARGET.y, BLIMP_TARGET.z + 1 + i]),
  ),
)
export const BLIMP_BULLSEYE_MAT = new THREE.MeshBasicMaterial({ vertexColors: true })

/**
 * One hatch door, hinged on its outer edge at the origin and reaching +x over half the target: oxblood with brass straps,
 * dark whatever the gondola's state, so a shut hatch reads shut. Drawn with `BLIMP_GONDOLA_MAT`.
 */
export const BLIMP_HATCH_DOOR_GEO = mergePainted([
  painted(new THREE.BoxGeometry(BLIMP_TARGET.radius, BLIMP_TARGET.radius * 2, 2), OXBLOOD, [BLIMP_TARGET.radius / 2, 0, 0]),
  ...[-0.6, 0.6].map((y) => painted(new THREE.BoxGeometry(BLIMP_TARGET.radius * 0.8, 3, 3), BRASS, [BLIMP_TARGET.radius * 0.4, y * BLIMP_TARGET.radius, 0])),
])

/** The hatch's doors' hinges, either side of the target, in front of it; a door swings out towards the rider. */
export const BLIMP_HATCH_HINGE_Z = BLIMP_TARGET.z + 7

function bulbsGeo(half: 0 | 1): THREE.BufferGeometry {
  const { bulbs, bulbRing, y, z } = BLIMP_TARGET
  return mergePainted(
    Array.from({ length: bulbs / 2 }, (_, i) => {
      const a = ((2 * i + half) / bulbs) * Math.PI * 2
      return painted(new THREE.SphereGeometry(3.6, 8, 6), '#ffffff', [Math.cos(a) * bulbRing, y + Math.sin(a) * bulbRing, z + 2])
    }),
  )
}

/** The target's marquee bulbs, every other one in each, so the two halves chase. */
export const BLIMP_BULB_GEOS = [bulbsGeo(0), bulbsGeo(1)] as const

/** The bulbs lit (past tone mapping, so they burn), and dark. */
export const BLIMP_BULB_LIT_MAT = new THREE.MeshBasicMaterial({ color: '#fff0b8', toneMapped: false })
export const BLIMP_BULB_DARK_MAT = new THREE.MeshBasicMaterial({ color: '#3a2412' })

/** Not GOLDEN_BODY_MAT: its blown-out glow reads as flat discs at this size. */
export const BLIMP_BALLOON_MAT = withRim(
  new THREE.MeshStandardMaterial({
    color: '#ffc61a',
    emissive: '#ff9d00',
    emissiveIntensity: 0.4,
    metalness: 0.35,
    roughness: 0.25,
  }),
  { color: '#fff0b0', intensity: 0.7, power: 2.5 },
)

/** BALLOON_GEO's knot (y -35), scaled. */
const BLIMP_KNOT_DROP = 35 * balloonScale * 1.05

/** The tow line leaves a hook under the stern, clear of the propeller. */
export const BLIMP_CABLE_GEO = (() => {
  const hook = new THREE.Vector3(tailX + 70, 2 - blimpHullRadius(tailX + 70), 0)
  const knots = [hook, ...balloons.map(([x, y]) => new THREE.Vector3(x, y - BLIMP_KNOT_DROP, 0))]
  return mergePainted(knots.slice(1).map((k, i) => cable(knots[i], k, 1.6, '#4a3a20')))
})()

export const BLIMP_CABLE_MAT = new THREE.MeshBasicMaterial({ vertexColors: true })

/** The grapple (#1426): a unit length up +y from the gondola, stretched down to the car each frame; thin at the car's end, near the eye. */
export const BLIMP_GRAPPLE_GEO = painted(new THREE.CylinderGeometry(0.35, 2.2, 1, 5), '#4a3a20', [0, 0.5, 0])

/**
 * The grapple's hook (#1888), on the line's end and turned with it: a gold shank down +y and a J bowl past it with its barb,
 * big enough to read high in the rider's view as it takes the car.
 */
export const BLIMP_HOOK_GEO = mergePainted([
  painted(new THREE.CylinderGeometry(0.3, 0.3, 2, 6), GOLD, [0, 1, 0]),
  painted(new THREE.TorusGeometry(1.1, 0.3, 6, 10, Math.PI), GOLD, [1.1, 2, 0]),
  painted(new THREE.ConeGeometry(0.45, 0.9, 5), BRASS, [2.2, 1.6, 0], [Math.PI, 0, 0]),
])

/** A gas cell bulging under the hull (#1426): crimson fabric under a gold girth band. Lit like the gondola. */
export const BLIMP_CELL_GEO = mergePainted([
  painted(new THREE.SphereGeometry(1, 14, 10).scale(50, 30, 34), CRIMSON),
  painted(new THREE.CylinderGeometry(35, 35, 6, 14), GOLD, [0, 0, 0], [0, 0, Math.PI / 2]),
])

/** For ShaderWarmup (`warmable.ts`). */
export const BLIMP_WARMUP: readonly Warmable[] = [
  BLIMP_HULL_MAT,
  BLIMP_GLINT_MAT,
  BLIMP_GONDOLA_MAT,
  BLIMP_GONDOLA_EXPOSED_MAT,
  BLIMP_BALLOON_MAT,
  BLIMP_CABLE_MAT,
  BLIMP_BULB_LIT_MAT,
  BLIMP_BULB_DARK_MAT,
  BLIMP_BULLSEYE_MAT,
]
