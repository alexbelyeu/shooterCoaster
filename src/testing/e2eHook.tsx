/**
 * Test hook for automated smoke tests and agent playtests.
 *
 * Only active when the page is loaded with `?e2e=1`. It exposes a small
 * read/write surface on `window.__SC_TEST__` so a headless browser can:
 *   - jump straight into any level (skipping title / level select / audio unlock)
 *   - confirm the render loop is advancing (frame counter)
 *   - read basic renderer stats (draw calls, triangles) as a perf signal
 *   - list on-screen enemies with their projected size (readability checks)
 *   - freeze game time so a screenshot matches a query (setTimeScale)
 *   - play: autoFire at the nearest visible enemy, killNearest(n) for
 *     deterministic combat screenshots (fires one real shot, then resolves the
 *     hits through the bullet pool's own processHit path), endLevel() to reach
 *     the results screen (shareText(worldRank?) for what its share menu's Copy link copies, scoreCard(size) for its share image), stats() for score / kills / combo (tier, frenzy slow-mo) / shots / hits,
 *     primeCombo(n) to set up a long chain,
 *     enemyScreenPoints(n) to drive real pointer / touch input at enemies
 *   - count fire / hit / kill events, camera translation / trauma rotation and
 *     the weapon view-model's on-screen box (hit feedback checks)
 *   - read audio state (live SFX node count, slow-mo music duck, music crossfade buses, sounds dropped by a
 *     caught audio error: `dropped` / `lastDrop`), stress it (audioBurst: rapid SFX, every kill tier past the
 *     throttles) and render it offline
 *   - read the camera pose (title fly-by), shader program count and longest frame (first-shot hitch)
 *   - read startup timings (initTimings)
 *   - summon the level's boss now, read it (hp, exposed weak points, on-screen box) and hit it through processHit
 *   - read the graphics quality, its preset and the adaptive dpr steps
 *
 * A lazy chunk, never in the startup JS (#1113): `main.tsx` imports it only under `?e2e=1` and installs the API
 * before React mounts, and GameCanvas lazy-loads <E2EFrameProbe> under the same flag. The flag and the counters the
 * game writes live in `e2eState.ts`; game modules import those, never this file.
 *
 * Each mechanic's members live in their own module under `hooks/` (#1621): it declares them on `SCTestApi`
 * (`declare module '../e2eHook'`), builds them with `defineHook` and is listed once in `hooks/index.ts`. Adding a
 * mechanic adds a module and that one line; this file only assembles them and runs the frame probe.
 */
import { useFrame } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import type * as THREE from 'three'
import './e2eDefaults'
import { isE2E } from './e2eState'
import type { E2EHook } from './hooks/defineHook'
import * as hooks from './hooks'
import { probe, settler } from './hooks/shared'

/** `window.__SC_TEST__`: every module in `hooks/index.ts` declares its own members on it. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- the hook modules fill it in (declaration merging)
export interface SCTestApi {}

type HookModules = typeof hooks
type UnionToIntersection<U> = (U extends unknown ? (u: U) => void : never) extends (i: infer I) => void ? I : never
type Installed = UnionToIntersection<ReturnType<HookModules[keyof HookModules]['install']>>
type MustBeNever<T extends never> = T
/** Fails to compile while a member declared on `SCTestApi` comes from no module in `hooks/index.ts`. */
export type UninstalledMembers = MustBeNever<Exclude<keyof SCTestApi, keyof Installed>>

const HOOKS: readonly E2EHook<object>[] = Object.values(hooks)
const FRAME_HOOKS = HOOKS.flatMap((h) => (h.frame ? [h.frame] : []))

export function installE2EApi() {
  if (!isE2E || window.__SC_TEST__) return
  const api = {} as SCTestApi
  // Descriptors, not Object.assign: a member can be a getter / setter pair (`rideProgress`, `belayHunting`).
  for (const hook of HOOKS) Object.defineProperties(api, Object.getOwnPropertyDescriptors(hook.install(api)))
  window.__SC_TEST__ = api
}

/**
 * `?e2e=1&gpuSync=1` (#608): each frame first waits for the GPU to finish the one before. Headless Chromium's old
 * headless mode (CI's headless shell) runs the page's frames far ahead of SwiftShader, queueing seconds of GL work,
 * and every screenshot waits for that queue to drain: 8-20 s a shot on the title, a minute more on the ui shard.
 */
const gpuSync = isE2E && new URLSearchParams(window.location.search).has('gpuSync')
const SYNC_PIXEL = new Uint8Array(4)

/** Blocks until the GPU has run every command sent so far (a readPixels from the default framebuffer). */
function waitForGpu(gl: THREE.WebGLRenderer) {
  const target = gl.getRenderTarget()
  gl.setRenderTarget(null)
  const ctx = gl.getContext()
  ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, SYNC_PIXEL)
  gl.setRenderTarget(target)
}

/** Captures the camera and renderer for the hook modules (`probe`), then runs each module's `frame`; commits `settle()`'s barrier. */
export default function E2EFrameProbe() {
  const [commits, setCommits] = useState(0)
  useEffect(() => {
    settler.bump = () => setCommits((n) => n + 1)
    return () => {
      settler.bump = null
    }
  }, [])
  useEffect(() => {
    for (const resolve of settler.waiting.splice(0)) resolve()
  }, [commits])
  useFrame((state, delta) => {
    const api = window.__SC_TEST__
    if (!api) return
    if (gpuSync) waitForGpu(state.gl)
    probe.camera = state.camera
    probe.size = state.size
    probe.canvas = state.gl.domElement
    probe.gl = state.gl
    probe.scene = state.scene
    probe.dpr = state.viewport.dpr
    for (let i = 0; i < FRAME_HOOKS.length; i++) FRAME_HOOKS[i](api, state, delta)
  })
  return null
}
