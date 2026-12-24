import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import { sceneSeconds } from '@/testing/e2eState'
import { flipWinding, mergePainted, paintedAt, pose } from './shared/paintedParts'
import { useDispose } from './shared/useDispose'

type Vec3 = [number, number, number]

/** A kind of ice: its colour and opacity, and whether its far side shows through its near one. */
type Ice = [colour: string, opacity: number, bothSides?: boolean]
const ICE: Ice = ['#a0d0f0', 0.7, true]
const ICE_WALL: Ice = ['#c0e8ff', 0.6, true]
const BATTLEMENT: Ice = ['#b0d8f0', 0.75]
const GATE: Ice = ['#80c0e0', 0.65]
const SPIKE: Ice = ['#d0f0ff', 0.8]
const CAP: Ice = ['#90c8e8', 0.75]

type Piece = [geometry: THREE.BufferGeometry, ice: Ice, at: Vec3, rotation?: Vec3, scale?: Vec3]

/** The fortress's still pieces, each built where it stands. */
function fortressPieces() {
  const pieces: Piece[] = [
    [new THREE.CylinderGeometry(15, 18, 120, 8), ICE, [0, 60, 0]],
    [new THREE.ConeGeometry(18, 30, 6), CAP, [0, 125, 0]],
  ]
  const sideTowers = Array.from({ length: 4 }, (_, i) => {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4
    return { x: Math.cos(angle) * 55, z: Math.sin(angle) * 55 }
  })
  for (const { x, z } of sideTowers) pieces.push([new THREE.CylinderGeometry(8, 10, 80, 8), ICE, [x, 40, z]], [new THREE.ConeGeometry(12, 20, 6), CAP, [x, 85, z]])
  // Each wall runs to the next tower, five battlements along its top
  sideTowers.forEach(({ x, z }, i) => {
    const next = sideTowers[(i + 1) % 4]
    const dx = next.x - x
    const dz = next.z - z
    pieces.push([new THREE.BoxGeometry(1, 40, 4), ICE_WALL, [x + dx / 2, 20, z + dz / 2], [0, Math.atan2(dx, dz), 0], [Math.hypot(dx, dz), 1, 1]])
    for (let j = 1; j < 6; j++) pieces.push([new THREE.BoxGeometry(5, 8, 5), BATTLEMENT, [x + (dx * j) / 6, 44, z + (dz * j) / 6]])
  })
  pieces.push([new THREE.TorusGeometry(20, 4, 6, 12, Math.PI), GATE, [0, 15, 55]])
  const rng = createRng(2420)
  /** An ice spike `r` out from (x, z) at `angle`, leaning `lean` outward. */
  const spike = (x: number, z: number, angle: number, r: number, y: number, lean: number) =>
    pieces.push([new THREE.ConeGeometry(3, 18, 4), SPIKE, [x + Math.cos(angle) * r, y, z + Math.sin(angle) * r], [Math.cos(angle) * lean, 0, Math.sin(angle) * lean]])
  for (let i = 0; i < 5; i++) spike(0, 0, (i / 5) * Math.PI * 2, 14, 110 + rng() * 15, 0.3)
  for (const { x, z } of sideTowers) for (let i = 0; i < 3; i++) spike(x, z, rng() * Math.PI * 2, 8, 75 + rng() * 10, 0.25)
  return pieces
}

/**
 * Every still piece in one geometry (#2467), its opacity in the colour's alpha. A piece seen from both sides has its far
 * side as triangles of its own, before its near one: a two-sided material would draw all the far sides first.
 */
export function buildFortress() {
  const alpha: number[] = []
  const parts: THREE.BufferGeometry[] = []
  const pieces = fortressPieces().map(([shape, [colour, opacity, bothSides], at, rotation, scale]) => {
    const near = paintedAt(shape, colour, pose(at, rotation, scale))
    const from = alpha.length
    for (const side of bothSides ? [flipWinding(near.clone()), near] : [near]) {
      parts.push(side)
      for (let v = 0; v < side.attributes.position.count; v++) alpha.push(opacity)
    }
    /** Its vertices, `from` up to `to`, and how far along the view it is. */
    return { centre: new THREE.Vector3(...at), from, to: alpha.length, depth: 0 }
  })
  const geometry = mergePainted(parts)
  const { array } = geometry.attributes.color
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(alpha.flatMap((a, v) => [...array.slice(v * 3, v * 3 + 3), a]), 4))
  geometry.setIndex(alpha.map((_, v) => v))
  return { geometry, pieces }
}

type Fortress = ReturnType<typeof buildFortress>
const farFirst = (a: Fortress['pieces'][number], b: Fortress['pieces'][number]) => b.depth - a.depth

/** Keeps the index far piece first along `view`, the way the camera looks: see-through ice blends right in no other order. */
export function sortPieces({ geometry, pieces }: Fortress, view: THREE.Vector3): void {
  let sorted = true
  let last = Infinity
  for (const piece of pieces) {
    piece.depth = piece.centre.dot(view)
    if (piece.depth > last) sorted = false
    last = piece.depth
  }
  if (sorted) return
  pieces.sort(farFirst)
  const index = geometry.index!
  let at = 0
  for (const { from, to } of pieces) for (let v = from; v < to; v++) index.setX(at++, v)
  index.needsUpdate = true
}

/** The ice fortress (a tall tower, four round it, walls, battlements, a gate, spikes) and the crystal floating over it: two draw calls. */
export default function IceFortress({ position }: { position: Vec3 }) {
  const crystalRef = useRef<THREE.Mesh>(null)
  const assets = useMemo(() => ({
    fortress: buildFortress(),
    ice: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, transparent: true }),
    crystal: new THREE.OctahedronGeometry(10, 0),
    crystalMat: new THREE.MeshStandardMaterial({
      color: '#80d0ff',
      emissive: '#40a0dd',
      emissiveIntensity: 3,
      toneMapped: false,
      transparent: true,
      opacity: 0.9,
    }),
    view: new THREE.Vector3(),
  }), [])
  useDispose(assets)

  useFrame(({ clock, camera }) => {
    const t = sceneSeconds(clock.elapsedTime)
    if (crystalRef.current) {
      crystalRef.current.rotation.y = t * 0.6
      crystalRef.current.position.y = 140 + Math.sin(t * 0.7) * 5
    }
    sortPieces(assets.fortress, camera.getWorldDirection(assets.view))
  })

  return (
    <group position={position}>
      <mesh geometry={assets.fortress.geometry} material={assets.ice} />
      <mesh ref={crystalRef} geometry={assets.crystal} material={assets.crystalMat} position={[0, 140, 0]} />
    </group>
  )
}
