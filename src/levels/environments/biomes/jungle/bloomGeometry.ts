import * as THREE from 'three'
import { mergePainted, paintedPolygon, strand, vec } from '@/levels/environments/shared/paintedParts'
import { createRng } from '@/utils/rng'
import { LEAF, type Arch, type Flower } from './bloom'

// The Bloom's creepers, their leaves and its flowers (#1418) in one vertex-coloured geometry for `createBloomMaterial`: every
// vertex carries the point its piece grows from (`aPivot`) and when in the growth it starts (`aGrow`).

const BARK = { foot: new THREE.Color('#3b3020'), crown: new THREE.Color('#4a5a22') }
const LEAVES = ['#3c8a2a', '#2f7a26', '#4f9a30']
const PETALS = ['#d8336a', '#e8662a', '#c02a8a', '#f08a2a']
const PETAL_HEART = new THREE.Color('#ffd9a0')
const STAMEN = '#f2c230'
const PETAL_COUNT = 6
/** A petal's tip from the flower's middle, in its scale (`bloom.ts` keeps it off the rails). */
const FLOWER_REACH = 0.6

/** `g` with the growth shader's attributes: the point it grows from and when. */
function grown(g: THREE.BufferGeometry, pivot: THREE.Vector3, grow: number): THREE.BufferGeometry {
  const at = Array.from({ length: g.attributes.position.count }, () => pivot.toArray()).flat()
  g.setAttribute('aPivot', new THREE.Float32BufferAttribute(at, 3))
  return g.setAttribute('aGrow', new THREE.Float32BufferAttribute(at.slice(0, at.length / 3).fill(grow), 1))
}

const polygon = (corners: THREE.Vector3[], color: string) => paintedPolygon(corners.flatMap((p) => p.toArray()), color)

/** Each creeper's rib as tapered six-sided segments, each grown from its foot-ward end, and a leaf off each. */
function archParts({ points, radius, grow }: Arch, rng: () => number): THREE.BufferGeometry[] {
  return points.slice(1).flatMap((_, i) => {
    const [foot, crown] = grow[i] <= grow[i + 1] ? [i, i + 1] : [i + 1, i]
    const from = vec(points[foot])
    const to = vec(points[crown])
    const bark = BARK.foot.clone().lerp(BARK.crown, Math.min(1, grow[foot] / 0.85))
    // A leaf off the segment's middle, out along the rails (`out` is level) and drooping
    const axis = to.clone().sub(from).normalize()
    const out = new THREE.Vector3(0, 1, 0).cross(axis).normalize().multiplyScalar(rng() < 0.5 ? 1 : -1)
    out.y -= LEAF.droop
    out.normalize()
    const stem = from.clone().lerp(to, 0.5)
    const tip = stem.clone().addScaledVector(out, LEAF.length)
    const mid = stem.clone().addScaledVector(out, LEAF.length * 0.45)
    const edge = (width: number) => mid.clone().addScaledVector(axis, width)
    return [
      grown(strand(from, to, radius[foot], bark.getHex(), 6, radius[crown] / radius[foot]), from, grow[foot]),
      grown(polygon([stem, edge(LEAF.width), tip, stem, tip, edge(-LEAF.width)], LEAVES[Math.floor(rng() * LEAVES.length)]), stem, grow[foot] + 0.03),
    ]
  })
}

/** A flower the size of the car: six petals cupped up round a heart of stamens, two leaves under it, opening from its base. */
function flowerParts(f: Flower): THREE.BufferGeometry[] {
  const base = vec(f)
  const petal = PETALS[Math.floor(Math.abs(f.x * 0.37 + f.z * 0.11)) % PETALS.length]
  /** The point `r` out and `y` up from the base, in the flower's scale. */
  const at = (angle: number, r: number, y: number) =>
    new THREE.Vector3(Math.cos(f.yaw + angle) * r, y, Math.sin(f.yaw + angle) * r).multiplyScalar(f.scale).add(base)
  return Array.from({ length: PETAL_COUNT }, (_, k) => {
    const a = (k / PETAL_COUNT) * Math.PI * 2
    const heart = at(0, 0, 0.22)
    const tip = at(a, FLOWER_REACH, 0.44)
    const petals = polygon([heart, at(a - 0.38, 0.3, 0.27), tip, heart, tip, at(a + 0.38, 0.3, 0.27)], petal)
    for (const corner of [0, 9]) PETAL_HEART.toArray(petals.attributes.color.array, corner)
    const leaf = a + Math.PI / PETAL_COUNT
    return [
      petals,
      polygon([at(0, 0, 0.3), at(a, 0.12, 0.25), at(a + Math.PI / 3, 0.12, 0.25)], STAMEN),
      ...(k % 3 ? [] : [polygon([base, at(leaf - 0.3, 0.45, 0.04), at(leaf + 0.3, 0.45, 0.04)], LEAVES[1])]),
    ]
  }).flat().map((g) => grown(g, base, f.grow))
}

export function bloomGeometry(arches: readonly Arch[], flowers: readonly Flower[]): THREE.BufferGeometry {
  const rng = createRng(14184)
  return mergePainted([...arches.flatMap((arch) => archParts(arch, rng)), ...flowers.flatMap(flowerParts)])
}
