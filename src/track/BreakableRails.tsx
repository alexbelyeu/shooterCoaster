import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGameStore } from '@/store/useGameStore'
import type { TrackCurve } from './curves/TrackCurve'
import type { ArcTable } from './arcLength'
import type { TrackDimensions } from './trackDimensions'
import { buildTrackSpanGeometry } from './trackGeometry'
import { breakableSpansOnShow, mendBreakableSpans, setBreakableSpans } from './trackBreaks.hot'

type RGB = [number, number, number]

/**
 * The rails over the track's breakable spans (#1498), a mesh each in the track's own material, hidden once a rock breaks
 * the span (`trackBreaks.hot.ts`); every span is whole again each run.
 */
export default function BreakableRails({ curve, table, spans, dims, segments, color1, color2, material }: {
  curve: TrackCurve
  table: ArcTable
  /** Arc shares, in ride order (`mechanics.ts` `breakableSpans`). */
  spans: readonly { from: number; to: number }[]
  dims: TrackDimensions
  segments: number
  color1: RGB
  color2: RGB
  material: THREE.Material
}) {
  const geometries = useMemo(
    () => spans.map((s) => buildTrackSpanGeometry(curve, table, dims, segments, color1, color2, s.from * table.length, s.to * table.length)),
    [curve, table, spans, dims, segments, color1, color2],
  )
  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries])
  useLayoutEffect(() => {
    setBreakableSpans(spans)
    return () => setBreakableSpans([])
  }, [spans])
  const runId = useGameStore((s) => s.runId)
  useLayoutEffect(() => mendBreakableSpans(), [runId])

  const refs = useRef<(THREE.Mesh | null)[]>([])
  useFrame(() => {
    const live = breakableSpansOnShow()
    for (let i = 0; i < refs.current.length; i++) {
      const mesh = refs.current[i]
      if (mesh) mesh.visible = !live[i]?.broken
    }
  })
  return (
    <>
      {geometries.map((g, i) => (
        <mesh key={g.uuid} name="track-breakable" ref={(m) => { refs.current[i] = m }} geometry={g} material={material} />
      ))}
    </>
  )
}
