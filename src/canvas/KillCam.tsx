import { useEffect } from 'react'
import { addAfterEffect, useFrame, useThree } from '@react-three/fiber'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import type { BossSpawnEvent } from '@/entities/bosses/BossBase'
import { freeFrames, useGameStore, type KillCam as KillCamClip } from '@/store/useGameStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { touchFirst } from '@/ui/touchFirst'
import { KILLCAM, createRing, cropRect, isBlank, killCamSize, killCamStats, planClip, ringCapacity, type KillCamSize } from './killCam'
import { pushFrame, ringFate, sampleDue, type KillCamRing } from './killCam.hot'

/** Longest step the capture clock takes in one frame: a hidden tab's gap is not play. */
const MAX_STEP_S = 0.1

/** The capture: a ring of 2D canvases while a boss is up, on a clock that runs only while the run is played. */
const cam = {
  runId: -1,
  clock: 0,
  ring: null as KillCamRing | null,
  frames: [] as HTMLCanvasElement[],
  contexts: [] as CanvasRenderingContext2D[],
  size: null as KillCamSize | null,
  boss: '',
  /** Game time of the last kept frame: a frame where it stood still (a freeze, a held test step) shows nothing new. */
  keptAt: Number.NaN,
  crop: { sx: 0, sy: 0, sw: 0, sh: 0 },
}

/** Frees the ring and the canvases still in it (those not handed to the store as a clip). */
function disarm() {
  freeFrames(cam.frames)
  cam.ring = null
  cam.frames = []
  cam.contexts = []
  cam.size = null
}

/** A new run (`startRun` dropped the last clip): the clock starts over and any ring left is freed. */
function syncRun(runId: number) {
  if (runId === cam.runId) return
  cam.runId = runId
  cam.clock = 0
  disarm()
}

/** On `boss:spawn`: the ring's canvases made now, once a boss, so the frames after only draw into them. */
function arm(event: unknown) {
  const { runId, killCam } = useGameStore.getState()
  syncRun(runId)
  if (cam.ring || killCam) return
  const size = killCamSize(useSettingsStore.getState().quality === 'low' || touchFirst())
  const capacity = ringCapacity(size)
  for (let i = 0; i < capacity; i++) {
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) return disarm()
    cam.frames.push(canvas)
    cam.contexts.push(context)
  }
  cam.size = size
  cam.boss = (event as BossSpawnEvent).name
  cam.keptAt = Number.NaN
  cam.ring = createRing(capacity)
}

/** The window is over (or the run ended inside it): its frames go to the store as the run's clip. */
function finish() {
  const ring = cam.ring
  const plan = ring && planClip(ring)
  if (plan && cam.size) {
    const frames = plan.slots.map((slot) => cam.frames[slot])
    cam.frames = cam.frames.filter((f) => !frames.includes(f))
    const { width, height } = cam.size
    useGameStore.getState().setKillCam({ runId: cam.runId, boss: cam.boss, frames, stamps: plan.stamps, killIndex: plan.killIndex, width, height })
  }
  disarm()
}

/**
 * Copies the clip's frames off the graphics card, whose loss blanks every 2D canvas (#2827). On the results, not in play:
 * each read waits for the card.
 */
async function keepFrames({ frames, width, height }: KillCamClip) {
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i]
    if (!(frame instanceof HTMLCanvasElement)) continue
    const context = frame.width && frame.getContext('2d')
    if (!context) return
    const pixels = context.getImageData(0, 0, width, height)
    // Wiped before `webglcontextlost` was heard: copied, it would be offered black (#2997).
    if (isBlank(pixels.data)) return useGameStore.getState().setKillCam(null)
    const copy = await createImageBitmap(pixels)
    if (!frame.width) return copy.close()
    frames[i] = copy
    freeFrames([frame])
  }
}

/**
 * The kill-cam's capture (#1309). From `boss:spawn` each kept frame (one every 1/fps s of play) is copied down from the
 * drawing buffer after the composer's render, as `RidePhoto` reads it; from `boss:defeated` it keeps one more second,
 * then hands the window round the kill to the store. A level whose boss never comes pays nothing.
 */
export default function KillCam() {
  const gl = useThree((s) => s.gl)
  const shown = useGameStore((s) => (s.phase === 'results' ? s.killCam : null))

  useEffect(() => {
    if (shown) void keepFrames(shown)
  }, [shown])

  useEffect(() => {
    const onDefeated = () => {
      if (cam.ring && cam.ring.killAt < 0) cam.ring.killAt = cam.clock
    }
    /** Frames not copied yet are black now. */
    const onLost = () => {
      disarm()
      const { killCam, setKillCam } = useGameStore.getState()
      if (killCam?.frames.some((f) => f instanceof HTMLCanvasElement)) setKillCam(null)
    }
    const canvas = gl.domElement
    canvas.addEventListener('webglcontextlost', onLost)
    eventBus.on('boss:spawn', arm)
    eventBus.on('boss:defeated', onDefeated)
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost)
      eventBus.off('boss:spawn', arm)
      eventBus.off('boss:defeated', onDefeated)
      disarm()
      useGameStore.getState().setKillCam(null)
    }
  }, [gl])

  useFrame((_, delta) => {
    const { runId, phase } = useGameStore.getState()
    syncRun(runId)
    const ring = cam.ring
    if (!ring) return
    if (phase === 'playing') cam.clock += Math.min(delta, MAX_STEP_S)
    const fate = ringFate(ring, cam.clock, KILLCAM.afterS, phase)
    if (fate === 'clip') finish()
    else if (fate === 'drop') disarm()
  })

  useEffect(
    () =>
      addAfterEffect(() => {
        const ring = cam.ring
        const size = cam.size
        if (!ring || !size || useGameStore.getState().phase !== 'playing' || !sampleDue(ring, cam.clock, 1 / size.fps)) return
        const now = gameTime()
        if (now === cam.keptAt) return
        cam.keptAt = now
        const start = performance.now()
        const { sx, sy, sw, sh } = cropRect(gl.domElement.width, gl.domElement.height, size.width / size.height, cam.crop)
        // The drawing buffer still holds the composer's frame (no `preserveDrawingBuffer`): read it in this same task.
        cam.contexts[pushFrame(ring, cam.clock)].drawImage(gl.domElement, sx, sy, sw, sh, 0, 0, size.width, size.height)
        killCamStats.captures++
        killCamStats.ms += performance.now() - start
      }),
    [gl],
  )

  return null
}
