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
}
