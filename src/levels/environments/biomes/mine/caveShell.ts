import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import { ATMOSPHERES } from '@/levels/environments/atmosphere'
import type { PlacementBounds } from '@/entities/spawning/spawnPlacement'
import type { Vec3 } from '@/utils/vec3'
import { FLOOR_Y, GEODE, GEODE_CENTRE, HALL, HALL_BOUNDS, HALL_COLORS, geodeRim } from './config'
import type { Mound } from './mineFloor'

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

/** How far the rock is pushed in or out of the smooth shell, as a share of its radius. */
const LUMP = 0.07

/** Directions and phases of the rock's lumps: a few broad swells and finer knobs. */
const WAVES = (() => {
  const rng = createRng(1184)
  return Array.from({ length: 14 }, (_, k) => {
    const theta = rng() * Math.PI * 2
    const z = rng() * 2 - 1
    const r = Math.sqrt(1 - z * z)
    return { dx: r * Math.cos(theta), dy: z, dz: r * Math.sin(theta), freq: 3 + k * 1.6, amp: 1 / (1 + k * 0.45), phase: rng() * Math.PI * 2 }
  })
})()
const WAVE_SUM = WAVES.reduce((s, w) => s + w.amp, 0)

/** The rock's lumpiness along a unit direction, in [-1, 1]. */
function lump(dx: number, dy: number, dz: number): number {
  let n = 0
  for (const w of WAVES) n += w.amp * Math.sin(w.freq * (dx * w.dx + dy * w.dy + dz * w.dz) + w.phase)
  return n / WAVE_SUM
}

/** Distance from the shell's centre to its rock along unit direction (dx, dy, dz). */
export function shellRadius(dx: number, dy: number, dz: number): number {
  const { a, b, c, n } = SHELL
  const smooth = (Math.abs(dx / a) ** n + Math.abs(dy / b) ** n + Math.abs(dz / c) ** n) ** (-1 / n)
  return smooth * (1 + LUMP * lump(dx, dy, dz))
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
 * The cold key's direction (towards the light; the atmosphere's sun, so the lit props agree) and the ambient the darkest rock keeps, both linear multipliers on the
 * rock's colour (the rock is ~0.05 linear: an ambient near 1 keeps it readable, never black).
 */
const KEY = new THREE.Vector3(...ATMOSPHERES.mine.sunDirection).normalize()
const KEY_COLOR = new THREE.Color(0.45, 0.75, 1.1)
const AMBIENT = new THREE.Color(0.7, 0.6, 0.85)

const ROCK = new THREE.Color(HALL_COLORS.rock)
const ROCK_DARK = new THREE.Color(HALL_COLORS.rockDark)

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
  bakeLight(cx, cy, cz, lights)
  _rock.multiply(_lit)
}

/** The light falling at (cx, cy, cz) on a face with normal `_n` from the key and `lights`, into `_lit`. */
function bakeLight(cx: number, cy: number, cz: number, lights: readonly BakedLight[]): void {
  _lit.copy(AMBIENT).add(_tmp.copy(KEY_COLOR).multiplyScalar(Math.max(0, _n.dot(KEY))))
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
}

/** The shell's geometry, flat shaded (non-indexed), its colours lit by the key and `lights`. */
export function buildCaveShell(lights: readonly BakedLight[], segments = 96): THREE.BufferGeometry {
  const unit = new THREE.SphereGeometry(1, segments, segments / 2).toNonIndexed().attributes.position
  // Only the faces with a corner above the floor: the skirt under it never shows (#1840)
  const kept: number[] = []
  for (let i = 0; i < unit.count; i += 3) {
    const face: number[] = []
    for (let k = i; k < i + 3; k++) {
      const r = shellRadius(unit.getX(k), unit.getY(k), unit.getZ(k))
      face.push(SHELL.x + unit.getX(k) * r, SHELL.y + unit.getY(k) * r, SHELL.z + unit.getZ(k) * r)
    }
    if (Math.max(face[1], face[4], face[7]) > FLOOR_Y - 10) kept.push(...face)
  }
  const sphere = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(kept, 3))
  const pos = sphere.attributes.position
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i += 3) {
    // The face's normal, turned to face into the cave
    _e1.set(pos.getX(i + 1) - pos.getX(i), pos.getY(i + 1) - pos.getY(i), pos.getZ(i + 1) - pos.getZ(i))
    _e2.set(pos.getX(i + 2) - pos.getX(i), pos.getY(i + 2) - pos.getY(i), pos.getZ(i + 2) - pos.getZ(i))
    _n.crossVectors(_e1, _e2).normalize()
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
    if (_n.x * (SHELL.x - cx) + _n.y * (SHELL.y - cy) + _n.z * (SHELL.z - cz) < 0) _n.negate()
    bakeRock(cx, cy, cz, lights)
    for (let k = 0; k < 3; k++) _rock.toArray(colors, (i + k) * 3)
  }
  sphere.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  sphere.computeBoundingSphere()
  return sphere
}

/** The spoil heaps' rock against the cave's: paler, the waste tipped out of the drifts. */
const SPOIL = 1.6
/** A puddle: its water's share of the rock's colour at its rim, and how much of the light on it (past the ambient) it gives back at its middle. */
const PUDDLE = { rim: 0.35, glint: 0.06 } as const

/**
 * The floor's spoil heaps and puddles (#1840) for the shell's draw, lit the same way: a heap is a lumpy cone of pale rock
 * (wound reversed, like the geode's outside); a puddle is black water, the lanterns' and the key's light glinting in its
 * middle, its rim the wet rock round it (wound face down, so the back side is its top).
 */
export function buildFloorPieces(heaps: readonly Mound[], puddles: readonly Mound[], lights: readonly BakedLight[]): THREE.BufferGeometry {
  const out: number[] = []
  const colors: number[] = []
  const unit = new THREE.ConeGeometry(1, 1, 7, 2, true).toNonIndexed().attributes.position
  for (const h of heaps) {
    for (let i = 0; i < unit.count; i += 3) {
      for (const k of [i, i + 2, i + 1]) {
        const bump = 1 + 0.22 * Math.sin(unit.getX(k) * 5 + h.x) * Math.cos(unit.getZ(k) * 4 + unit.getY(k) * 3)
        out.push(h.x + unit.getX(k) * h.r * bump, h.y + (unit.getY(k) + 0.5) * h.h * bump, h.z + unit.getZ(k) * h.r * bump)
      }
      const dx = (unit.getX(i) + unit.getX(i + 1) + unit.getX(i + 2)) / 3
      const dz = (unit.getZ(i) + unit.getZ(i + 1) + unit.getZ(i + 2)) / 3
      _n.set(dx, 0.7, dz).normalize()
      bakeRock(h.x + dx * h.r, h.y + h.h / 2, h.z + dz * h.r, lights)
      _rock.multiplyScalar(SPOIL)
      for (let k = 0; k < 3; k++) colors.push(_rock.r, _rock.g, _rock.b)
    }
  }
  const disc = new THREE.CircleGeometry(1, 10).toNonIndexed().rotateX(Math.PI / 2).attributes.position
  _n.set(0, 1, 0)
  for (const p of puddles) {
    bakeLight(p.x, p.y, p.z, lights)
    _rock.copy(ROCK_DARK).multiply(_lit).multiplyScalar(PUDDLE.rim)
    _tmp.copy(_lit).sub(AMBIENT).multiplyScalar(PUDDLE.glint).add(_rock)
    for (let k = 0; k < disc.count; k++) {
      const x = disc.getX(k)
      const z = disc.getZ(k)
      out.push(p.x + x * p.r, p.y, p.z + z * p.r * 0.7)
      const c = x * x + z * z > 0.5 ? _rock : _tmp
      colors.push(c.r, c.g, c.b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return g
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
