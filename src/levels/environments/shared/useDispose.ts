import { useEffect } from 'react'
import { disposeAll } from './disposeAll'

/**
 * Disposes each argument when it changes and when the component unmounts: one line for a component's `useMemo`d
 * geometries, materials and textures (`disposeAll` says what it walks). Null is nothing to dispose. Pass the same number of arguments every render, and nothing another component shares.
 */
export function useDispose(...owned: (object | null)[]): void {
  // One effect an argument, so each keeps its own lifetime.
  for (const one of owned) useEffect(() => () => disposeAll(one), [one])
}
