import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import { LEAF, type Arch, type Flower } from './bloom'

// The Bloom's creepers, their leaves and its flowers (#1418) in one vertex-coloured geometry for `createBloomMaterial`: every
// vertex carries the point its piece grows from (`aPivot`) and when in the growth it starts (`aGrow`).

const BARK = { foot: new THREE.Color('#3b3020'), crown: new THREE.Color('#4a5a22') }
const LEAVES = ['#3c8a2a', '#2f7a26', '#4f9a30'].map((c) => new THREE.Color(c))
const PETALS = ['#d8336a', '#e8662a', '#c02a8a', '#f08a2a'].map((c) => new THREE.Color(c))
const PETAL_HEART = new THREE.Color('#ffd9a0')
const STAMEN = new THREE.Color('#f2c230')
const SIDES = 6
const PETAL_COUNT = 6
/** A petal's tip from the flower's middle, in its scale (`bloom.ts` keeps it off the rails). */
const FLOWER_REACH = 0.6

class Builder {
  position: number[] = []
  color: number[] = []
  pivot: number[] = []
  grow: number[] = []
  private _color = new THREE.Color()

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, colors: THREE.Color[], pivot: THREE.Vector3, grow: number) {
    for (const [i, p] of [a, b, c].entries()) {
      this.position.push(p.x, p.y, p.z)
      this._color.copy(colors[Math.min(i, colors.length - 1)])
      this.color.push(this._color.r, this._color.g, this._color.b)
      this.pivot.push(pivot.x, pivot.y, pivot.z)
      this.grow.push(grow)
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3))
    g.setAttribute('aPivot', new THREE.Float32BufferAttribute(this.pivot, 3))
    g.setAttribute('aGrow', new THREE.Float32BufferAttribute(this.grow, 1))
    g.computeBoundingSphere()
    return g
  }
}

const v = (p: { x: number; y: number; z: number }) => new THREE.Vector3(p.x, p.y, p.z)

/** A ring of `SIDES` points round `at`, `r` out, square to `axis` (`u`, `w` span the plane). */
function ring(at: THREE.Vector3, u: THREE.Vector3, w: THREE.Vector3, r: number): THREE.Vector3[] {
  return Array.from({ length: SIDES }, (_, k) => {
    const a = (k / SIDES) * Math.PI * 2
    return at.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r)
  })
}

/** Each creeper's rib as tapered six-sided segments, each grown from its foot-ward end, and a leaf off each. */
function addArch(b: Builder, arch: Arch, rng: () => number) {
  const n = arch.points.length
  for (let i = 1; i < n; i++) {
    const footward = arch.grow[i - 1] <= arch.grow[i] ? i - 1 : i
    const crownward = footward === i ? i - 1 : i
    const from = v(arch.points[footward])
    const to = v(arch.points[crownward])
    const axis = to.clone().sub(from).normalize()
    const u = new THREE.Vector3(0, 1, 0).cross(axis)
    if (u.lengthSq() < 1e-6) u.set(1, 0, 0)
    u.normalize()
    const w = axis.clone().cross(u).normalize()
    const a = ring(from, u, w, arch.radius[footward])
    const c = ring(to, u, w, arch.radius[crownward])
    const grow = arch.grow[footward]
    const across = (k: number) => 1 - Math.min(1, arch.grow[k] / 0.85)
    const ca = BARK.foot.clone().lerp(BARK.crown, 1 - across(footward))
    const cc = BARK.foot.clone().lerp(BARK.crown, 1 - across(crownward))
    for (let k = 0; k < SIDES; k++) {
      const k1 = (k + 1) % SIDES
      b.tri(a[k], a[k1], c[k1], [ca, ca, cc], from, grow)
      b.tri(a[k], c[k1], c[k], [ca, cc, cc], from, grow)
    }
    // A leaf off the segment's middle, out along the rails (`u` is level) and drooping
    const stem = from.clone().lerp(to, 0.5)
    const out = u.clone().multiplyScalar(rng() < 0.5 ? 1 : -1).addScaledVector(new THREE.Vector3(0, -1, 0), LEAF.droop).normalize()
    const tip = stem.clone().addScaledVector(out, LEAF.length)
    const mid = stem.clone().addScaledVector(out, LEAF.length * 0.45)
    const l = mid.clone().addScaledVector(axis, LEAF.width)
    const r = mid.clone().addScaledVector(axis, -LEAF.width)
    const leaf = LEAVES[Math.floor(rng() * LEAVES.length)]
    b.tri(stem, l, tip, [leaf], stem, grow + 0.03)
    b.tri(stem, tip, r, [leaf], stem, grow + 0.03)
  }
}

/** A flower the size of the car: six petals cupped up round a heart of stamens, two leaves under it, opening from its base. */
function addFlower(b: Builder, f: Flower) {
  const s = f.scale
  const base = v(f)
  const heart = base.clone().add(new THREE.Vector3(0, 0.22 * s, 0))
  const petal = PETALS[Math.floor(Math.abs(f.x * 0.37 + f.z * 0.11)) % PETALS.length]
  const at = (angle: number, r: number, y: number) =>
    heart.clone().add(new THREE.Vector3(Math.cos(f.yaw + angle) * r * s, y * s, Math.sin(f.yaw + angle) * r * s))
  for (let k = 0; k < PETAL_COUNT; k++) {
    const a = (k / PETAL_COUNT) * Math.PI * 2
    const tip = at(a, FLOWER_REACH, 0.22)
    const left = at(a - 0.38, 0.3, 0.05)
    const right = at(a + 0.38, 0.3, 0.05)
    b.tri(heart, left, tip, [PETAL_HEART, petal, petal], base, f.grow)
    b.tri(heart, tip, right, [PETAL_HEART, petal, petal], base, f.grow)
    const leafAngle = a + Math.PI / PETAL_COUNT
    if (k % 3 === 0) b.tri(base, at(leafAngle - 0.3, 0.45, -0.18), at(leafAngle + 0.3, 0.45, -0.18), [LEAVES[0], LEAVES[2]], base, f.grow)
  }
  for (let k = 0; k < PETAL_COUNT; k++) {
    const a = (k / PETAL_COUNT) * Math.PI * 2
    b.tri(heart.clone().add(new THREE.Vector3(0, 0.08 * s, 0)), at(a, 0.12, 0.03), at(a + Math.PI / 3, 0.12, 0.03), [STAMEN], base, f.grow)
  }
}

export function bloomGeometry(arches: readonly Arch[], flowers: readonly Flower[]): THREE.BufferGeometry {
  const rng = createRng(14184)
  const b = new Builder()
  for (const arch of arches) addArch(b, arch, rng)
  for (const f of flowers) addFlower(b, f)
  return b.geometry()
}
