import type { RootState } from '@react-three/fiber'
import type { SCTestApi } from '../e2eHook'

/** One mechanic's slice of `window.__SC_TEST__`: a module under `hooks/`, listed once in `hooks/index.ts`. */
export interface E2EHook<Slice> {
  /** Returns the module's members and wires its listeners; `api` is complete only once every module has installed, so read it in callbacks. */
  install: (api: SCTestApi) => Slice
  /** Runs on every frame of <E2EFrameProbe>, after it has captured the camera and renderer (`probe`). */
  frame?: (api: SCTestApi, state: RootState, delta: number) => void
}

/** Checks a module's members against the ones it declares on `SCTestApi` (`declare module '../e2eHook'`). */
export const defineHook = <Slice extends Partial<SCTestApi>>(hook: E2EHook<Slice>) => hook
