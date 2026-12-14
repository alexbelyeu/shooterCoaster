import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGameStore } from '@/store/useGameStore'
import { breakableSpansOnShow, setBreakableSpans } from './trackBreaks.hot'
import { buildTrackGeometry } from './trackGeometry'
import type { TrackCurve } from './curves/TrackCurve'
import type { ArcTable } from './arcLength'
import type { TrackDimensions } from './trackDimensions'

type RGB = [number, number, number]

/** A breakable span's triangles in the track's merged index: `count` indices from `start`. */
export interface SpanIndexRange {
  start: number
  count: number
}

/**
 * The rails over the track's breakable spans (#1498): part of the track's own mesh (no extra draw call), their triangles
 * collapsed once a rock breaks the span (`trackBreaks.hot.ts`); Sky Harbour's world mounts it (`World.breakableRails`), so no other world downloads it and put back when every span is whole again each run.
 */
export default function BreakableRails({ geometry, spans, ranges }: { geometry: THREE.BufferGeometry; spans: readonly { from: number; to: number }[]; ranges: readonly SpanIndexRange[] }) {
  const runId = useGameStore((s) => s.runId)
  // Listing the spans again makes every one whole, so a new run (`runId`) mends them too.
  useLayoutEffect(() => {
    setBreakableSpans(spans)
    return () => setBreakableSpans([])
  }, [spans, runId])

  // The index as built, and which spans the index on show has collapsed.
  const whole = useRef<{ geometry: THREE.BufferGeometry; index: ArrayLike<number>; shown: boolean[] } | null>(null)
  useFrame(() => {
    const index = geometry.getIndex()
    if (!ranges.length || !index) return
    if (whole.current?.geometry !== geometry) {
      // eslint-disable-next-line sc/no-hot-path-alloc -- once per track geometry, not per frame
      whole.current = { geometry, index: (index.array as Uint32Array).slice(), shown: ranges.map(() => true) }
    }
    const live = breakableSpansOnShow()
    const state = whole.current
    let changed = false
    for (let i = 0; i < ranges.length; i++) {
      const show = !live[i]?.broken
      if (show === state.shown[i]) continue
      const { start, count } = ranges[i]
      const array = index.array as Uint32Array
      for (let k = start; k < start + count; k++) array[k] = show ? state.index[k] : 0
      state.shown[i] = show
      changed = true
    }
    if (changed) index.needsUpdate = true
  })
  return null
}

/**
 * The rails over one arc-distance span (`from`..`to`) alone, as `buildTrackGeometry` draws them there: a breakable jump's
 * rails (#1498), their own mesh so they can be hidden. Only the vertices the span uses are kept.
 */
export function buildTrackSpanGeometry(
  curve: TrackCurve,
  table: ArcTable,
  dims: TrackDimensions,
  segments: number,
  color1: RGB,
  color2: RGB,
  from: number,
  to: number,
): THREE.BufferGeometry {
  const whole = buildTrackGeometry(curve, table, dims, segments, color1, color2, [[-Infinity, from], [to, Infinity]])
  const remap = new Map<number, number>()
  const indices = Array.from(whole.getIndex()!.array, (i) => {
    let j = remap.get(i)
    if (j === undefined) remap.set(i, (j = remap.size))
    return j
  })
  const geometry = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'color', 'aThick']) {
    const src = whole.getAttribute(name) as THREE.BufferAttribute
    const size = src.itemSize
    const out = new Float32Array(remap.size * size)
    for (const [i, j] of remap) for (let c = 0; c < size; c++) out[j * size + c] = src.array[i * size + c]
    geometry.setAttribute(name, new THREE.BufferAttribute(out, size))
  }
  whole.dispose()
  geometry.setIndex(indices)
  return geometry
}
