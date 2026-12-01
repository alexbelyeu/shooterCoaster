import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import { ATMOSPHERES } from '@/levels/environments/atmosphere'
import type { PlacementBounds } from '@/entities/spawning/spawnPlacement'
import type { Vec3 } from '@/utils/vec3'
import { HALL, HALL_BOUNDS, HALL_COLORS } from './config'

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

const _rock = new THREE.Color()
const _lit = new THREE.Color()
const _tmp = new THREE.Color()
const _n = new THREE.Vector3()
const _e1 = new THREE.Vector3()
const _e2 = new THREE.Vector3()

/** The shell's geometry, flat shaded (non-indexed), its colours lit by the key and `lights`. */
export function buildCaveShell(lights: readonly BakedLight[], segments = 96): THREE.BufferGeometry {
  const sphere = new THREE.SphereGeometry(1, segments, segments / 2).toNonIndexed()
  const pos = sphere.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const dx = pos.getX(i)
    const dy = pos.getY(i)
    const dz = pos.getZ(i)
    const r = shellRadius(dx, dy, dz)
    pos.setXYZ(i, SHELL.x + dx * r, SHELL.y + dy * r, SHELL.z + dz * r)
  }
  const colors = new Float32Array(pos.count * 3)
  const base = new THREE.Color(HALL_COLORS.rock)
  const dark = new THREE.Color(HALL_COLORS.rockDark)
  for (let i = 0; i < pos.count; i += 3) {
    // The face's normal, turned to face into the cave
    _e1.set(pos.getX(i + 1) - pos.getX(i), pos.getY(i + 1) - pos.getY(i), pos.getZ(i + 1) - pos.getZ(i))
    _e2.set(pos.getX(i + 2) - pos.getX(i), pos.getY(i + 2) - pos.getY(i), pos.getZ(i + 2) - pos.getZ(i))
    _n.crossVectors(_e1, _e2).normalize()
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
    if (_n.x * (SHELL.x - cx) + _n.y * (SHELL.y - cy) + _n.z * (SHELL.z - cz) < 0) _n.negate()
    // Strata: darker bands with height, a lighter streak here and there
    const strata = 0.5 + 0.5 * Math.sin(cy * 0.02 + Math.sin(cx * 0.004) * 2 + Math.cos(cz * 0.003))
    _rock.copy(dark).lerp(base, 0.35 + 0.65 * strata)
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
    _rock.multiply(_lit)
    for (let k = 0; k < 3; k++) _rock.toArray(colors, (i + k) * 3)
  }
  sphere.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  sphere.deleteAttribute('uv')
  sphere.deleteAttribute('normal')
  sphere.computeBoundingSphere()
  return sphere
}
