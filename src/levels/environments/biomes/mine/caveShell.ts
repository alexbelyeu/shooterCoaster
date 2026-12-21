import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import { ATMOSPHERES } from '@/levels/environments/atmosphere'
import type { PlacementBounds } from '@/entities/spawning/spawnPlacement'
import type { Vec3 } from '@/utils/vec3'
import type { Stalactite } from './mineLayout'
import { GEODE, GEODE_CENTRE, HALL, HALL_BOUNDS, HALL_COLORS, geodeRim } from './config'

// The Haunted Mine's rock shell (#1184): a lumpy superellipsoid seen from inside, its light baked once into its vertex
// colours, so the whole cave is one unlit draw call with no runtime light.

/** The shell's centre and half extents: its walls just outside the hall, its roof over it, its skirt under the floor. */
export const SHELL = {
  x: 180,
  y: -120,
  z: -60,
  a: HALL.halfWidth - 180,
  b: HALL.height + 120,
  c: HALL.halfDepth - 60,
  /** The squareness: 2 is an ellipsoid, higher stands the walls up and flattens the roof. */
  n: 4,
} as const

/** How far the rock is pushed in or out of the smooth shell, as a share of its radius: broad swells, then crags (#2129). */
const LUMP = 0.07
const CRAG = 0.03

/** `count` random directions and phases, their frequency rising from `f0` by `df` and their weight falling. */
function waves(seed: number, count: number, f0: number, df: number) {
  const rng = createRng(seed)
  const out = Array.from({ length: count }, (_, k) => {
    const theta = rng() * Math.PI * 2
    const z = rng() * 2 - 1
    const r = Math.sqrt(1 - z * z)
    return { dx: r * Math.cos(theta), dy: z, dz: r * Math.sin(theta), freq: f0 + k * df, amp: 1 / (1 + k * 0.45), phase: rng() * Math.PI * 2 }
  })
  const sum = out.reduce((s, w) => s + w.amp, 0)
  for (const w of out) w.amp /= sum
  return out
}
const LUMPS = waves(1184, 14, 3, 1.6)
const CRAGS = waves(2129, 10, 30, 7)

/** The sum of `ws` along a unit direction, in [-1, 1]. */
function noise(ws: ReturnType<typeof waves>, dx: number, dy: number, dz: number): number {
  let n = 0
  for (const w of ws) n += w.amp * Math.sin(w.freq * (dx * w.dx + dy * w.dy + dz * w.dz) + w.phase)
  return n
}

/** How far the rock stands out of the smooth shell along a unit direction, as a share of its radius (> 0 a recess). */
function relief(dx: number, dy: number, dz: number): number {
  return LUMP * noise(LUMPS, dx, dy, dz) + CRAG * noise(CRAGS, dx, dy, dz)
}

/** Distance from the shell's centre to its rock along unit direction (dx, dy, dz). */
export function shellRadius(dx: number, dy: number, dz: number): number {
  const { a, b, c, n } = SHELL
  const smooth = (Math.abs(dx / a) ** n + Math.abs(dy / b) ** n + Math.abs(dz / c) ** n) ** (-1 / n)
  return smooth * (1 + relief(dx, dy, dz))
}

/** How far inside the rock (along the shell's radius) enemies keep: the hall's box alone leaves its corners in the rock. */
const SHELL_INSET = 60

/** Whether (x, y, z) is `SHELL_INSET` or more inside the rock. */
function insideShell(x: number, y: number, z: number): boolean {
  const dx = x - SHELL.x
  const dy = y - SHELL.y
  const dz = z - SHELL.z
  const len = Math.hypot(dx, dy, dz)
  return len === 0 || shellRadius(dx / len, dy / len, dz / len) - len >= SHELL_INSET
}

/** `p` moved in place toward the shell's vertical axis until it is inside; first under the roof there if it is above it. */
function pullIntoShell(p: Vec3): void {
  if (insideShell(p.x, p.y, p.z)) return
  if (!insideShell(SHELL.x, p.y, SHELL.z)) p.y = roofHeight(SHELL.x, SHELL.z) - SHELL_INSET * 1.5
  const ox = p.x - SHELL.x
  const oz = p.z - SHELL.z
  let lo = 0
  let hi = 1
  for (let i = 0; i < 24; i++) {
    const t = (lo + hi) / 2
    if (insideShell(SHELL.x + ox * t, p.y, SHELL.z + oz * t)) lo = t
    else hi = t
  }
  p.x = SHELL.x + ox * lo
  p.z = SHELL.z + oz * lo
}

/** The mine's placement bounds: the hall's box, then the rock shell that actually draws. */
export const CAVE_BOUNDS: PlacementBounds = { ...HALL_BOUNDS, shell: { inside: insideShell, pullIn: pullIntoShell } }

/** The rock's height over (x, z): the roof's underside (the shell along the vertical through that point). */
export function roofHeight(x: number, z: number): number {
  const hx = x - SHELL.x
  const hz = z - SHELL.z
  const flat = Math.hypot(hx, hz)
  let lo = 0
  let hi = 4 * SHELL.b
  for (let i = 0; i < 40; i++) {
    const h = (lo + hi) / 2
    const len = Math.hypot(flat, h)
    if (len < shellRadius(hx / len, h / len, hz / len)) lo = h
    else hi = h
  }
  return SHELL.y + lo
}

/** A light baked into the rock: its place, colour and reach (the rock past `reach` gets none of it). */
export interface BakedLight {
  x: number
  y: number
  z: number
  color: THREE.Color
  reach: number
  strength: number
}

/**
 * The cold key's direction (towards the light; the atmosphere's sun, so the lit props agree), the ambient the darkest rock
 * keeps, and the crystals' and lanterns' light thrown up off the cavern floor onto every face that looks down (the roof,
 * the overhangs): linear multipliers on the rock's colour (the rock is ~0.05 linear, so the darkest face still reads, #2030).
 */
const KEY = new THREE.Vector3(...ATMOSPHERES.mine.sunDirection).normalize()
const KEY_COLOR = new THREE.Color(0.45, 0.75, 1.1)
const AMBIENT = new THREE.Color(1.2, 1.0, 1.55)
const BOUNCE = new THREE.Color(1.1, 1.0, 1.8)

const ROCK = new THREE.Color(HALL_COLORS.rock)
const ROCK_DARK = new THREE.Color(HALL_COLORS.rockDark)
/** Patches of iron-stained and cold grey rock through the brown, so the cave is not one tint (#2129). */
const OCHRE = new THREE.Color(0x56402e)
const SLATE = new THREE.Color(0x30343e)
/** How much darker the rock is deep in a recess, and how much each face's grain varies (#2129). */
const RECESS = 5
const GRAIN = 0.35

const _rock = new THREE.Color()
const _lit = new THREE.Color()
const _tmp = new THREE.Color()
const _n = new THREE.Vector3()
const _e1 = new THREE.Vector3()
const _e2 = new THREE.Vector3()

/** The rock's colour at face centre (cx, cy, cz) with normal `_n`, lit by the key and `lights`, into `_rock`. */
function bakeRock(cx: number, cy: number, cz: number, lights: readonly BakedLight[]): void {
  // Strata: darker bands with height, a lighter streak here and there
  const strata = 0.5 + 0.5 * Math.sin(cy * 0.02 + Math.sin(cx * 0.004) * 2 + Math.cos(cz * 0.003))
  _rock.copy(ROCK_DARK).lerp(ROCK, 0.35 + 0.65 * strata)
  const stain = Math.sin(cx * 0.0031 + Math.cos(cz * 0.0023) * 2.5) * Math.sin(cz * 0.0027 + cy * 0.004)
  _rock.lerp(stain > 0 ? OCHRE : SLATE, Math.min(0.5, Math.abs(stain)))
  _lit.copy(AMBIENT).add(_tmp.copy(KEY_COLOR).multiplyScalar(Math.max(0, _n.dot(KEY))))
  _lit.add(_tmp.copy(BOUNCE).multiplyScalar(Math.max(0, -_n.y)))
  for (const l of lights) {
    const lx = l.x - cx
    const ly = l.y - cy
    const lz = l.z - cz
    const d = Math.hypot(lx, ly, lz)
    if (d > l.reach) continue
    const facing = Math.max(0, (_n.x * lx + _n.y * ly + _n.z * lz) / d)
    const fall = 1 - d / l.reach
    _lit.add(_tmp.copy(l.color).multiplyScalar(l.strength * facing * fall * fall))
  }
  _rock.multiply(_lit)
}

/**
 * The shell's geometry, flat shaded (non-indexed) on a geodesic sphere (no rows of like faces), its colours lit by the key
 * and `lights`, darker in the recesses, each face's grain its own (#2129); `stalactites` hang from it, lit the same.
 * `detail` 20 keeps the faces of the old 96-segment sphere: level 10's scene sits at its triangle budget.
 */
export function buildCaveShell(lights: readonly BakedLight[], stalactites: readonly Stalactite[], detail = 20): THREE.BufferGeometry {
  const sphere = new THREE.IcosahedronGeometry(1, detail)
  const pos = sphere.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const dx = pos.getX(i)
    const dy = pos.getY(i)
    const dz = pos.getZ(i)
    const r = shellRadius(dx, dy, dz)
    pos.setXYZ(i, SHELL.x + dx * r, SHELL.y + dy * r, SHELL.z + dz * r)
  }
  const shell = [...pos.array]
  const colors: number[] = []
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
    faceNormal(shell, i, SHELL.x - cx, SHELL.y - cy, SHELL.z - cz)
    bakeRock(cx, cy, cz, lights)
    const len = Math.hypot(cx - SHELL.x, cy - SHELL.y, cz - SHELL.z)
    const deep = relief((cx - SHELL.x) / len, (cy - SHELL.y) / len, (cz - SHELL.z) / len)
    pushFace(colors, Math.max(0.35, 1 - RECESS * deep) * (1 + GRAIN * (hash(i) - 0.5)))
  }
  for (const st of stalactites) stalactite(st, lights, shell, colors)
  sphere.dispose()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(shell, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geometry
}

/** A stable value in [0, 1) for face `i`. */
const hash = (i: number) => {
  const h = Math.sin(i * 12.9898) * 43758.5453
  return h - Math.floor(h)
}

/** Face `i`'s (of the flat `positions`) unit normal into `_n`, turned to face along (tx, ty, tz). */
function faceNormal(p: readonly number[], i: number, tx: number, ty: number, tz: number): void {
  const o = i * 3
  _e1.set(p[o + 3] - p[o], p[o + 4] - p[o + 1], p[o + 5] - p[o + 2])
  _e2.set(p[o + 6] - p[o], p[o + 7] - p[o + 1], p[o + 8] - p[o + 2])
  _n.crossVectors(_e1, _e2).normalize()
  if (_n.x * tx + _n.y * ty + _n.z * tz < 0) _n.negate()
}

/** `_rock` times `shade`, once for each of a face's three corners. */
function pushFace(colors: number[], shade: number): void {
  for (let k = 0; k < 3; k++) colors.push(_rock.r * shade, _rock.g * shade, _rock.b * shade)
}

/** The sides of a stalactite's cone. */
const STALACTITE_SIDES = 5

/** One stalactite's faces: an open cone hanging from the roof, wound to show its outside to the shell's back-side material. */
function stalactite(st: Stalactite, lights: readonly BakedLight[], out: number[], colors: number[]): void {
  const [x, y, z] = st.at
  const tip = [x + st.lean[0], y - st.length, z + st.lean[1]]
  for (let k = 0; k < STALACTITE_SIDES; k++) {
    const a0 = st.turn + (k / STALACTITE_SIDES) * Math.PI * 2
    const a1 = st.turn + ((k + 1) / STALACTITE_SIDES) * Math.PI * 2
    const o = out.length / 3
    out.push(x + Math.cos(a0) * st.radius, y, z + Math.sin(a0) * st.radius, ...tip, x + Math.cos(a1) * st.radius, y, z + Math.sin(a1) * st.radius)
    const cx = (out[o * 3] + tip[0] + out[o * 3 + 6]) / 3
    const cy = (y * 2 + tip[1]) / 3
    const cz = (out[o * 3 + 2] + tip[2] + out[o * 3 + 8]) / 3
    faceNormal(out, o, cx - x, 0, cz - z)
    bakeRock(cx, cy, cz, lights)
    pushFace(colors, 0.8 + GRAIN * hash(o))
  }
}

/** The geode's outside: a dark husk, darker than the cave's rock, so its violet inside is what reads. */
const GEODE_HUSK = 0.45

/** The geode's inside: violet, brightest deep in the bowl, darker up to the broken rim. */
const GEODE_GLOW = { deep: new THREE.Color(0.75, 0.32, 1.25), rim: new THREE.Color(0.22, 0.1, 0.38) } as const

/**
 * The great geode (#1340): a hollow shell round the spire's foot, broken open above `geodeRim` (notched towards
 * `facing`), flat shaded like the cave. Its outside is rock lit like the shell's, its inside glows violet. Wound so the
 * shell's back-side material draws both: the outside reversed, the inside as the sphere comes.
 */
export function buildGeode(lights: readonly BakedLight[], facing: number, segments = 40): THREE.BufferGeometry {
  const sphere = new THREE.SphereGeometry(1, segments, segments / 2).toNonIndexed()
  const unit = sphere.attributes.position
  const out: number[] = []
  const colors: number[] = []
  const [gx, gy, gz] = GEODE_CENTRE
  const glow = new THREE.Color()
  // What glows inside the geode lights its inside, not the rock round it
  const outside = lights.filter((l) => Math.hypot(l.x - gx, l.z - gz) > GEODE.radius)
  // Lumps on the shell, the same at a vertex both faces share
  const lumpAt = (k: number) => 1 + 0.07 * Math.sin(unit.getX(k) * 9 + unit.getZ(k) * 5) * Math.cos(unit.getY(k) * 7 - unit.getX(k) * 4)
  for (let i = 0; i < unit.count; i += 3) {
    const dx = (unit.getX(i) + unit.getX(i + 1) + unit.getX(i + 2)) / 3
    const dy = (unit.getY(i) + unit.getY(i + 1) + unit.getY(i + 2)) / 3
    const dz = (unit.getZ(i) + unit.getZ(i + 1) + unit.getZ(i + 2)) / 3
    if (dy > geodeRim(Math.atan2(dz, dx), facing)) continue
    if (gy + dy * GEODE.height < 0) continue
    for (const inside of [false, true]) {
      const r = inside ? GEODE.radius - GEODE.thick : GEODE.radius
      const h = inside ? GEODE.height - GEODE.thick : GEODE.height
      const order = inside ? [0, 1, 2] : [0, 2, 1]
      for (const k of order) {
        const bump = lumpAt(i + k)
        out.push(gx + unit.getX(i + k) * r * bump, gy + unit.getY(i + k) * h * bump, gz + unit.getZ(i + k) * r * bump)
      }
      if (inside) {
        glow.copy(GEODE_GLOW.rim).lerp(GEODE_GLOW.deep, Math.min(1, Math.max(0, 0.6 - dy)))
      } else {
        _n.set(dx, dy, dz).normalize()
        bakeRock(gx + dx * r, gy + dy * h, gz + dz * r, outside)
        glow.copy(_rock).multiplyScalar(GEODE_HUSK)
      }
      for (let k = 0; k < 3; k++) colors.push(glow.r, glow.g, glow.b)
    }
  }
  sphere.dispose()
  const geode = new THREE.BufferGeometry()
  geode.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
  geode.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return geode
}
