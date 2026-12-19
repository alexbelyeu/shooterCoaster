import { useEffect, useMemo, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { levelSeconds } from '@/core/gameClock'
import { getCollisionTargets, type EnemyHitEvent } from '@/combat/CollisionManager'
import { composerSceneTarget } from '@/canvas/post/composerTargets'
import { useQualityProfile } from '@/canvas/useRenderBudget'
import { HOVER_DRONE_IDS } from '@/entities/enemies/hoverDroneMotion'
import { useGameStore } from '@/store/useGameStore'
import { e2eBigScreen, isE2E } from '@/testing/e2eState'
import type { ArcTable } from '@/track/arcLength'
import { indexAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { FAIR } from '@/ui/theme'
import { mergePainted, painted } from '../../shared/paintedParts'
import {
  BIG_SCREEN, FEED_FPS, FEED_SIZE, createFeed, feedFov, feedMode, resetFeed, screenInView, stepFeed,
  type CarFrame, type DroneSample, type RiderView, type ScreenSight,
} from './bigScreen.hot'
import { LANDMARK_SITE } from './config'

/**
 * The layer the feed camera draws: the meshes named in `FEED_MESHES` and the scene's lights (the same lights as the
 * rider's view, so every material keeps its program), plus the car, which is on no other layer.
 */
const FEED_LAYER = 4
/** The track, the ground, the towers and their neon: what the drone's camera sees round the car. */
const FEED_MESHES = new Set(['track', 'track-towers', 'track-footings', 'terrain', 'city-towers', 'city-neon', 'hero-tower', 'hero-neon'])
const MAX_DRONES = 64
/** The lower third's canvas: the still card on top (256 × 128), the lower third's strip under it (256 × 32). */
const CARD = { width: 256, face: 128, strip: 32 } as const
/** The share of the screen's height the lower third covers. */
const STRIP_SHARE = CARD.strip / (CARD.face + CARD.strip)
const MODE: Record<ReturnType<typeof feedMode>, number> = { live: 0, static: 1, card: 2 }
const FONT = { display: '"Ultra", serif', body: '"Big Shoulders", sans-serif' } as const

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
  return mergePainted([
    painted(new THREE.BoxGeometry(5.6, 2.4, 9), FAIR.vermilion, [0, 2, 0]),
    painted(new THREE.BoxGeometry(5.8, 0.6, 9.2), FAIR.cream, [0, 2.6, 0]),
    painted(new THREE.BoxGeometry(5.2, 1.8, 2), FAIR.gilt, [0, 2.4, 5.2]),
    painted(new THREE.BoxGeometry(4.4, 1.6, 1.2), FAIR.tar, [0, 4, -1.6]),
    painted(new THREE.BoxGeometry(1.6, 1.8, 1.6), FAIR.tar, [-1.2, 5.4, -0.6]),
    painted(new THREE.BoxGeometry(1.6, 1.8, 1.6), FAIR.tar, [1.2, 5.4, -0.6]),
  ])
}

function drawCard(canvas: HTMLCanvasElement, score: number): void {
  const g = canvas.getContext('2d')
  if (!g) return
  const { width, face, strip } = CARD
  g.clearRect(0, 0, width, face + strip)
  // The still card: the station's ident
  g.fillStyle = FAIR.tar
  g.fillRect(0, 0, width, face)
  g.fillStyle = FAIR.vermilion
  g.fillRect(78, 26, 100, 44)
  g.fillStyle = FAIR.cream
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `400 30px ${FONT.display}`
  g.fillText('LIVE', 128, 50)
  g.font = `800 22px ${FONT.body}`
  g.fillText('NEON 7 NEWS', 128, 92)
  // The lower third: LIVE in its red box, the station, the rider's score
  const y = face + 4
  g.fillStyle = FAIR.vermilion
  g.fillRect(6, y, 44, strip - 8)
  g.fillStyle = FAIR.tar
  g.fillRect(50, y, width - 56, strip - 8)
  g.fillStyle = FAIR.cream
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  g.font = `800 17px ${FONT.body}`
  g.fillText('LIVE', 28, y + (strip - 8) / 2 + 1)
  g.textAlign = 'left'
  g.fillText('NEON 7 NEWS', 58, y + (strip - 8) / 2 + 1)
  g.textAlign = 'right'
  g.font = `400 15px ${FONT.display}`
  g.fillText(score.toLocaleString('en-US'), width - 12, y + (strip - 8) / 2 + 1)
}

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

/** The picture (the feed, static or the still card) under the lower third; scanlines; lit like a screen, no fog; its back dark. */
const fragmentShader = /* glsl */ `
uniform sampler2D feed;
uniform sampler2D card;
uniform float mode;
uniform float time;
uniform float strip;
uniform float gain;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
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
  picture *= 0.86 + 0.14 * sin(vUv.y * 108.0 * 3.14159);
  if (vUv.y < strip) {
    vec4 third = texture2D(card, vUv);
    picture = mix(picture, third.rgb, third.a);
  }
  gl_FragColor = vec4(picture * gain, 1.0);
}`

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

  const [parts] = useState(() => {
    const like = composerSceneTarget()
    // Like the composer's scene target (format, samples, depth), so the GPU's pipelines are the ones the warm-up linked (#625).
    const target = new THREE.WebGLRenderTarget(FEED_SIZE.width, FEED_SIZE.height, {
      type: like?.texture.type ?? THREE.HalfFloatType,
      format: like?.texture.format,
      depthBuffer: true,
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
      strip: { value: STRIP_SHARE },
      gain: { value: 1.25 },
    }
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide })
    const geometry = new THREE.PlaneGeometry(BIG_SCREEN.width, BIG_SCREEN.height)
    return { target, canvas, card, camera, car, material, geometry, uniforms }
  })
  const run = useMemo(() => {
    const view = { eye: new THREE.Vector3(), forward: new THREE.Vector3(), tanHalfFov: 1, aspect: 1 } satisfies RiderView
    const centre = new THREE.Vector3(LANDMARK_SITE.x + BIG_SCREEN.x, ground + BIG_SCREEN.y, LANDMARK_SITE.z + BIG_SCREEN.z)
    return {
      runId: -1,
      feed: createFeed(),
      drones: Array.from({ length: MAX_DRONES }, (): DroneSample => ({ id: '', x: 0, y: 0, z: 0 })),
      carFrame: { position: new THREE.Vector3(), forward: new THREE.Vector3() } satisfies CarFrame,
      up: new THREE.Vector3(),
      look: new THREE.Vector3(),
      view,
      centre,
      sight: { eye: view.eye, centre } satisfies ScreenSight,
      shotId: null as string | null,
      lastDraw: -Infinity,
      inView: false,
      mode: 'card' as ReturnType<typeof feedMode>,
      /** A drone films the car while the screen is in view: live on a tier that draws the feed, the card on low. */
      onAir: false,
      renders: 0,
    }
  }, [ground])

  useEffect(() => {
    const { target, card, car, material, geometry } = parts
    return () => {
      target.dispose()
      card.dispose()
      car.geometry.dispose()
      ;(car.material as THREE.Material).dispose()
      material.dispose()
      geometry.dispose()
    }
  }, [parts])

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
    const onHit = (e: unknown) => {
      const id = (e as EnemyHitEvent).id
      if (id === run.feed.droneId) run.shotId = id
    }
    eventBus.on('enemy:hit', onHit)
    if (isE2E) {
      e2eBigScreen.read = () => ({
        droneId: run.feed.droneId, mode: run.mode, onAir: run.onAir, inView: run.inView, renders: run.renders, cuts: run.feed.cuts, kills: run.feed.kills,
      })
    }
    return () => {
      eventBus.off('enemy:hit', onHit)
      e2eBigScreen.read = null
    }
  }, [run])

  useFrame((state) => {
    const { phase, runId } = useGameStore.getState()
    const { feed, drones, carFrame, view, centre } = run
    if (runId !== run.runId) {
      run.runId = runId
      resetFeed(feed)
      run.shotId = null
      run.renders = 0
    }
    parts.uniforms.time.value = state.clock.elapsedTime
    // Paused, or before and after the run: the screen holds what it shows
    if (phase !== 'playing') return
    const now = levelSeconds()

    // The car on the rails where the ride is now
    const i = indexAtT(track, rideProgress())
    const a = Math.max(0, i - 1)
    const b = Math.min(track.count - 1, i + 1)
    carFrame.position.set(track.x[i], track.y[i], track.z[i])
    carFrame.forward.set(track.x[b] - track.x[a], track.y[b] - track.y[a], track.z[b] - track.z[a]).normalize()
    const ups = track.ups
    if (ups) run.up.set(ups.x[i], ups.y[i], ups.z[i])
    else run.up.set(0, 1, 0)

    let count = 0
    const targets = getCollisionTargets()
    for (let k = 0; k < targets.length && count < MAX_DRONES; k++) {
      const t = targets[k]
      if (!HOVER_DRONE_IDS.has(t.id)) continue
      const p = t.getPosition()
      const d = drones[count++]
      d.id = t.id
      d.x = p.x
      d.y = p.y
      d.z = p.z
    }

    const cam = state.camera as THREE.PerspectiveCamera
    view.eye.copy(cam.position)
    cam.getWorldDirection(view.forward)
    view.tanHalfFov = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))
    view.aspect = cam.aspect
    const inView = screenInView(view, centre, BIG_SCREEN.normal, BIG_SCREEN.width, BIG_SCREEN.height)
    const on = stepFeed(feed, now, carFrame, drones, count, run.shotId, inView ? run.sight : null, view)
    run.shotId = null
    const mode = feedMode(feed, now, liveScreen && inView && on >= 0)
    run.mode = mode
    run.onAir = feedMode(feed, now, inView && on >= 0) === 'live'
    parts.uniforms.mode.value = MODE[mode]

    if (inView && !run.inView) {
      // Coming into view: put the feed's meshes on its layer (anything remounted since) and draw at once
      scene.traverse(onFeedLayer)
      run.lastDraw = -Infinity
    }
    run.inView = inView
    const elapsed = state.clock.elapsedTime
    if (mode === 'live' && elapsed - run.lastDraw >= 1 / FEED_FPS) {
      run.lastDraw = elapsed
      const { camera, car, target } = parts
      const drone = drones[on]
      car.position.copy(carFrame.position)
      car.up.copy(run.up)
      car.lookAt(run.look.copy(carFrame.position).add(carFrame.forward))
      car.updateMatrixWorld()
      camera.position.set(drone.x, drone.y, drone.z)
      camera.up.copy(run.up)
      camera.lookAt(run.look.copy(carFrame.position).addScaledVector(run.up, 3))
      const fov = feedFov(drone, carFrame.position)
      if (fov !== camera.fov) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
      const prev = gl.getRenderTarget()
      const autoClear = gl.autoClear
      gl.autoClear = true
      gl.setRenderTarget(target)
      gl.render(scene, camera)
      gl.setRenderTarget(prev)
      gl.autoClear = autoClear
      run.renders += 1
    }
  })

  return (
    <>
      <mesh
        geometry={parts.geometry}
        material={parts.material}
        position={[run.centre.x, run.centre.y, run.centre.z]}
        rotation-y={BIG_SCREEN.yaw}
      />
      <primitive object={parts.car} />
    </>
  )
}
