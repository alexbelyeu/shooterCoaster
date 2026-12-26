import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { RideMechanic } from '@/types/level'
import type { TrackCurve } from './curves/TrackCurve'
import type { ArcTable } from './arcLength'
import type { TrackDimensions } from './trackDimensions'
import { buildDropGuideEdges, buildDropPieceGeometry, buildMechanicsGeometry } from './mechanicsGeometry'
import { stationMaterial, stationTint } from './stationGeometry'
import { dropHeading, dropPiecePosition } from './mechanics.hot'
import { dropPieceLength, junctionOf } from './mechanics'
import { useWorld } from '@/levels/environments/worlds'
import { rideProgress } from './rideProgress.hot'
import { useGameStore } from '@/store/useGameStore'
import { isBeforeGo } from '@/store/startPhase'
import { prefersReducedMotion } from '@/ui/reducedMotion'

type RGB = [number, number, number]

interface RideMechanicsProps {
  curve: TrackCurve
  table: ArcTable
  mechanics: readonly RideMechanic[]
  dims: TrackDimensions
  color1: RGB
  color2: RGB
  /** `TrackParams.glow`: a glowing track's drop towers have edges lit in `color2`. */
  glow: number
  /** The rails' own material: the drop track's piece is a run of the same track. */
  trackMaterial: THREE.Material
}

/** Waves of light a second the station's bulbs run to the exit. */
const BULB_WAVES = 1.1

/** One drop track's piece, riding down with the car (`dropPiecePosition`). */
function DropPiece({ curve, table, drop, geometry, material, dims }: {
  curve: TrackCurve
  table: ArcTable
  drop: RideMechanic
  geometry: THREE.BufferGeometry
  material: THREE.Material
  dims: TrackDimensions
}) {
  const ref = useRef<THREE.Mesh>(null)
  const pieceShare = dropPieceLength(dims.eyeHeight) / 2 / table.length
  const rotation = useMemo(() => {
    const heading = dropHeading(curve, drop, new THREE.Vector3())
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), heading)
  }, [curve, drop])
  useFrame(() => {
    const mesh = ref.current
    if (mesh) dropPiecePosition(curve, drop, rideProgress(), pieceShare, mesh.position)
  })
  return <mesh ref={ref} geometry={geometry} material={material} quaternion={rotation} />
}

function DropGuideEdges({ curve, drop, dims, color }: { curve: TrackCurve; drop: RideMechanic; dims: TrackDimensions; color: RGB }) {
  const geometry = useMemo(() => buildDropGuideEdges(curve, drop, dims), [curve, drop, dims])
  const material = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), side: THREE.BackSide }), [color])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  return <mesh geometry={geometry} material={material} />
}

/**
 * The track's special mechanics (#699): the station and its fins, the drop tracks' guides and pieces, the turntables, a
 * junction's switch sign (#702, the world's `TrackSwitch`; its branch's rails are `TrackMesh`'s).
 */
export default function RideMechanics({ curve, table, mechanics, dims, color1, color2, glow, trackMaterial }: RideMechanicsProps) {
  const { TrackSwitch } = useWorld()
  const structures = useMemo(
    () => buildMechanicsGeometry(curve, table, mechanics, dims, stationTint(color1, color2)),
    [curve, table, mechanics, dims, color1, color2],
  )
  const lamps = useMemo(() => new THREE.Vector3(), [])
  const structureMaterial = useMemo(() => stationMaterial(lamps), [lamps])
  useFrame((_, dt) => {
    const waiting = isBeforeGo(useGameStore.getState().phase)
    const running = waiting && !prefersReducedMotion()
    lamps.set(running ? (lamps.x + dt * BULB_WAVES) % 1 : 0, running ? 1 : 0, waiting ? 0 : 1)
  })
  const drops = mechanics.filter((m) => m.kind === 'dropTrack')
  const piece = useMemo(() => (drops.length ? buildDropPieceGeometry(dims, color1, color2) : null), [drops.length, dims, color1, color2])
  useEffect(() => () => structures?.dispose(), [structures])
  useEffect(() => () => structureMaterial.dispose(), [structureMaterial])
  useEffect(() => () => piece?.dispose(), [piece])
  return (
    <>
      {structures ? <mesh geometry={structures} material={structureMaterial} /> : null}
      {piece
        ? drops.map((drop, i) => (
          <DropPiece key={i} curve={curve} table={table} drop={drop} geometry={piece} material={trackMaterial} dims={dims} />
        ))
        : null}
      {glow > 0 && drops.map((drop, i) => <DropGuideEdges key={i} curve={curve} drop={drop} dims={dims} color={color2} />)}
      {TrackSwitch && mechanics.map((m, i) =>
        m.kind === 'junction' ? <TrackSwitch key={`switch-${i}`} main={curve} junction={junctionOf(curve, m)} eyeHeight={dims.eyeHeight} /> : null,
      )}
    </>
  )
}
