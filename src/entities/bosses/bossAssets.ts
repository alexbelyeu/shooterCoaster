import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mergePainted, painted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { withRim } from '@/entities/enemies/enemyRim'
import { gradientNoiseGlsl } from '@/levels/environments/shared/noiseGlsl'
import { createRng } from '@/utils/rng'
import { BLIMP_LAYOUT, blimpHullRadius } from './bossSpecs'
import { KRAKEN_HEAD } from './krakenMotion'
import { MEDUSA_BUST } from './medusaMotion'

// Module-level singletons like SharedEnemyAssets; ShaderWarmup walks these exports too.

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

export const BLIMP_GONDOLA_GEO = mergePainted([
  painted(new THREE.BoxGeometry(GONDOLA_HALF * 2, 38, 44), CREAM),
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

// ── The Kraken (Ocean) ──

// Dark wet teal on top (the brief's #184a5a) reads dark against the sea; a salmon sucker side faces the rider and
// the coral pads are the brightest thing on it, where it is shot.
const KRAKEN_TEAL = '#184a5a'
const KRAKEN_SUN = '#22606e'
const KRAKEN_DARK = '#0b2631'
const KRAKEN_UNDERSIDE = '#e7a898'
const KRAKEN_SUCKER = '#ffb3a0'
const PAD_CORAL = '#ff7a5c'

/** Paints each triangle of a non-indexed `geo` the colour `paint` picks for its centroid. */
function paintTriangles(geo: THREE.BufferGeometry, paint: (out: THREE.Color, x: number, y: number, z: number) => void): THREE.BufferGeometry {
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  for (let t = 0; t < pos.count; t += 3) {
    paint(
      c,
      (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3,
      (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3,
      (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3,
    )
    for (let k = 0; k < 3; k++) c.toArray(colors, (t + k) * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geo
}

/** One tapered segment: base at y 0, height 1, radius 1 (instance scale: radius, length, radius); its −x side faces the rider. */
function tentacleSegmentGeo(): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(0.86, 1, 1, 14, 1, true).translate(0, 0.5, 0).toNonIndexed()
  body.deleteAttribute('uv')
  const top = new THREE.Color(KRAKEN_TEAL)
  const back = new THREE.Color(KRAKEN_DARK)
  const under = new THREE.Color(KRAKEN_UNDERSIDE)
  paintTriangles(body, (out, x, _y, z) => {
    const side = -x / Math.hypot(x, z)
    out.lerpColors(back, top, THREE.MathUtils.smoothstep(side, -0.9, 0)).lerp(under, THREE.MathUtils.smoothstep(side, 0.55, 0.85))
  })
  const sucker = (y: number, z: number) => painted(new THREE.SphereGeometry(0.24, 8, 4), KRAKEN_SUCKER, [-0.88, y, z])
  return mergePainted([body, sucker(0.2, 0.24), sucker(0.5, -0.24), sucker(0.8, 0.24)])
}

export const KRAKEN_SEGMENT_GEO = tentacleSegmentGeo()

/** Glossy: the specular and a pale rim pick out the wet dark skin against the sea. */
export const KRAKEN_SKIN_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.15, flatShading: true, emissive: '#031419' }),
  { color: '#9ff2ff', intensity: 0.7, power: 3 },
)

/** Sucker pad facing −x: a salmon rim around a glowing coral cup. */
export const KRAKEN_PAD_GEO = mergePainted([
  painted(new THREE.TorusGeometry(25, 8, 8, 22), KRAKEN_SUCKER, [0, 0, 0], [0, Math.PI / 2, 0]),
  painted(new THREE.CylinderGeometry(23, 20, 7, 22), PAD_CORAL, [-1, 0, 0], [0, 0, Math.PI / 2]),
  painted(new THREE.SphereGeometry(10, 10, 6), '#fff0ea', [-5, 0, 0]),
])

export const KRAKEN_PAD_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, emissive: '#ff5a3c', emissiveIntensity: 1.1 }),
  { color: '#ffe2d8', intensity: 0.9, power: 2 },
)

function paintHead(sun: THREE.Color, skin: THREE.Color, blotch: THREE.Color) {
  return (out: THREE.Color, x: number, y: number, z: number) => {
    const n = Math.sin(x * 0.028) * Math.sin(y * 0.034 + 1) * Math.sin(z * 0.03 + 2)
    if (n > 0.3) out.copy(blotch)
    else out.lerpColors(skin, sun, THREE.MathUtils.smoothstep(y, 0.2 * KRAKEN_HEAD.ry, 1.3 * KRAKEN_HEAD.ry))
  }
}

/** A low dome with a mantle swelling up behind it, +z towards the rider; the eye sits in a dark socket under a heavy brow. */
function headGeo(): THREE.BufferGeometry {
  const { rx, ry, rz, eyeRadius, eyeUp, eyeOut } = KRAKEN_HEAD
  const paint = paintHead(new THREE.Color(KRAKEN_SUN), new THREE.Color(KRAKEN_TEAL), new THREE.Color(KRAKEN_DARK))
  const dome = new THREE.SphereGeometry(1, 34, 18, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(rx, ry, rz).toNonIndexed()
  const mantle = new THREE.SphereGeometry(1, 26, 16)
    .scale(rx * 0.62, ry * 0.95, rz * 0.72)
    .rotateX(-0.45)
    .translate(0, ry * 0.5, -rz * 0.3)
    .toNonIndexed()
  for (const g of [dome, mantle]) {
    g.deleteAttribute('uv')
    paintTriangles(g, paint)
  }
  const socket = painted(new THREE.TorusGeometry(eyeRadius * 1.02, 9, 8, 24), KRAKEN_DARK, [0, eyeUp, eyeOut - 10])
  const brow = painted(new THREE.TorusGeometry(eyeRadius * 1.15, 15, 8, 22, Math.PI), KRAKEN_DARK, [0, eyeUp + 8, eyeOut - 12], [-0.3, 0, 0])
  return mergePainted([dome, mantle, socket, brow])
}

export const KRAKEN_HEAD_GEO = headGeo()

/** One big eye looking along +z: a gold iris, a slit pupil and a white glint. */
export const KRAKEN_EYE_GEO = mergePainted([
  painted(new THREE.SphereGeometry(KRAKEN_HEAD.eyeRadius, 20, 14), '#ffd23a'),
  painted(new THREE.BoxGeometry(8, KRAKEN_HEAD.eyeRadius * 1.5, 4), '#0a0a0a', [0, 0, KRAKEN_HEAD.eyeRadius * 0.97]),
  painted(new THREE.SphereGeometry(KRAKEN_HEAD.eyeRadius * 0.2, 10, 6), '#ffffff', [
    KRAKEN_HEAD.eyeRadius * 0.38, KRAKEN_HEAD.eyeRadius * 0.4, KRAKEN_HEAD.eyeRadius * 0.83,
  ]),
])

export const KRAKEN_EYE_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0, emissive: '#ffb000', emissiveIntensity: 0.9 }),
  { color: '#fff2b0', intensity: 0.8, power: 2 },
)

// ── The Giant Scorpion (Desert) ──

// The small scorpion's colours: plum-black chitin reads against gold sand, amber underside and joints against the dark.
const CHITIN = '#2a1626'
const CHITIN_EDGE = '#3a1622'
const CHITIN_SUN = '#40223a'
const DUST = '#a8814c'
const AMBER = '#e0701e'
const AMBER_HOT = '#ffb347'

const _chitin = new THREE.Color(CHITIN)
const _sun = new THREE.Color(CHITIN_SUN)
const _dust = new THREE.Color(DUST)
const _amber = new THREE.Color(AMBER)

/**
 * Chitin with desert dust settled on it, by each triangle's height in a unit shape (y -1 to 1): a lit crown,
 * plum-black flanks fading to sand down to `split`, the amber underside below it; a speckle of dust breaks the fade.
 */
function dusted(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, split = -0.25): THREE.BufferGeometry {
  return paintedAt(geo, (x, y, z) => {
    if (y < split - 0.2) return _amber
    const speckle = y < 0 ? (Math.abs(Math.floor(x * 41 + z * 29 + y * 17)) % 5) * 0.06 : 0
    const fall = THREE.MathUtils.smoothstep(-y, 0, 0.2 - split) * 0.7 + speckle
    return new THREE.Color().lerpColors(y > 0.45 ? _sun : _chitin, _dust, Math.min(1, fall))
  }, matrix)
}

/** `geo` painted per triangle: `under` below `split` (its own y, before placing), `top` above. */
function twoTone(geo: THREE.BufferGeometry, top: string, under: string, split: number, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.toNonIndexed()
  geo.dispose()
  g.deleteAttribute('uv')
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const a = new THREE.Color(top)
  const b = new THREE.Color(under)
  for (let t = 0; t < pos.count; t += 3) {
    const y = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3
    const c = y < split ? b : a
    for (let k = 0; k < 3; k++) c.toArray(colors, (t + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g.applyMatrix4(matrix)
}

const shell = (rx: number, ry: number, rz: number, at: [number, number, number], split = -0.25) =>
  dusted(new THREE.SphereGeometry(1, 14, 8), pose(at, [0, 0, 0], [rx, ry, rz]), split)

/** A faceted low dome (tergite) on a segment's back, its rear edge dipping under the next one like a shingle. */
const plate = (rx: number, rz: number, at: [number, number, number], tilt = -0.12) =>
  dusted(new THREE.SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), pose(at, [tilt, Math.PI / 8, 0], [rx, 22, rz]), -2)

const ABDOMEN = [0, 1, 2, 3, 4].map((k) => ({ rx: 150 - 11 * k, ry: 60 - 3 * k, z: -25 - 58 * k, y: 95 - 3 * k }))

/** +z is its head. */
export const SCORPION_BODY_GEO = mergePainted([
  shell(150, 70, 165, [0, 100, 125]),
  // The carapace: a broad plate with a raised keel down its middle.
  plate(128, 140, [0, 150, 125], 0.08),
  dusted(new THREE.OctahedronGeometry(1, 0), pose([0, 172, 120], [0, 0, 0], [26, 18, 120]), -2),
  ...ABDOMEN.flatMap((p) => [
    shell(p.rx, p.ry, 55, [0, p.y, p.z]),
    plate(p.rx * 0.88, 40, [0, p.y + p.ry * 0.8, p.z - 6]),
  ]),
  shell(50, 48, 50, [0, 112, -280], -0.5),
  ...[-1, 1].map((side) => painted(new THREE.BoxGeometry(30, 34, 56), CHITIN_EDGE, [side * 36, 78, 285], [0.3, side * 0.2, 0])),
])

export const SCORPION_GLOW_GEO = mergePainted([
  ...ABDOMEN.map((p) =>
    paintedAt(new THREE.TorusGeometry(1, 0.07, 5, 24), AMBER_HOT, pose([0, p.y, p.z + 29], [0, 0, 0], [p.rx * 0.85, p.ry * 0.85, 60])),
  ),
  ...[-1, 1].map((side) => painted(new THREE.SphereGeometry(14, 8, 6), AMBER_HOT, [side * 40, 160, 235])),
])

// Less metal and gloss than the small scorpion: at this size its broad facets mirror the pale sky and read grey.
export const SCORPION_SHELL_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.6, flatShading: true, emissive: '#1a0610' }),
  { color: '#ffd9a0', intensity: 0.55, power: 2.5 },
)

export const SCORPION_GLOW_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, emissive: '#ff8a1a', emissiveIntensity: 1.5 }),
  { color: '#ffe0b0', intensity: 0.5, power: 2 },
)

/** Unit segment from y 0 to 1 (instance scale: radius, length, radius); dark, as amber legs read as stilts from above. */
export const SCORPION_LIMB_GEO = twoTone(
  new THREE.CylinderGeometry(0.75, 1, 1, 6, 4).translate(0, 0.5, 0),
  CHITIN_EDGE,
  AMBER_HOT,
  0.2,
  new THREE.Matrix4(),
)

export const SCORPION_LIMB_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.55, flatShading: true, emissive: '#2a0c04' }),
  { color: '#ffd9a0', intensity: 0.6, power: 2.2 },
)

/** Along +z around its palm, the fixed finger on +x. */
export const SCORPION_CLAW_GEO = mergePainted([
  dusted(new THREE.SphereGeometry(1, 12, 8), pose([0, 0, 0], [0, 0, 0], [72, 54, 95]), -0.3),
  painted(new THREE.ConeGeometry(28, 150, 6).rotateX(Math.PI / 2), CHITIN, [32, 0, 140], [0, -0.12, 0]),
  painted(new THREE.SphereGeometry(13, 6, 5), AMBER_HOT, [44, 0, 72]),
])

/** Hinged at its origin; opens by turning about y. */
export const SCORPION_FINGER_GEO = mergePainted([
  painted(new THREE.ConeGeometry(25, 145, 6).rotateX(Math.PI / 2).translate(0, 0, 72), CHITIN),
  painted(new THREE.SphereGeometry(20, 6, 5), AMBER_HOT),
])

export const SCORPION_FINGER_HINGE: [number, number, number] = [-30, 0, 70]

/** Along +y around its middle. */
export const SCORPION_TAIL_SEGMENT_GEO = mergePainted([
  dusted(new THREE.SphereGeometry(1, 10, 6), pose([0, 0, 0], [0, 0, 0], [46, 62, 46]), -0.9),
  // A dorsal plate on its outer (-z) curve.
  dusted(new THREE.CylinderGeometry(1, 0.8, 1, 6, 1), pose([0, 4, -40], [Math.PI / 2, 0, 0], [34, 14, 48]), -2),
  painted(new THREE.TorusGeometry(42, 9, 5, 14), AMBER_HOT, [0, -48, 0], [Math.PI / 2, 0, 0]),
])

export const SCORPION_TAIL_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.6, flatShading: true, emissive: '#1a0610' }),
  { color: '#ffd9a0', intensity: 0.8, power: 2.2 },
)

const VENOM_DEEP = new THREE.Color('#9a1410')
const VENOM_HOT = new THREE.Color('#ff7a2a')

/** Along +y from its base, the barb hooking towards +z: a venom bulb glowing hotter towards the barb, a bead on its tip. */
export const SCORPION_STINGER_GEO = mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 14, 10), (_x, y) => new THREE.Color().lerpColors(VENOM_DEEP, VENOM_HOT, (y + 1) / 2),
    pose([0, 40, 0], [0, 0, 0], [46, 58, 46])),
  // Glowing seams round the bulb.
  ...[[14, 40], [38, 46], [62, 41]].map(([y, r]) => painted(new THREE.TorusGeometry(r, 3, 4, 16), '#ffc060', [0, y, 0], [Math.PI / 2, 0, 0])),
  painted(new THREE.ConeGeometry(17, 95, 8), '#ff4422', [0, 120, 22], [0.45, 0, 0]),
  painted(new THREE.OctahedronGeometry(9, 0), '#ffe08a', [0, 162, 42]),
])

export const SCORPION_STINGER_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.1, emissive: '#ff3a10', emissiveIntensity: 0.9 }),
  { color: '#ffc0a0', intensity: 0.6, power: 2.2 },
)

export const SCORPION_STINGER_EXPOSED_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1, emissive: '#ff3300', emissiveIntensity: 2 }),
  { color: '#ffd0a0', intensity: 1, power: 2 },
)

/** The tell's dune: mesh scale (radius, height, radius). */
export const SCORPION_MOUND_GEO = (() => {
  const g = new THREE.SphereGeometry(1, 28, 9, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed()
  g.deleteAttribute('uv')
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const bump = 1 + 0.12 * Math.sin(x * 7.1 + z * 3.3) * Math.cos(z * 6.2 - x * 2.1)
    pos.setXYZ(i, x * bump, pos.getY(i) * bump, z * bump)
  }
  const colors = new Float32Array(pos.count * 3)
  // Darker than the terrain ramp: the dome faces the sun more than the ground and read pale.
  const sand = [new THREE.Color('#a8864c'), new THREE.Color('#9a7842'), new THREE.Color('#b08e54')]
  for (let t = 0; t < pos.count; t += 3) {
    const c = sand[Math.abs(Math.floor(pos.getX(t) * 13 + pos.getZ(t) * 7)) % sand.length]
    for (let k = 0; k < 3; k++) c.toArray(colors, (t + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
})()

export const SCORPION_MOUND_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true })

// ── The Yeti (Antarctica) ──
// Blue-grey fur, never white on the snow; a blue face and palms, navy claws and feet so it reads from the ridge.

const FUR_LIGHT = ['#dbe4f0', '#cdd8e8', '#e6edf6']
const FUR_SHADE = ['#8ea2bf', '#7f94b3', '#9aaecb']
const FACE_BLUE = '#2f4f8f'
const NAVY = '#1d2a4a'
const NAVY_DEEP = '#121a30'
const ICE = '#8fe0ff'

/** `geo` painted per triangle in shaggy light fur above `split` (its own y) and shaded fur below, then placed. */
function fur(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, split = -0.2): THREE.BufferGeometry {
  const g = geo.toNonIndexed()
  geo.dispose()
  g.deleteAttribute('uv')
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const light = FUR_LIGHT.map((c) => new THREE.Color(c))
  const shade = FUR_SHADE.map((c) => new THREE.Color(c))
  for (let t = 0; t < pos.count; t += 3) {
    const y = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3
    const pick = Math.abs(Math.floor(pos.getX(t) * 37 + pos.getZ(t) * 23 + y * 11)) % 3
    const c = (y < split ? shade : light)[pick]
    for (let k = 0; k < 3; k++) c.toArray(colors, (t + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g.applyMatrix4(matrix)
}

const furBall = (at: [number, number, number], scale: [number, number, number], split?: number, detail = 1) =>
  fur(new THREE.IcosahedronGeometry(1, detail), pose(at, [0, 0, 0], scale), split)

const TUFT_LIGHT = FUR_LIGHT.map((c) => new THREE.Color(c))
const TUFT_SHADE = FUR_SHADE.map((c) => new THREE.Color(c))
const _tuftDir = new THREE.Vector3()
const _tuftQ = new THREE.Quaternion()
const _tuftUp = new THREE.Vector3(0, 1, 0)
const _tuftM = new THREE.Matrix4()
const _tuftS = new THREE.Vector3()

/**
 * One tuft: a four-sided shard rooted at `at`, its tip hanging along `normal` bent down by `droop`,
 * its facets in two fur shades (shaded when `shaded`) so each one catches the light. `stretchY` squashes it
 * for a unit limb, whose instance scale stretches y.
 */
function tuft(at: THREE.Vector3, normal: THREE.Vector3, length: number, droop: number, shaded: boolean, rng: () => number, stretchY = 1) {
  const tones = shaded ? TUFT_SHADE : TUFT_LIGHT
  const [a, b] = [tones[Math.floor(rng() * 3)], tones[Math.floor(rng() * 3)]]
  const cone = new THREE.ConeGeometry(length * 0.42, length, 4, 1, true).translate(0, length / 2, 0).rotateY(rng() * Math.PI)
  _tuftDir.copy(normal).multiplyScalar(1 - droop).addScaledVector(_tuftUp, -droop).normalize()
  _tuftQ.setFromUnitVectors(_tuftUp, _tuftDir)
  const root = at.clone().addScaledVector(normal, -length * 0.3)
  _tuftM.compose(root, _tuftQ, _tuftS.set(1, 1, 1))
  const g = paintedAt(cone, (x) => (x > 0 ? a : b), _tuftM)
  return stretchY === 1 ? g : g.translate(0, -root.y, 0).scale(1, 1 / stretchY, 1).translate(0, root.y, 0)
}

interface TuftCoatOptions { from?: number; to?: number; droop?: number; split?: number; skip?: (p: THREE.Vector3) => boolean }

/**
 * Layered tufts over an ellipsoid (centre, radii): rows from polar angle `from` to `to` (fractions of pi from the
 * top), each row offset half a step like shingles, shaded below the centre plus `split` x its height radius.
 * `skip` leaves a window bare (the face, the chest plate).
 */
function tuftCoat(
  seed: number, centre: [number, number, number], radii: [number, number, number], length: number,
  { from = 0.12, to = 0.8, droop = 0.55, split = -0.25, skip }: TuftCoatOptions = {},
): THREE.BufferGeometry[] {
  const rng = createRng(seed)
  const out: THREE.BufferGeometry[] = []
  const rows = Math.max(2, Math.round(((to - from) * Math.PI * radii[1]) / (length * 0.62)))
  for (let r = 0; r < rows; r++) {
    const phi = Math.PI * (from + ((to - from) * (r + 0.5)) / rows)
    const ring = (radii[0] + radii[2]) * 0.5 * Math.sin(phi)
    const count = Math.max(5, Math.round((2 * Math.PI * ring) / (length * 0.55)))
    for (let k = 0; k < count; k++) {
      const theta = (2 * Math.PI * (k + (r % 2) * 0.5 + (rng() - 0.5) * 0.3)) / count
      const ux = Math.sin(phi) * Math.sin(theta)
      const uy = Math.cos(phi)
      const uz = Math.sin(phi) * Math.cos(theta)
      const p = new THREE.Vector3(centre[0] + ux * radii[0], centre[1] + uy * radii[1], centre[2] + uz * radii[2])
      if (skip?.(p)) continue
      const n = new THREE.Vector3(ux / radii[0], uy / radii[1], uz / radii[2]).normalize()
      out.push(tuft(p, n, length * (0.85 + rng() * 0.3), droop, uy < split, rng))
    }
  }
  return out
}

/** Rings of tufts round an upright cylinder (centre, radius, y from bottom to top). */
function tuftRings(seed: number, centre: [number, number], radius: number, ys: number[], length: number, stretchY = 1): THREE.BufferGeometry[] {
  const rng = createRng(seed)
  const out: THREE.BufferGeometry[] = []
  ys.forEach((y, r) => {
    const count = Math.max(5, Math.round((2 * Math.PI * radius) / (length * 0.55)))
    for (let k = 0; k < count; k++) {
      const theta = (2 * Math.PI * (k + (r % 2) * 0.5)) / count
      const n = new THREE.Vector3(Math.sin(theta), 0, Math.cos(theta))
      const p = new THREE.Vector3(centre[0] + n.x * radius, y, centre[1] + n.z * radius)
      out.push(tuft(p, n, length * (0.85 + rng() * 0.3), 0.5, r === 0, rng, stretchY))
    }
  })
  return out
}

const CHEST_WINDOW = (p: THREE.Vector3) => p.z > 40 && Math.hypot(p.x / 1.1, p.y - 555) < 125

/** Feet at y 0, +z towards the rider; the head, arms, fists and chest are separate. */
export const YETI_BODY_GEO = mergePainted([
  furBall([0, 540, 0], [235, 250, 165], -0.35, 2),
  furBall([0, 330, -10], [175, 120, 135], 0.2),
  ...tuftCoat(11, [0, 540, 0], [228, 242, 158], 64, { from: 0.1, to: 0.78, skip: CHEST_WINDOW }),
  ...tuftCoat(12, [0, 330, -10], [170, 115, 130], 56, { from: 0.35, to: 0.72, split: 0.1 }),
  ...[-1, 1].flatMap((side) => [
    furBall([side * 215, 680, 0], [100, 95, 100]),
    ...tuftCoat(13 + side, [side * 215, 680, 0], [96, 90, 96], 50, { from: 0.08, to: 0.6, droop: 0.6 }),
    fur(new THREE.CylinderGeometry(78, 66, 290, 8, 3), pose([side * 110, 170, 0]), 0.3),
    ...tuftRings(15 + side, [side * 110, 0], 72, [80, 160, 240], 54),
    painted(new THREE.BoxGeometry(130, 50, 190), NAVY, [side * 112, 25, 25]),
    ...[-1, 0, 1].map((k) => painted(new THREE.ConeGeometry(14, 40, 5).rotateX(Math.PI / 2), NAVY_DEEP, [side * 112 + k * 40, 22, 135])),
  ]),
  // A shelf of fur over the chest, so the chest plate sits in a hollow.
  furBall([0, 645, 110], [150, 50, 60], 0.5),
  ...tuftCoat(18, [0, 645, 110], [146, 48, 58], 44, { from: 0.35, to: 0.7, droop: 0.7, split: -2 }),
])

export const YETI_FUR_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.9, flatShading: true }),
  { color: '#bfe6ff', intensity: 0.7, power: 2.4 },
)

/** Head about its neck; +z its face. */
export const YETI_HEAD_GEO = mergePainted([
  furBall([0, 30, -10], [125, 120, 120], -0.5),
  furBall([0, 140, -30], [70, 45, 70], 0),
  // A crown of tufts and a mane framing the face.
  ...tuftCoat(21, [0, 30, -10], [120, 116, 116], 46, { from: 0.05, to: 0.7, droop: 0.45, split: -0.6, skip: (p) => p.z > 20 && Math.abs(p.x) < 95 && p.y < 95 }),
  paintedAt(new THREE.SphereGeometry(1, 12, 8), FACE_BLUE, pose([0, 10, 82], [0, 0, 0], [80, 72, 42])),
  painted(new THREE.BoxGeometry(110, 24, 30), NAVY_DEEP, [0, 48, 108], [0.25, 0, 0]),
  ...[-1, 1].map((side) => painted(new THREE.SphereGeometry(13, 8, 6), ICE, [side * 30, 30, 118])),
])

/** Its mouth, scaled open on y by the roar. */
export const YETI_MOUTH_GEO = mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 10, 6), '#5a1424', pose([0, 0, 0], [0, 0, 0], [40, 22, 14])),
  ...[-1, 1].map((side) => painted(new THREE.ConeGeometry(6, 18, 4), '#f2f6ff', [side * 22, 14, 6], [Math.PI, 0, 0])),
])

export const YETI_MOUTH_OFFSET: [number, number, number] = [0, -32, 112]

/** Unit limb from y 0 to 1 (instance scale: radius, length, radius): shaggy fur, shaded underneath, tufts hanging back to the shoulder. */
export const YETI_LIMB_GEO = mergePainted([
  fur(new THREE.CylinderGeometry(0.85, 1, 1, 8, 3).translate(0, 0.5, 0), new THREE.Matrix4(), 0.35),
  ...tuftRings(31, [0, 0], 0.92, [0.35, 0.62, 0.9], 0.75, 4.5),
])

/** Fist about its centre: fur cuff, blue palm and knuckles, navy claws pointing at the rider (+z). */
export const YETI_FIST_GEO = mergePainted([
  furBall([0, 55, -10], [70, 50, 70], -0.3),
  ...tuftRings(41, [0, -10], 66, [70], 38),
  paintedAt(new THREE.IcosahedronGeometry(1, 1), FACE_BLUE, pose([0, 0, 10], [0, 0, 0], [66, 62, 72])),
  ...[-1, 0, 1].map((k) => painted(new THREE.ConeGeometry(11, 46, 5).rotateX(Math.PI / 2), NAVY_DEEP, [k * 30, -20, 82], [0.4, 0, 0])),
])

/** An ice heart in a navy plate: dim while it hides, blazing while it roars. */
export const YETI_CHEST_GEO = mergePainted([
  paintedAt(new THREE.SphereGeometry(1, 14, 8), NAVY, pose([0, 0, -12], [0, 0, 0], [92, 100, 30])),
  paintedAt(new THREE.OctahedronGeometry(1, 0), ICE, pose([0, 0, 14], [0, 0, 0], [46, 60, 22])),
])

export const YETI_CHEST_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, emissive: '#1a5a88', emissiveIntensity: 0.4 }),
  { color: '#bfe6ff', intensity: 0.5, power: 2.2 },
)

export const YETI_CHEST_EXPOSED_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, emissive: '#5fd8ff', emissiveIntensity: 2 }),
  { color: '#e0f6ff', intensity: 1, power: 2 },
)

export const SNOWBALL_GEO = new THREE.IcosahedronGeometry(44, 1).deleteAttribute('uv')

// Faintly ice-lit so it reads against the pale sky and the snow.
export const SNOWBALL_MAT = withRim(
  new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.8, metalness: 0, flatShading: true, emissive: '#3a8ad0', emissiveIntensity: 0.35 }),
  { color: '#8fe0ff', intensity: 1.1, power: 1.8 },
)

// ── The Magma Titan (Inferno) ──
// Cracked obsidian lit only by its own lava: Voronoi cracks glowing through every surface (hotter as its hp drops),
// painted lava (eyes, vents, heart, crown, joints) glowing on top, and a warm rim for the edges (dark levels read by
// emissive edges, never by a brighter frame).

const OBSIDIAN = ['#16111a', '#1d151c', '#241a1e']
const OBSIDIAN_EDGE = '#2e2024'
const LAVA = '#ff6a10'
const LAVA_HOT = '#ffc040'

/** Obsidian painted per triangle in three near-blacks, then placed. */
function obsidian(geo: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.toNonIndexed()
  geo.dispose()
  g.deleteAttribute('uv')
  const pos = g.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const shades = OBSIDIAN.map((c) => new THREE.Color(c))
  for (let t = 0; t < pos.count; t += 3) {
    const pick = Math.abs(Math.floor(pos.getX(t) * 31 + pos.getY(t) * 17 + pos.getZ(t) * 13)) % 3
    for (let k = 0; k < 3; k++) shades[pick].toArray(colors, (t + k) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g.applyMatrix4(matrix)
}

const rock = (at: [number, number, number], scale: [number, number, number], rotation: [number, number, number] = [0, 0, 0], detail = 1) =>
  obsidian(new THREE.IcosahedronGeometry(1, detail), pose(at, rotation, scale))

const spire = (at: [number, number, number], height: number, radius: number, rotation: [number, number, number] = [0, 0, 0]) =>
  obsidian(new THREE.ConeGeometry(radius, height, 5).translate(0, height / 2, 0), pose(at, rotation))

const TITAN_CRACK_PARS = /* glsl */ `
uniform float uGlow;
uniform float uHeat;
varying vec3 vCrackPos;
varying vec3 vCrackNormal;
${gradientNoiseGlsl}
`

/** Crack edges (F2 − F1 of a Voronoi) on three planes blended by the object normal, plus the painted lava. */
const TITAN_CRACK_APPLY = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 w = abs(normalize(vCrackNormal)) + 1e-3;
  w /= (w.x + w.y + w.z);
  vec3 p = vCrackPos * 0.011;
  vec2 vx = voronoi(p.zy);
  vec2 vy = voronoi(p.xz + 7.3);
  vec2 vz = voronoi(p.xy + 3.1);
  float edge = (vx.y - vx.x) * w.x + (vy.y - vy.x) * w.y + (vz.y - vz.x) * w.z;
  float crack = 1.0 - smoothstep(0.03, 0.11, edge);
  vec3 heat = mix(vec3(1.0, 0.22, 0.02) * 0.9, vec3(1.0, 0.86, 0.6) * 4.0, uGlow);
  float painted = smoothstep(0.35, 0.6, vColor.r - vColor.b);
  totalEmissiveRadiance += (heat * crack + vColor.rgb * painted * mix(1.8, 4.0, uGlow)) * uHeat;
}
`

/** One material for its body and every part, so a hit's glow and the defeat's blackout move them all at once. */
export const TITAN_OBSIDIAN_MAT = (() => {
  const material = withRim(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15, flatShading: true }),
    { color: '#ff9a50', intensity: 1.1, power: 2.2 },
  )
  const uniforms = { uGlow: { value: 0 }, uHeat: { value: 1 } }
  material.userData.titan = uniforms
  const rimCompile = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    rimCompile(shader, renderer)
    shader.uniforms.uGlow = uniforms.uGlow
    shader.uniforms.uHeat = uniforms.uHeat
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCrackPos;\nvarying vec3 vCrackNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrackPos = position;\nvCrackNormal = objectNormal;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${TITAN_CRACK_PARS}`)
      .replace('#include <emissivemap_fragment>', TITAN_CRACK_APPLY)
  }
  material.customProgramCacheKey = () => 'sc-enemy-rim-v2-titan-crack'
  return material
})()

/** The one Titan's crack heat (`crackGlow`) and glow multiplier (`defeatHeat`). */
export const TITAN_CRACK_UNIFORMS = TITAN_OBSIDIAN_MAT.userData.titan as { uGlow: { value: number }; uHeat: { value: number } }

/** Hips up (the legs, arms and head are separate); +z towards the rider. */
export const TITAN_BODY_GEO = mergePainted([
  rock([0, 480, -10], [240, 120, 160]),
  rock([0, 680, -20], [230, 180, 160], [0.1, 0, 0]),
  rock([0, 920, -10], [400, 200, 185]),
  obsidian(new THREE.CylinderGeometry(95, 130, 200, 6), pose([0, 1110, 60], [0.3, 0, 0])),
  ...[-1, 1].flatMap((side) => [
    // Chest plates round the heart's hollow, boulders under the vents, spires over the shoulders.
    rock([side * 150, 860, 160], [140, 150, 70], [0, side * 0.35, side * 0.15], 0),
    rock([side * 370, 1030, 0], [165, 140, 150]),
    spire([side * 380, 1060, -90], 330, 70, [-0.35, 0, -side * 0.45]),
    spire([side * 230, 1000, -170], 280, 60, [-0.6, 0, -side * 0.2]),
    paintedAt(new THREE.IcosahedronGeometry(1, 0), LAVA, pose([side * 170, 420, 20], [0, 0, 0], [70, 45, 70])),
  ]),
  // A spine of spires down its back: the cathedral.
  ...[0, 1, 2].map((k) => spire([0, 1050 - k * 170, -200 + k * 10], 380 - k * 80, 80 - k * 12, [-0.5, 0, 0])),
])

/** About its neck; +z its face: a heavy brow over two crater-glow eyes. */
export const TITAN_HEAD_GEO = mergePainted([
  rock([0, 40, 0], [140, 140, 125], [0, 0.4, 0], 0),
  rock([0, 95, 80], [150, 40, 60], [0.2, 0, 0], 0),
  rock([0, -45, 60], [105, 55, 80], [-0.2, 0, 0], 0),
  ...[-1, 1].map((side) => paintedAt(new THREE.IcosahedronGeometry(1, 1), LAVA_HOT, pose([side * 55, 40, 115], [0, 0, 0], [32, 24, 16]))),
  paintedAt(new THREE.BoxGeometry(120, 14, 20), LAVA, pose([0, -55, 135])),
])

/** Hangs from its shoulder (y 0) down to the fist (y −armLength); lava in the elbow and knuckles. */
export const TITAN_ARM_GEO = mergePainted([
  obsidian(new THREE.CylinderGeometry(115, 95, 380, 7).translate(0, -190, 0), new THREE.Matrix4()),
  paintedAt(new THREE.IcosahedronGeometry(1, 0), LAVA, pose([0, -400, 0], [0, 0, 0], [80, 60, 80])),
  obsidian(new THREE.CylinderGeometry(100, 125, 330, 7).translate(0, -585, 0), new THREE.Matrix4()),
  rock([0, -760, 15], [155, 140, 150], [0.3, 0.2, 0], 0),
  ...[-1, 0, 1].map((k) => paintedAt(new THREE.IcosahedronGeometry(1, 0), LAVA, pose([k * 60, -800, 130], [0, 0, 0], [30, 26, 22]))),
])

/** Hip (y 0) to foot; the stride swings it about its hip. */
export const TITAN_LEG_GEO = mergePainted([
  obsidian(new THREE.CylinderGeometry(140, 115, 300, 7).translate(0, -150, 0), new THREE.Matrix4()),
  paintedAt(new THREE.IcosahedronGeometry(1, 0), LAVA, pose([0, -310, 30], [0, 0, 0], [80, 55, 80])),
  obsidian(new THREE.CylinderGeometry(120, 150, 300, 7).translate(0, -470, 0), new THREE.Matrix4()),
  rock([0, -600, 50], [170, 70, 210], [0, 0, 0], 0),
])

/** A crater on its shoulder, brimming with lava. */
export const TITAN_VENT_GEO = mergePainted([
  obsidian(new THREE.CylinderGeometry(95, 140, 110, 7, 1, true), new THREE.Matrix4()),
  paintedAt(new THREE.SphereGeometry(1, 10, 6), LAVA_HOT, pose([0, 25, 0], [0, 0, 0], [92, 50, 92])),
  ...[0, 1, 2, 3, 4].map((k) => spire([Math.cos(k * 1.26) * 105, 30, Math.sin(k * 1.26) * 105], 70 + (k % 2) * 40, 26)),
])

/** The heart behind its chest plates, shut on a dull seam between beats. */
export const TITAN_HEART_SHUT_GEO = mergePainted([
  ...[-1, 1].map((side) => rock([side * 62, 0, -10], [80, 120, 50], [0, side * 0.2, 0], 0)),
  paintedAt(new THREE.BoxGeometry(18, 170, 20), LAVA, pose([0, 0, 20])),
])

/** The plates parted on a blazing core. */
export const TITAN_HEART_OPEN_GEO = mergePainted([
  ...[-1, 1].map((side) => rock([side * 135, 0, -30], [70, 125, 50], [0, side * 0.6, 0], 0)),
  paintedAt(new THREE.IcosahedronGeometry(1, 2), LAVA_HOT, pose([0, 0, 0], [0, 0, 0], [105, 115, 85])),
])

/** A ring of lava spikes on its head. */
export const TITAN_CROWN_GEO = mergePainted([
  painted(new THREE.TorusGeometry(110, 32, 6, 12), OBSIDIAN_EDGE, [0, 0, 0], [Math.PI / 2, 0, 0]),
  ...Array.from({ length: 7 }, (_, k) => {
    const a = (k / 7) * Math.PI * 2
    const tall = k % 2 === 0
    return paintedAt(
      new THREE.ConeGeometry(30, tall ? 210 : 150, 5).translate(0, tall ? 105 : 75, 0),
      tall ? LAVA_HOT : LAVA,
      pose([Math.sin(a) * 110, 10, Math.cos(a) * 110], [Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25]),
    )
  }),
])

// ── The Medusa of the Starr (Climbing Gym) ──
// Modelled, with her blessing, on a real person: warm brown skin (darker underneath, lighter where the hall's light
// falls), a bony jaw with a crisp jawline, high cheekbones, a big straight nose with a sharp bridge from the brow and a
// jewel each side of it, almond eyes with a sideways, mischievous glance, curly dark hair.
// Realistic, flattering proportions, carved in flat facets like the gym's volumes with her bone structure defined (#930);
// faceted curls, and snakes with ridged spines and skulls.

const SKIN_LOW = new THREE.Color('#4f2b19')
const SKIN_HIGH = new THREE.Color('#9b5f3c')
const LIP = '#8a3445'
const BROW = '#1c120e'
const IRIS = '#3d2414'
const GOLD_TRIM = '#ffc845'
const GOWN = '#6a2c91'
const CURLS = ['#140e0b', '#1f1511', '#2b1d16', '#3a281d']

/**
 * `geo` placed by `matrix`, then painted per vertex from deep brown below to a warm highlight on top and on the light
 * side, shadowed where it faces down; `tint` then adjusts a vertex's colour by its position.
 */
function skin(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, tint?: (p: THREE.Vector3, c: THREE.Color) => void): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (g !== geo) geo.dispose()
  g.deleteAttribute('uv')
  g.applyMatrix4(matrix)
  const pos = g.attributes.position
  const nor = g.attributes.normal
  const colors = new Float32Array(pos.count * 3)
  const c = new THREE.Color()
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    const height = Math.min(1, Math.max(0, (pos.getY(i) + 220) / 330))
    const lit = Math.max(0, nor.getY(i)) * 0.25 + Math.max(0, nor.getZ(i)) * 0.15
    c.copy(SKIN_LOW).lerp(SKIN_HIGH, Math.min(1, height * 0.75 + lit))
    c.multiplyScalar(1 - 0.22 * Math.max(0, -nor.getY(i)))
    if (tint) tint(p.fromBufferAttribute(pos, i), c)
    c.toArray(colors, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

/** `geo` (disposed) non-indexed with one normal per face: carved flat, like the gym's holds and volumes. */
function carved(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (g !== geo) geo.dispose()
  g.deleteAttribute('normal')
  g.computeVertexNormals()
  return g
}

type V3 = readonly [number, number, number]
const skinBall = ([x, y, z]: V3, [sx, sy, sz]: V3, detail = 1, rotation: V3 = [0, 0, 0]) =>
  skin(carved(new THREE.IcosahedronGeometry(1, detail)), pose([x, y, z], [...rotation], [sx, sy, sz]))

/** A carved limb from `a` to `b` with `sides` faces round it, radius `ra` at `a` tapering to `rb`. */
function limb(a: V3, b: V3, ra: number, rb: number, sides = 7): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a)
  const to = new THREE.Vector3(...b)
  const dir = to.clone().sub(from)
  const m = new THREE.Matrix4().compose(
    from.clone().add(to).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()),
    new THREE.Vector3(1, 1, 1),
  )
  return skin(carved(new THREE.CylinderGeometry(rb, ra, dir.length(), sides, 1)), m)
}

/** A carved bar through `points`, `r` thick, with a knuckle at each bend. */
function bar(points: V3[], r: number): THREE.BufferGeometry[] {
  return points.flatMap((p, k) => (k === 0 ? [] : [limb(points[k - 1], p, r, r, 5), ...(k + 1 < points.length ? [skinBall(p, [r, r, r], 0)] : [])]))
}

/** The point on her shoulders' surface at (x, y), `lift` out of it. */
function onShoulders(x: number, y: number, lift = 0): V3 {
  const { at, radii } = MEDUSA_BUST.shoulders
  const k = 1 - ((x - at[0]) / radii[0]) ** 2 - ((y - at[1]) / radii[1]) ** 2
  return [x, y, at[2] + radii[2] * Math.sqrt(Math.max(0, k)) + lift]
}

/**
 * Her hand gripping, in its own frame: the wrist at the origin, the fingers along +z, the back of the hand +y and her
 * thumb on `thumb`'s side of x. A carved palm, knuckles, fingers that reach on and curl down (−y) over what she grips,
 * the thumb under it and the knob of her wrist bone.
 */
function hand(thumb: number): THREE.BufferGeometry[] {
  const fingers = [-11, -4, 3, 10].flatMap((fx, k) => {
    const reach = k === 0 || k === 3 ? 0.85 : 1
    return bar([[fx, 2, 32], [fx * 1.05, -3, 32 + 15 * reach], [fx * 1.05, -17 * reach, 36 + 18 * reach]], 4.2)
  })
  return [
    skin(carved(new THREE.BoxGeometry(30, 10, 30, 1, 1, 1)), pose([0, 0, 18])),
    ...[-11, -4, 3, 10].map((fx) => skinBall([fx, 3, 32], [5.5, 5, 5.5], 0)),
    ...fingers,
    ...bar([[thumb * 12, -2, 8], [thumb * 19, -8, 26], [thumb * 15, -16, 34]], 5),
    skinBall([-thumb * 13, 4, 0], [5.5, 5.5, 5.5], 0),
  ]
}

function gown(): THREE.BufferGeometry {
  const [x, y, z] = MEDUSA_BUST.gown.at
  const [sx, sy, sz] = MEDUSA_BUST.gown.radii
  return paintedAt(carved(new THREE.IcosahedronGeometry(1, 2)), GOWN, pose([x, y, z], [0, 0, 0], [sx, sy, sz]))
}

const HEAD = MEDUSA_BUST.head
/** Her head's icosphere detail: facets big enough to read as carved planes from the ride, small enough to keep her likeness. */
const HEAD_FACETS = 8
const NOSTRIL = '#2a140c'

/** Her bony landmarks: bumps (+) and hollows (-) of her head's radius, round unit directions from its centre (+z her face). */
const HEAD_RELIEF = [
  ...[-1, 1].flatMap((side) => [
    { at: [side * 0.74, -0.52, 0.42], amount: 0.17, width: 0.26 }, // jaw angles
    { at: [side * 0.64, 0.04, 0.76], amount: 0.15, width: 0.17 }, // cheekbones
    { at: [side * 0.58, -0.3, 0.74], amount: -0.09, width: 0.18 }, // the hollows under them
    { at: [side * 0.86, 0.36, 0.34], amount: -0.07, width: 0.22 }, // temples
    { at: [side * 0.32, 0.36, 0.9], amount: 0.1, width: 0.2 }, // brow ridge
    { at: [side * 0.38, 0.12, 0.92], amount: -0.1, width: 0.15 }, // eye sockets
  ]),
  { at: [0, -0.86, 0.5], amount: 0.17, width: 0.22 }, // chin
].map(({ at, amount, width }) => ({ at: new THREE.Vector3(at[0], at[1], at[2]).normalize(), amount, width2: width * width }))

const _n = new THREE.Vector3()
/** Her head's radius along unit direction `n`, as a factor of the plain ellipsoid's. */
function headRelief(n: THREE.Vector3): number {
  let f = 1
  for (const r of HEAD_RELIEF) f += r.amount * Math.exp(-n.distanceToSquared(r.at) / r.width2)
  return f
}

/** The point on her face in front of (x, y), `lift` out of the skin. */
function onFace(x: number, y: number, lift = 0): [number, number, number] {
  const [cx, cy, cz] = HEAD.at
  const [rx, ry, rz] = HEAD.radii
  _n.set((x - cx) / rx, (y - cy) / ry, 0)
  _n.z = Math.sqrt(Math.max(0, 1 - _n.lengthSq()))
  return [x, y, cz + rz * _n.z * headRelief(_n) + lift]
}

/** A minimum of `a` and `b` rounded over `k`: a crisp but smooth crease where they meet. */
function softMin(a: number, b: number, k: number): number {
  const h = Math.max(0, k - Math.abs(a - b)) / k
  return Math.min(a, b) - h * h * k * 0.25
}

/**
 * Her mandible cut into the sculpted head, in ellipsoid units (`q`, centred, radius 1): below the cheeks the face
 * narrows in straight lines from the jaw angles to the chin (her V seen from the front), and her underside is a plane
 * rising from the chin back to the jaw angle (the jawline seen from the side).
 */
function jaw(q: THREE.Vector3): void {
  const halfWidth = 0.84 + (q.y + 0.4) * (q.y > -0.4 ? 2 : 0.93)
  q.x = Math.sign(q.x) * softMin(Math.abs(q.x), halfWidth, 0.03)
  const underside = -0.55 - Math.max(0, q.z + 0.05) * 0.7
  q.y = -softMin(-q.y, -underside, 0.03)
}

/** A flush of warmth over her cheekbones and shadow in her eye sockets: a tint for `skin`. */
function faceTint(p: THREE.Vector3, c: THREE.Color): void {
  if (p.z < 20) return
  const cheeks = Math.exp(-((Math.abs(p.x) - 40) ** 2 + (p.y - 22) ** 2) / 420)
  c.setRGB(c.r * (1 + 0.16 * cheeks), c.g * (1 - 0.04 * cheeks), c.b * (1 - 0.1 * cheeks))
  c.multiplyScalar(1 - 0.18 * Math.exp(-((Math.abs(p.x) - 27) ** 2 + (p.y - 52) ** 2) / 260))
}

/** The head ellipsoid sculpted by `HEAD_RELIEF` and its jaw, carved in facets. */
function sculptedHead(): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(1, HEAD_FACETS)
  ico.deleteAttribute('normal')
  ico.deleteAttribute('uv')
  const g = mergeVertices(ico)
  ico.dispose()
  const pos = g.attributes.position
  const [cx, cy, cz] = HEAD.at
  const [rx, ry, rz] = HEAD.radii
  for (let i = 0; i < pos.count; i++) {
    _n.fromBufferAttribute(pos, i).normalize()
    jaw(_n.multiplyScalar(headRelief(_n)))
    pos.setXYZ(i, cx + _n.x * rx, cy + _n.y * ry, cz + _n.z * rz)
  }
  return skin(carved(g), new THREE.Matrix4(), faceTint)
}

/**
 * Down her nose from between the brows: [y, depth out of the face, half-width of its front plane, half-width at the
 * face, how full its sides are]. A sharp, straight bridge rising out of the brow and sloping out to a defined tip,
 * the wings flaring, then the underside back to her upper lip.
 */
const NOSE_STATIONS = [
  [68, 2, 1.5, 7, 0.3],
  [60, 7, 2, 7.5, 0.3],
  [50, 12, 2.5, 8.5, 0.3],
  [40, 17, 3, 9.5, 0.3],
  [30, 22, 3.5, 10.5, 0.3],
  [22, 26.5, 5, 12, 0.35],
  [16, 30, 7.5, 15, 0.45],
  [11, 30, 9, 19, 0.55],
  [6, 25, 8.5, 21, 0.55],
  [2.5, 14, 6, 19, 0.5],
  [0, 3, 3, 11, 0.5],
  [-1, 0, 0.5, 2, 0.5],
] as const
const NOSE_RING = 10

/** The nose lofted through `NOSE_STATIONS`: a flat front, side planes and an underside, set into the face. */
function nose(): THREE.BufferGeometry {
  const positions: number[] = []
  for (const [y, d, wf, wb, full] of NOSE_STATIONS) {
    const face = onFace(0, y)[2]
    const side = wf + (wb - wf) * 0.35
    const ring = [[-wb, -8], [-wb, d * full], [-side, d * 0.75], [-wf, d * 0.95], [-wf * 0.35, d], [wf * 0.35, d], [wf, d * 0.95], [side, d * 0.75], [wb, d * full], [wb, -8]]
    for (const [x, out] of ring) positions.push(x, y, face + out)
  }
  const index: number[] = []
  for (let k = 0; k + 1 < NOSE_STATIONS.length; k++) {
    for (let i = 0; i + 1 < NOSE_RING; i++) {
      const a = k * NOSE_RING + i
      const below = a + NOSE_RING
      index.push(a, below, a + 1, a + 1, below, below + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return skin(g, new THREE.Matrix4())
}

const EYE = { radii: [14, 9.5, 8] as V3, lids: 1.12, upperLid: -0.55, lowerLid: 0.4 }

/**
 * An almond eye, glancing sideways: an eyeball between two lid shells (hemispheres turned about its across axis),
 * whose edges meet in sharp corners at each side; a dark line along the upper lid, the outer corner tilted up.
 */
function almondEye(side: number): THREE.BufferGeometry[] {
  const [ex, ey, ez] = EYE.radii
  const lidRadii: [number, number, number] = [ex * EYE.lids, ey * EYE.lids, ez * EYE.lids]
  const placed = pose([side * 27, 48, onFace(side * 27, 48)[2] - 3.5], [0, side * 0.3, side * 0.1])
  const at = (m: THREE.Matrix4) => m.premultiply(placed)
  const lid = (thetaStart: number, turn: number) =>
    skin(new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, thetaStart, Math.PI / 2), at(pose([0, 0, 0], [turn, 0, 0], lidRadii)))
  return [
    paintedAt(new THREE.SphereGeometry(1, 16, 12), '#f3ebe0', at(pose([0, 0, 0], [0, 0, 0], [ex, ey, ez]))),
    paintedAt(new THREE.SphereGeometry(1, 14, 10), IRIS, at(pose([ex * 0.3, 0, ez * 0.9], [0, 0.3, 0], [6.4, 6.4, 2.6]))),
    paintedAt(new THREE.SphereGeometry(1, 8, 6), '#ffffff', at(pose([ex * 0.3 + 2, 2, ez * 0.9 + 2.4], [0, 0, 0], [1.6, 1.6, 0.8]))),
    lid(0, EYE.upperLid),
    lid(Math.PI / 2, EYE.lowerLid),
    paintedAt(new THREE.TorusGeometry(1, 0.05, 4, 24, Math.PI * 0.84), BROW,
      at(pose([0, 0, 0], [Math.PI / 2 + EYE.upperLid, 0, Math.PI * 0.08], lidRadii))),
  ]
}

/** A brow from her nose's bridge outwards, tapering to its tail. */
function brow(side: number, raise: number, tilt: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(28, 4.5, 5, 6, 1, 1)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const t = (side * pos.getX(i) + 14) / 28
    pos.setY(i, pos.getY(i) * (1 - 0.6 * t) + Math.sin(t * Math.PI) * 2.5)
  }
  g.computeVertexNormals()
  return painted(g, BROW, [side * 28, 64 + raise, onFace(side * 28, 64 + raise)[2] + 0.5], [0, side * 0.25, side * tilt])
}

/** Root at the star's hub, +z towards the rider: carved bust, collarbones, neck and tendons, head and face (her arms are `MEDUSA_ARM_GEO`). */
export const MEDUSA_BODY_GEO = mergePainted([
  // Carved shoulders with deltoid caps and collarbones, and a jewel-purple gown with a gold neckline.
  skinBall(MEDUSA_BUST.shoulders.at, MEDUSA_BUST.shoulders.radii, 2),
  ...[-1, 1].flatMap((side) => [
    skinBall([side * 116, -84, -4], [38, 34, 40], 1, [0, 0, side * 0.5]),
    ...bar([8, 34, 62, 92, 112].map((x, k) => onShoulders(side * x, -64 - k * 2 + (k === 0 ? -6 : 0), 1)), 6),
  ]),
  gown(),
  paintedAt(new THREE.TorusGeometry(1, 0.06, 6, 32), GOLD_TRIM, pose([0, -112, 18], [Math.PI / 2 - 0.25, 0, 0], [118, 52, 60])),
  // A little gold star on a chain: the Starr's queen.
  paintedAt(new THREE.TorusGeometry(36, 2.4, 5, 24, Math.PI), GOLD_TRIM, pose([0, -60, 34], [0.35, 0, Math.PI])),
  paintedAt(new THREE.OctahedronGeometry(1, 0), GOLD_TRIM, pose([0, -100, 52], [0, 0, Math.PI / 4], [11, 11, 5])),
  // A carved neck, its tendons standing from behind her jaw to the notch between her collarbones.
  limb([0, -80, -8], [0, -10, -4], 31, 27, 8),
  ...[-1, 1].map((side) => limb([side * 34, -8, 2], [side * 10, -72, 46], 8, 7, 5)),
  sculptedHead(),
  ...[-1, 1].flatMap((side) => [
    skinBall([side * 64, 36, -2], [9, 16, 11], 2),
    paintedAt(new THREE.TorusGeometry(11, 2.2, 6, 16), GOLD_TRIM, pose([side * 67, 12, 2], [0, Math.PI / 2, 0])),
  ]),
  nose(),
  ...[-1, 1].map((side) =>
    paintedAt(new THREE.SphereGeometry(1, 10, 6), NOSTRIL, pose(onFace(side * 7.5, 3.4, 16), [0.9, 0, side * 0.3], [4.8, 2.2, 3.6])),
  ),
  // Almond eyes glancing sideways, one brow up.
  ...[-1, 1].flatMap((side) => [...almondEye(side), brow(side, side > 0 ? 4 : 0, side > 0 ? -0.18 : -0.06)]),
  // A warm, knowing closed smile: a full crescent, a touch higher on her glancing side.
  paintedAt(new THREE.CircleGeometry(1, 20, Math.PI, Math.PI), LIP, pose([2, -5, 55.5], [-0.25, 0, 0.08], [21, 9, 1])),
  paintedAt(new THREE.TorusGeometry(1, 0.14, 6, 20, Math.PI), '#5e1f2d', pose([2, -5, 56], [-0.25, 0, Math.PI + 0.08], [21, 9, 9])),
])

/**
 * One bone of her arms (#952), drawn instanced over her upper arms and forearms (`medusaMotion.ts` `MEDUSA_ARM`): a
 * carved seven-sided limb from y 0 to 1, radius 1 at its root swelling a little and tapering to 0.75, rounded at both
 * ends so the bones meet in a knuckled elbow. Scaled (radius, length, radius) along the bone.
 */
export const MEDUSA_ARM_GEO = (() => {
  const profile = [[0, -0.22], [0.7, -0.17], [1, 0], [1.06, 0.3], [0.85, 0.8], [0.75, 1], [0.55, 1.12], [0, 1.17]]
  return mergePainted([skin(carved(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 7)), new THREE.Matrix4())])
})()

/**
 * Her hands in their own frame (`hand`), for her sides −x and +x: palm to the wall behind her, fingers up, each thumb
 * points away from her.
 */
export const MEDUSA_HAND_GEOS = [-1, 1].map((side) => mergePainted(hand(-side))) as [THREE.BufferGeometry, THREE.BufferGeometry]

export const MEDUSA_SKIN_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 }),
  { color: '#ffe2c4', intensity: 0.45, power: 2.6 },
)

/** Her curls: faceted clusters round the back, top and sides of her head, falling to her shoulders; laid from a fixed seed. */
export const MEDUSA_HAIR_GEO = (() => {
  const rand = createRng(521)
  const parts: THREE.BufferGeometry[] = [paintedAt(new THREE.IcosahedronGeometry(1, 2), CURLS[0], pose([0, 58, -14], [0, 0, 0], [76, 80, 70]))]
  const curl = (x: number, y: number, z: number, r: number) =>
    parts.push(paintedAt(new THREE.IcosahedronGeometry(1, 0), rand.pick(CURLS),
      pose([x, y, z], [rand() * 6, rand() * 6, rand() * 6], [r, r * rand.range(0.8, 1.2), r])))
  const n = 230
  for (let i = 0; i < n; i++) {
    // Fibonacci sphere directions, skipping the face and under the jaw.
    const y = 1 - (2 * (i + 0.5)) / n
    const ring = Math.sqrt(1 - y * y)
    const a = i * 2.39996
    const x = Math.cos(a) * ring
    const z = Math.sin(a) * ring
    if (y < -0.35 || (z > 0.2 && y < 0.5)) continue
    curl(x * 90, 54 + y * 94, -12 + z * 82, rand.range(14, 23))
  }
  // Falling to her shoulders behind the ears.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 16; k++) curl(side * rand.range(76, 102), 34 - k * 8, rand.range(-34, 0) - k, rand.range(16, 24))
  }
  return mergePainted(parts)
})()

export const MEDUSA_HAIR_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1, flatShading: true }),
  { color: '#ffd9b0', intensity: 0.5, power: 2.2 },
)

/** A jewel each side of the bridge of her nose, in one draw; their glint is animated (Medusa.tsx). */
export const MEDUSA_JEWEL_GEO = (() => {
  const jewels = [-1, 1].map((side) => new THREE.OctahedronGeometry(4.2, 0).translate(...onFace(side * 11.5, 51, 3.5)))
  const g = mergeGeometries(jewels)
  for (const j of jewels) j.dispose()
  return g
})()
export const MEDUSA_JEWEL_MAT = new THREE.MeshStandardMaterial({
  color: '#7ff6ff', emissive: '#3fe8ff', emissiveIntensity: 1.6, roughness: 0.15, metalness: 0.3, flatShading: true,
})

/**
 * One vertebra of a snake's body, stretched along y between two points of it (instance colour per snake): a faceted
 * seven-sided segment, narrow at its joints, swelling to a sharp ridge with a knuckle on every other side, so a body
 * reads as a spine.
 */
export const MEDUSA_SNAKE_SEGMENT_GEO = (() => {
  const SIDES = 7
  const profile = [[0, -1], [0.6, -1], [0.88, -0.6], [1.04, -0.12], [1.12, 0], [0.86, 0.16], [0.8, 0.6], [0.6, 1], [0, 1]]
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), SIDES)
  const pos = g.attributes.position
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) !== 0) continue
    const side = Math.round((Math.atan2(pos.getX(i), pos.getZ(i)) / (Math.PI * 2)) * SIDES)
    if (side % 2 === 0) pos.setXYZ(i, pos.getX(i) * 1.14, 0, pos.getZ(i) * 1.14)
  }
  return carved(g)
})()
export const MEDUSA_SNAKE_MAT = withRim(
  new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05 }),
  { color: '#e8ffd0', intensity: 0.6, power: 2.2 },
)
export const MEDUSA_SNAKE_COLORS = ['#2fb36a', '#25a593', '#7cc63a', '#3ec28a'] as const
export const MEDUSA_CROWN_SNAKE_COLOR = '#d8b03a'
const BONE = '#efe2c2'

/**
 * A snake's skull, +z its snout: a faceted wedge in its own colour, wide at the jaw hinges and narrowing to the snout;
 * bone plates jutting over deep sockets with big yellow slit eyes, a ridge of bone down its crown, a bony lower jaw just
 * open, two fangs and a forked tongue.
 */
function snakeSkull(skinColor: string): THREE.BufferGeometry[] {
  const cranium = new THREE.IcosahedronGeometry(1, 1)
  const pos = cranium.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const front = (pos.getZ(i) + 1) / 2
    pos.setXYZ(i, pos.getX(i) * 15 * (1.05 - 0.45 * front), Math.min(pos.getY(i), 0.7) * 10, pos.getZ(i) * 21)
  }
  return [
    paintedAt(carved(cranium), skinColor, pose([0, 1, 8])),
    paintedAt(carved(new THREE.CylinderGeometry(0.55, 1, 1, 4, 1)), BONE, pose([0, -6, 12], [Math.PI / 2 - 0.12, Math.PI / 4, 0], [11, 24, 4])),
    ...[-1, 1].flatMap((side) => [
      paintedAt(new THREE.SphereGeometry(1, 8, 6), '#120c0a', pose([side * 8.5, 6, 17], [0, 0, 0], [6, 5.5, 4.5])),
      paintedAt(new THREE.SphereGeometry(1, 10, 8), '#ffe23d', pose([side * 9, 6.2, 19], [0, 0, 0], [4.2, 4.2, 3.4])),
      painted(new THREE.BoxGeometry(1.3, 5.6, 1.2), '#141414', [side * 9.6, 6.2, 22.2]),
      painted(carved(new THREE.BoxGeometry(9, 3, 11)), BONE, [side * 8.5, 11, 15], [0.25, side * 0.3, side * -0.35]),
      paintedAt(carved(new THREE.OctahedronGeometry(1, 0)), BONE, pose([side * 12, 0, 6], [0, side * 0.4, 0], [4, 6, 8])),
      painted(new THREE.ConeGeometry(1.7, 9, 5), BONE, [side * 4.2, -5, 25], [Math.PI, 0, 0]),
      painted(new THREE.BoxGeometry(1.6, 1, 9), '#ff5c8a', [side * 2, -3, 32], [0, side * 0.35, 0]),
    ]),
    ...[0, 7, 14].map((z, k) => painted(new THREE.ConeGeometry(2.6 - k * 0.5, 7 - k, 4), BONE, [0, 10, z], [-0.5, 0, 0])),
  ]
}

/** A snake's head about its neck, +z where it looks. */
export const MEDUSA_SNAKE_HEAD_GEO = mergePainted(snakeSkull(MEDUSA_SNAKE_COLORS[0]))

/** The crown snake's head: gold, with a tiny gold crown. */
export const MEDUSA_CROWN_HEAD_GEO = mergePainted([
  ...snakeSkull(MEDUSA_CROWN_SNAKE_COLOR),
  painted(new THREE.CylinderGeometry(9, 8, 5, 10, 1, true), GOLD_TRIM, [0, 14, 4]),
  ...Array.from({ length: 5 }, (_, k) => {
    const a = (k / 5) * Math.PI * 2
    return painted(new THREE.ConeGeometry(2.6, 8, 4), k === 0 ? '#ff4f9a' : GOLD_TRIM, [Math.sin(a) * 8.5, 20, 4 + Math.cos(a) * 8.5])
  }),
])

export const MEDUSA_SNAKE_HEAD_MAT = withRim(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.05 }),
  { color: '#e8ffd0', intensity: 0.7, power: 2.2 },
)

/** A star outline over the Starr's points (unit outer radius, in its xy plane), which glows and turns in her tell. */
export const MEDUSA_STAR_GLOW_GEO = (() => {
  const star = (outer: number, inner: number) => {
    const points: THREE.Vector2[] = []
    for (let k = 0; k < 16; k++) {
      const a = Math.PI / 2 + (k * Math.PI) / 8
      const r = k % 2 === 0 ? outer : inner
      points.push(new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)))
    }
    return points
  }
  const shape = new THREE.Shape(star(1.06, 0.3))
  shape.holes.push(new THREE.Path(star(0.86, 0.22).reverse()))
  return new THREE.ShapeGeometry(shape).deleteAttribute('uv')
})()

export const MEDUSA_STAR_GLOW_MAT = new THREE.MeshBasicMaterial({
  color: '#ffd23f', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
})

/** The hub opening in her tell: a violet glow she rises out of. */
export const MEDUSA_HUB_GEO = new THREE.CircleGeometry(1, 32).deleteAttribute('uv')
export const MEDUSA_HUB_MAT = new THREE.MeshBasicMaterial({
  color: '#c46bff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
})
