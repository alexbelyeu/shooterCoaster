import { useEffect, useMemo, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { levelSeconds } from '@/core/gameClock'
import { getCollisionTargets, type EnemyHitEvent } from '@/combat/CollisionManager'
import { composerSceneTarget } from '@/canvas/post/composerTargets'
import { useQualityProfile } from '@/canvas/useRenderBudget'
import { copyPoint } from '@/utils/vec3.hot'
import { HOVER_DRONE_IDS } from '@/entities/enemies/hoverDroneMotion'
import { useGameStore } from '@/store/useGameStore'
import { e2eBigScreen, isE2E, sceneSeconds } from '@/testing/e2eState'
import type { ArcTable } from '@/track/arcLength'
import { indexAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { FAIR } from '@/ui/theme'
import { mergePainted, painted } from '../../shared/paintedParts'
import {
  BIG_SCREEN, SCREEN_YAW, SCREEN_NORMAL, FEED_FPS, FEED_SIZE, createFeed, feedFov, feedMode, feedNear, resetFeed, screenInView, stepFeed,
  type CarFrame, type DroneSample, type RiderView, type ScreenSight,
} from './bigScreen.hot'
import { LANDMARK_SITE } from './config'
import { hashGlsl } from '../../shared/noiseGlsl'
import { quadVertex } from '../../shared/quadVertex'
import { useDispose } from '../../shared/useDispose'

/**
 * The layer the feed camera draws: the meshes named in `FEED_MESHES` and the scene's lights (the same lights as the
 * rider's view, so every material keeps its program), plus the car, which is on no other layer.
 */
const FEED_LAYER = 4
/** The track, the ground, the towers and their neon: what the drone's camera sees round the car. */
const FEED_MESHES = new Set(['track', 'track-towers', 'track-footings', 'terrain', 'city-towers', 'city-neon', 'hero-towers', 'hero-neon'])
const MAX_DRONES = 64
/** The lower third's canvas: the still card on top (256 × 128), the lower third's strip under it (256 × 32). */
const CARD = { width: 256, face: 128, strip: 32 } as const
/** The share of the screen's height the lower third covers. */
const STRIP_SHARE = CARD.strip / (CARD.face + CARD.strip)
const MODE: Record<ReturnType<typeof feedMode>, number> = { live: 0, static: 1, card: 2 }
const FONT = { display: '"Ultra", serif', body: '"Big Shoulders", sans-serif' } as const

const STATION = 'NEON 7 NEWS'

function enableFeedLayer(o: THREE.Object3D): void {
  o.layers.enable(FEED_LAYER)
}

/** A named mesh, or a named group (the towers' instanced mesh sits in one) with everything under it, and each light. */
function onFeedLayer(o: THREE.Object3D): void {
  if ((o as THREE.Light).isLight) o.layers.enable(FEED_LAYER)
  else if (FEED_MESHES.has(o.name)) o.traverse(enableFeedLayer)
}

/** The coaster car the rider sits in, as the drone sees it: built facing +z on the rails' centre line. */
function createCarGeometry(): THREE.BufferGeometry {
  return mergePainted(([
    [[5.6, 2.4, 9], FAIR.vermilion, [0, 2, 0]],
    [[5.8, 0.6, 9.2], FAIR.cream, [0, 2.6, 0]],
    [[5.2, 1.8, 2], FAIR.gilt, [0, 2.4, 5.2]],
    [[4.4, 1.6, 1.2], FAIR.tar, [0, 4, -1.6]],
    [[1.6, 1.8, 1.6], FAIR.tar, [-1.2, 5.4, -0.6]],
    [[1.6, 1.8, 1.6], FAIR.tar, [1.2, 5.4, -0.6]],
  ] as const).map(([size, color, at]) => painted(new THREE.BoxGeometry(...size), color, [...at])))
}

function drawCard(canvas: HTMLCanvasElement, score: number): void {
  const g = canvas.getContext('2d')
  if (!g) return
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color
    g.fillRect(x, y, w, h)
  }
  const text = (font: string, align: CanvasTextAlign, words: string, x: number, y: number) => {
    g.fillStyle = FAIR.cream
    g.font = font
    g.textAlign = align
    g.fillText(words, x, y)
  }
  g.textBaseline = 'middle'
  g.clearRect(0, 0, CARD.width, CARD.face + CARD.strip)
  // The still card: the station's ident
  rect(FAIR.tar, 0, 0, CARD.width, CARD.face)
  rect(FAIR.vermilion, 78, 26, 100, 44)
  text(`400 30px ${FONT.display}`, 'center', 'LIVE', 128, 50)
  text(`800 22px ${FONT.body}`, 'center', STATION, 128, 92)
  // The lower third: LIVE in its red box, the station, the rider's score
  const y = CARD.face + 4
  const mid = CARD.face + CARD.strip / 2 + 1
  const small = `800 17px ${FONT.body}`
  rect(FAIR.vermilion, 6, y, 44, CARD.strip - 8)
  rect(FAIR.tar, 50, y, CARD.width - 56, CARD.strip - 8)
  text(small, 'center', 'LIVE', 28, mid)
  text(small, 'left', STATION, 58, mid)
  text(`400 15px ${FONT.display}`, 'right', score.toLocaleString('en-US'), CARD.width - 12, mid)
}

/** The picture (the feed, static or the still card) under the lower third; scanlines; lit like a screen, no fog; its back dark. */
const fragmentShader = /* glsl */ `
uniform sampler2D feed;
uniform sampler2D card;
uniform float mode;
uniform float time;
varying vec2 vUv;
${hashGlsl}
const float strip = ${STRIP_SHARE.toFixed(4)};
void main() {
  if (!gl_FrontFacing) {
    gl_FragColor = vec4(0.03, 0.03, 0.04, 1.0);
    return;
  }
  vec3 picture;
  if (mode < 0.5) {
    picture = texture2D(feed, vUv).rgb;
  } else if (mode < 1.5) {
    float n = hash(floor(vUv * vec2(96.0, 54.0)) + floor(time * 24.0));
    float roll = smoothstep(0.0, 0.08, abs(fract(vUv.y - time * 0.7) - 0.5));
    picture = vec3(n * (0.45 + 0.55 * roll));
  } else {
    picture = texture2D(card, vec2(vUv.x, strip + vUv.y * (1.0 - strip))).rgb;
  }
  picture *= 0.86 + 0.14 * sin(vUv.y * 339.0);
  if (vUv.y < strip) {
    vec4 third = texture2D(card, vUv);
    picture = mix(picture, third.rgb, third.a);
  }
  gl_FragColor = vec4(picture * 1.25, 1.0);
}`

function createParts() {
  const like = composerSceneTarget()
  // Like the composer's scene target (format, samples, depth), so the GPU's pipelines are the ones the warm-up linked (#625).
  const target = new THREE.WebGLRenderTarget(FEED_SIZE.width, FEED_SIZE.height, {
    type: like?.texture.type ?? THREE.HalfFloatType,
    format: like?.texture.format,
    stencilBuffer: like?.stencilBuffer ?? false,
    samples: like?.samples ?? 0,
  })
  const canvas = document.createElement('canvas')
  canvas.width = CARD.width
  canvas.height = CARD.face + CARD.strip
  const card = new THREE.CanvasTexture(canvas)
  card.colorSpace = THREE.SRGBColorSpace
  const camera = new THREE.PerspectiveCamera(30, FEED_SIZE.width / FEED_SIZE.height, 2, 3000)
  camera.layers.set(FEED_LAYER)
  const car = new THREE.Mesh(createCarGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }))
  car.layers.set(FEED_LAYER)
  const uniforms = {
    feed: { value: target.texture },
    card: { value: card },
    mode: { value: MODE.card },
    time: { value: 0 },
  }
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: quadVertex, fragmentShader, side: THREE.DoubleSide })
  const geometry = new THREE.PlaneGeometry(BIG_SCREEN.width, BIG_SCREEN.height)
  return { target, canvas, card, camera, car, material, geometry, uniforms }
}

/** The run's state, held in locals so a build can shorten their names: `frame` flies the feed's camera and draws it. */
function createRun(
  { target, camera, car, uniforms }: ReturnType<typeof createParts>, track: ArcTable, gl: THREE.WebGLRenderer, scene: THREE.Scene, centre: THREE.Vector3,
) {
  const feed = createFeed()
  const drones = Array.from({ length: MAX_DRONES }, (): DroneSample => ({ id: '', x: 0, y: 0, z: 0 }))
  const at = new THREE.Vector3()
  const forward = new THREE.Vector3()
  const carFrame: CarFrame = { position: at, forward }
  const up = new THREE.Vector3()
  const look = new THREE.Vector3()
  const eye = new THREE.Vector3()
  const gaze = new THREE.Vector3()
  const view: RiderView = { eye, forward: gaze, tanHalfFov: 1, aspect: 1 }
  const sight: ScreenSight = { eye, centre }
  let run = -1
  let shotId: string | null = null
  let lastDraw = -Infinity
  let shown = false
  let mode: ReturnType<typeof feedMode> = 'card'
  let renders = 0

  const frame = (elapsed: number, cam: THREE.PerspectiveCamera, liveScreen: boolean) => {
    const { phase, runId } = useGameStore.getState()
    if (runId !== run) {
      run = runId
      resetFeed(feed)
      shotId = null
      renders = 0
    }
    uniforms.time.value = elapsed
    // Paused, or before and after the run: the screen holds what it shows
    if (phase !== 'playing') return
    const now = levelSeconds()

    // The car on the rails where the ride is now
    const { x, y, z, ups } = track
    const i = indexAtT(track, rideProgress())
    const a = Math.max(0, i - 1)
    const b = Math.min(track.count - 1, i + 1)
    at.set(x[i], y[i], z[i])
    forward.set(x[b] - x[a], y[b] - y[a], z[b] - z[a]).normalize()
    up.set(ups?.x[i] ?? 0, ups?.y[i] ?? 1, ups?.z[i] ?? 0)

    let count = 0
    const targets = getCollisionTargets()
    for (let k = 0; k < targets.length && count < MAX_DRONES; k++) {
      const t = targets[k]
      if (!HOVER_DRONE_IDS.has(t.id)) continue
      const d = drones[count++]
      d.id = t.id
      copyPoint(d, t.getPosition())
    }

    eye.copy(cam.position)
    cam.getWorldDirection(gaze)
    view.tanHalfFov = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))
    view.aspect = cam.aspect
    const inView = screenInView(view, centre, SCREEN_NORMAL, BIG_SCREEN.width, BIG_SCREEN.height)
    const on = stepFeed(feed, now, carFrame, drones, count, shotId, inView ? sight : null, view)
    shotId = null
    mode = feedMode(feed, now, liveScreen && inView && on >= 0)
    uniforms.mode.value = MODE[mode]

    if (inView && !shown) {
      // Coming into view: put the feed's meshes on its layer (anything remounted since) and draw at once
      scene.traverse(onFeedLayer)
      lastDraw = -Infinity
    }
    shown = inView
    if (mode === 'live' && elapsed - lastDraw >= 1 / FEED_FPS) {
      lastDraw = elapsed
      const drone = drones[on]
      car.position.copy(at)
      car.up.copy(up)
      car.lookAt(look.copy(at).add(forward))
      car.updateMatrixWorld()
      camera.position.copy(drone)
      camera.up.copy(up)
      camera.lookAt(look.copy(at).addScaledVector(up, 3))
      camera.fov = feedFov(drone, at)
      camera.near = feedNear(drone, at)
      camera.updateProjectionMatrix()
      const prev = gl.getRenderTarget()
      const { autoClear } = gl
      gl.autoClear = true
      gl.setRenderTarget(target)
      gl.render(scene, camera)
      gl.setRenderTarget(prev)
      gl.autoClear = autoClear
      renders += 1
    }
  }
  return {
    frame,
    onHit: (e: unknown) => {
      const { id } = e as EnemyHitEvent
      if (id === feed.droneId) shotId = id
    },
    read: () => ({ ...feed, mode, inView: shown, renders }),
  }
}

/**
 * Level 7's Big Screen (#1409): a screen off the hero tower's north face showing the rider live, the car on the rails
 * from a hover drone's camera, under a lower third with the rider's score. The feed is a small render target drawn by
 * a second camera (`FEED_LAYER`: the track, ground, towers and the car only, no postprocessing) at `FEED_FPS`, only
 * while the screen may be in the rider's view and the quality tier allows (not low); otherwise the still card shows.
 * Shoot the feed's drone and the screen cuts to static, then picks up the next one (`bigScreen.hot.ts`). Scenery,
 * never a target.
 */
export default function BigScreen({ track, ground }: { track: ArcTable; ground: number }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  // The low tier (the only one without bloom) shows the still card: a second render per frame is not for it.
  const liveScreen = useQualityProfile().bloom

  const [parts] = useState(createParts)
  const centre = useMemo(() => new THREE.Vector3(LANDMARK_SITE.x + BIG_SCREEN.x, ground + BIG_SCREEN.y, LANDMARK_SITE.z + BIG_SCREEN.z), [ground])
  const run = useMemo(() => createRun(parts, track, gl, scene, centre), [parts, track, gl, scene, centre])

  useDispose(parts.target, parts.card, parts.car.geometry, parts.car.material, parts.material, parts.geometry)

  // The car's material is drawn only by the feed: compile it now, as the feed will draw it (into a target, the scene's lights).
  useEffect(() => {
    const prev = gl.getRenderTarget()
    gl.setRenderTarget(parts.target)
    gl.compile(parts.car, camera, scene)
    gl.setRenderTarget(prev)
  }, [gl, scene, camera, parts])

  // The lower third: redrawn when the score changes, never per frame
  useEffect(() => {
    let shown = -1
    let mounted = true
    const draw = (score: number) => {
      if (!mounted) return
      shown = score
      drawCard(parts.canvas, score)
      parts.card.needsUpdate = true
    }
    draw(useGameStore.getState().score)
    void document.fonts?.ready.then(() => draw(shown))
    const unsubscribe = useGameStore.subscribe((s) => {
      if (s.score !== shown) draw(s.score)
    })
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [parts])

  useEffect(() => {
    const { onHit, read } = run
    eventBus.on('enemy:hit', onHit)
    if (isE2E) e2eBigScreen.read = read
    return () => {
      eventBus.off('enemy:hit', onHit)
      if (isE2E) e2eBigScreen.read = null
    }
  }, [run])

  useFrame(({ clock, camera }) => run.frame(sceneSeconds(clock.elapsedTime), camera as THREE.PerspectiveCamera, liveScreen))

  return (
    <>
      <mesh
        geometry={parts.geometry}
        material={parts.material}
        position={centre}
        rotation-y={SCREEN_YAW}
      />
      <primitive object={parts.car} />
    </>
  )
}
