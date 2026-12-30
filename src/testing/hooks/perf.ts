/** Frame rate, draw calls, shader programs and GPU memory, the scene's stats and the graphics preset. */
import { type GraphicsQuality, type QualityProfile, qualityProfile } from '@/canvas/graphicsQuality'
import { getAdaptiveSteps } from '@/canvas/useRenderBudget'
import { eventBus } from '@/core/EventBus'
import { programsAfterWarmup } from '@/core/hitchLog'
import { type StartupPhase, startupTimings } from '@/core/startupMarks'
import { useGameStore } from '@/store/useGameStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { LONG_FRAME_MS } from '@/telemetry/telemetryReport'
import type { GamePhase } from '@/types/game'
import * as THREE from 'three'
import { e2eLevelTime } from '../e2eState'
import { probe } from './shared'
import type { SCTestApi } from '../e2eHook'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    frames: number
    /** Rolling average frame time in ms (last ~120 frames). */
    avgFrameMs: number
    /** Longest frame in ms since a test last set this to 0 (first-shot hitch check, the throttled ride). */
    maxFrameMs: number
    /** Frames of telemetry's `LONG_FRAME_MS` (100) or more since a test last set this to 0 (the throttled ride, #536). */
    longFrames: number
    /** Shader programs the renderer has compiled so far (a rise mid-play is a compile hitch). */
    programs: () => number
    /**
     * Every frame since the level's warm-up finished that compiled programs past its count (#536): a shader
     * the warm-up missed. Cleared when a level's warm-up starts.
     */
    programGrowth: ProgramGrowth[]
    /** The renderer's live GPU textures (render targets included) and geometries (`renderer.info.memory`). */
    gpuMemory: () => { textures: number; geometries: number }
    drawCalls: number
    triangles: number
    /**
     * Set true to keep the canvas on its last picture from the next frame on (#3182): frames still run and count, but none
     * is drawn (`drawCalls` 0). A canvas resized meanwhile is blank until it is false again and a frame has run.
     */
    holdDraws: boolean
    /**
     * Deterministic scene totals, independent of camera/frustum culling:
     * every visible mesh's triangles (x instance count) and object count, plus a
     * breakdown for objects with a `name` (e.g. `track`, `track-towers`).
     */
    sceneStats: () => SceneStats | null
    /** Graphics quality setting (`?quality=` sets it), its preset, and the `auto` step-downs taken (always 0 under `?e2e=1`). */
    graphics: () => { quality: GraphicsQuality; profile: QualityProfile; adaptiveSteps: number; reducedMotion: boolean }
    /** Switches Stand-out targets (#2770) as the settings board does, for a frame with and without it. */
    setStandOutTargets: (on: boolean) => void
    /** The current level's shader warm-up (`canvas/ShaderWarmup.tsx`): finished?, how long it took
     *  from level mount, and the renderer's program count after it. null before the first level. */
    shaderWarmup: { levelId: string; done: boolean; ms: number; programs: number } | null
    /** ms from navigation to each startup phase (`core/startupMarks.ts`). */
    initTimings: () => Partial<Record<StartupPhase, number>>
  }
}

export interface SceneStats {
  objects: number
  triangles: number
  byName: Record<string, { objects: number; triangles: number }>
  /** scene.environment (the baked sky env map), or null when none is set */
  environment: { name: string; intensity: number; bakeMs: number | null } | null
}

/** One frame that compiled shader programs after its level's warm-up (#536). */
export interface ProgramGrowth {
  /** Level timer seconds (the last playing frame's). */
  levelTime: number
  phase: GamePhase
  added: number
  total: number
  /** Bus events since the frame before: what appeared. */
  events: string[]
}

/** Bus events since the frame probe's last frame, for naming what a program compile came with. */
const frameEvents = new Set<string>()
let lastPrograms = 0

function noteProgramGrowth(api: SCTestApi, programs: number) {
  const warmup = api.shaderWarmup
  const added = programsAfterWarmup(programs, lastPrograms, warmup?.done ? warmup.programs : null)
  if (added > 0) {
    api.programGrowth.push({
      levelTime: e2eLevelTime,
      phase: useGameStore.getState().phase,
      added,
      total: programs,
      events: [...frameEvents],
    })
  }
  lastPrograms = programs
  frameEvents.clear()
}

function collectSceneStats(scene: THREE.Scene): SceneStats {
  const env = scene.environment
  const stats: SceneStats = {
    objects: 0,
    triangles: 0,
    byName: {},
    environment: env
      ? { name: env.name, intensity: scene.environmentIntensity, bakeMs: (env.userData.bakeMs as number | undefined) ?? null }
      : null,
  }
  scene.traverseVisible((o) => {
    const m = o as THREE.Mesh & { isInstancedMesh?: boolean; count?: number }
    // A fleet's enemy (`enemyFleet.ts`) is on no layer while the fleet's instances draw it.
    if (!m.isMesh || !m.geometry || m.layers.mask === 0) return
    const g = m.geometry
    const verts = g.index ? g.index.count : (g.attributes.position?.count ?? 0)
    const tris = Math.floor(verts / 3) * (m.isInstancedMesh ? (m.count ?? 1) : 1)
    // A depth prepass (the gym hall's, #1153) draws a mesh's own geometry again with no colour: not another object.
    if (!Array.isArray(m.material) && !m.material.colorWrite) return
    stats.objects += 1
    stats.triangles += tris
    if (m.name) {
      const key = m.name
      const e = (stats.byName[key] ??= { objects: 0, triangles: 0 })
      e.objects += 1
      e.triangles += tris
    }
  })
  return stats
}

/** The renderer's own `render` while `holdDraws` has `skipRender` in its place. */
let heldRender: THREE.WebGLRenderer['render'] | null = null
const skipRender: THREE.WebGLRenderer['render'] = () => {}

function applyHoldDraws(gl: THREE.WebGLRenderer, hold: boolean) {
  if (hold && !heldRender) {
    heldRender = gl.render
    gl.render = skipRender
  } else if (!hold && heldRender) {
    gl.render = heldRender
    heldRender = null
  }
}

export default defineHook({
  install: () => {
    eventBus.taps.add((event) => frameEvents.add(event))
    return {
      frames: 0,
      avgFrameMs: 0,
      maxFrameMs: 0,
      longFrames: 0,
      programs: () => probe.gl?.info.programs?.length ?? 0,
      gpuMemory: () => ({ textures: probe.gl?.info.memory.textures ?? 0, geometries: probe.gl?.info.memory.geometries ?? 0 }),
      drawCalls: 0,
      triangles: 0,
      holdDraws: false,
      shaderWarmup: null,
      programGrowth: [],
      initTimings: startupTimings,
      sceneStats: () => (probe.scene ? collectSceneStats(probe.scene) : null),
      setStandOutTargets: (on) => useSettingsStore.getState().setStandOutTargets(on),
      graphics: () => {
        const { quality, reducedMotion } = useSettingsStore.getState()
        return { quality, profile: qualityProfile(quality), adaptiveSteps: getAdaptiveSteps(), reducedMotion }
      },
    }
  },
  frame: (api, { gl }, delta) => {
    // Post-processing renders several passes per frame, and three.js resets
    // gl.info on every render() call by default. Accumulate manually instead:
    // read last frame's totals, then reset before this frame renders.
    if (gl.info.autoReset) gl.info.autoReset = false
    api.frames += 1
    const ms = delta * 1000
    api.avgFrameMs = api.avgFrameMs === 0 ? ms : api.avgFrameMs + (ms - api.avgFrameMs) / 120
    if (ms > api.maxFrameMs) api.maxFrameMs = ms
    if (ms >= LONG_FRAME_MS) api.longFrames++
    api.drawCalls = gl.info.render.calls
    api.triangles = gl.info.render.triangles
    gl.info.reset()
    noteProgramGrowth(api, gl.info.programs?.length ?? 0)
    applyHoldDraws(gl, api.holdDraws)
  },
})
