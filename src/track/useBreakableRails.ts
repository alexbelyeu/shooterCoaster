import { useLayoutEffect, useRef } from 'react'
import type * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGameStore } from '@/store/useGameStore'
import { breakableSpansOnShow, setBreakableSpans } from './trackBreaks.hot'

/** A breakable span's triangles in the track's merged index: `count` indices from `start`. */
export interface SpanIndexRange {
  start: number
  count: number
}

/**
 * The rails over the track's breakable spans (#1498): part of the track's own mesh (no extra draw call), their triangles
 * collapsed once a rock breaks the span (`trackBreaks.hot.ts`) and put back when every span is whole again each run.
 */
export function useBreakableRails(geometry: THREE.BufferGeometry, spans: readonly { from: number; to: number }[], ranges: readonly SpanIndexRange[]) {
  // Listed whole again each run (`runId`).
  const runId = useGameStore((s) => s.runId)
  useLayoutEffect(() => {
    setBreakableSpans(spans)
    return () => setBreakableSpans([])
  }, [spans, runId])

  // The index as built.
  const whole = useRef<{ geometry: THREE.BufferGeometry; index: ArrayLike<number> } | null>(null)
  useFrame(() => {
    if (!ranges.length) return
    const index = geometry.getIndex()
    if (!index) return
    const array = index.array as Uint32Array
    // eslint-disable-next-line sc/no-hot-path-alloc -- once per track geometry, not per frame
    if (whole.current?.geometry !== geometry) whole.current = { geometry, index: array.slice() }
    const live = breakableSpansOnShow()
    const state = whole.current!
    let changed = false
    for (let i = 0; i < ranges.length; i++) {
      const show = !live[i]?.broken
      const { start, count } = ranges[i]
      // A collapsed span's first index is 0; a whole one's is a vertex of the span's own, past the main track's.
      if (show === (array[start] !== 0)) continue
      for (let k = start; k < start + count; k++) array[k] = show ? state.index[k] : 0
      changed = true
    }
    if (changed) index.needsUpdate = true
  })
}
