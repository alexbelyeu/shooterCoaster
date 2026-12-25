import { type ComponentType, Suspense, lazy, startTransition, useRef, useMemo, useState, useEffect, useLayoutEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import FerrisWheel from '@/levels/environments/FerrisWheel'
import Carousel from '@/levels/environments/Carousel'
import { BLEND_S, beatLockedRate, blendPose, titleCameraPose, titleShotS, type TitleCameraMode, type Vec3 } from './titleCamera.hot'
import { CROSSING_LOOP, createTitleRide, type TitleRide } from './titleCoaster'
import TitleCoaster, { type CoasterLivery, type TitleClock } from './TitleCoaster'
import TitlePark from './TitlePark'
import TitleHorizon from './TitleHorizon'
import { CAMERA_FAR, GOLDEN_HOUR, HORIZON_FOG, NIGHTFALL } from './titleHorizon'
import { todaysDressing } from './fairCalendar'
import { AERIAL_OFF, setAerialFog } from '@/levels/environments/shared/aerialFog'
import TitleRides, { createTitleWaterMaterial } from './TitleRides'
import { CAROUSELS, FERRIS_WHEEL, clearOfCrossing } from './titlePark'
import { consumeClickSwallow, isTitleAttract } from './titleAttract'
import TitleSparkles from './TitleSparkles'
import { useSceneCamera } from './useSceneCamera'
import { audioNow } from '@/audio/AudioEngine'
import { titleBeatGrid } from '@/audio/titleMusic'
import { nextRunLevel, useGameStore } from '@/store/useGameStore'
import { loadLevelScene } from './loadLevelScene'
import { keepPrograms } from './keepPrograms'
import { isUiTarget } from '@/input/pointerInput'
import { markStartup } from '@/core/startupMarks'
import { usePrefersReducedMotion } from '@/ui/reducedMotion'
import { e2eTitleTime } from '@/testing/e2eState'

/** The campaign's ending turns the park to night (#2464); its opener has the level core in hand, so this can't fail to load. */
const EndingNight = lazy(() => loadLevelScene().then((core) => core.loadEndingNight()))
const TitleFireworks = lazy<ComponentType>(() =>
  loadLevelScene().then(({ loadWorld, forgetWorldFailures }) =>
    loadWorld('themePark').then(
      (world) => ({ default: world.TitleFireworks! }),
      () => {
        // So PLAY asks for the chunk again.
        forgetWorldFailures()
        return { default: () => null }
      },
    ),
  ),
)

const BALLOON_DRIFT_RAD_S = 0.04
const CROSSING_LIVERY: CoasterLivery = { rail: [0.92, 0.95, 1], spine: [0.15, 0.55, 1], body: '#2f6fd6', seat: '#1d4a9a' }
const BALLOON_COLORS: readonly string[] = ['#ff4444', '#ff8800', '#ffcc00', '#44cc44', '#4488ff', '#ff44ff', '#ffffff', '#cc33ff', '#ff6688', '#44dddd']

/** Caps the first frames' camera step: their shader compiles (seconds on a phone) must not jump the fly-by off the poster's still. */
const FIRST_FRAMES = 5
const FIRST_FRAME_STEP_S = 0.1

/** Fly-by camera over `titleCamera.hot.ts`'s menu or attract sequence, blending when the mode changes; advances `clock`. */
function FlyByCamera({ ride, clock }: { ride: TitleRide; clock: TitleClock }) {
  const camRef = useRef<THREE.PerspectiveCamera>(null)
  const frames = useRef(0)
  const st = useRef({ menu: 0, attract: 0, mode: 'menu' as TitleCameraMode, switchedAt: -Infinity }).current
  const pos = useRef<Vec3>([0, 0, 0]).current
  const target = useRef<Vec3>([0, 0, 0]).current
  const toPos = useRef<Vec3>([0, 0, 0]).current
  const toTarget = useRef<Vec3>([0, 0, 0]).current
  const ctx = useMemo(() => ({ ride, rideTime: 0 }), [ride])

  useFrame((_, delta) => {
    const cam = camRef.current
    if (!cam) return
    markStartup('titleFrame')
    const step = ++frames.current <= FIRST_FRAMES ? Math.min(delta, FIRST_FRAME_STEP_S) : delta
    const held = e2eTitleTime()
    if (held !== null) {
      clock.scene = ctx.rideTime = held
      titleCameraPose(held, ctx, pos, target, isTitleAttract() ? 'attract' : 'menu')
    } else {
      clock.scene += step
      ctx.rideTime = clock.scene
      const mode: TitleCameraMode = isTitleAttract() ? 'attract' : 'menu'
      if (mode !== st.mode) {
        // Switching mid-blend keeps the pose continuous: pick the blend up where it stands.
        const since = clock.scene - st.switchedAt
        st.switchedAt = since < BLEND_S ? clock.scene - (BLEND_S - since) : clock.scene
        st.mode = mode
        if (mode === 'attract') st.attract = 0
      }
      const grid = titleBeatGrid()
      const rate = beatLockedRate(st[mode], titleShotS(mode), grid, grid ? audioNow() : 0)
      st[mode] += step * rate
      const sinceSwitch = clock.scene - st.switchedAt
      if (sinceSwitch < BLEND_S) {
        const from: TitleCameraMode = mode === 'menu' ? 'attract' : 'menu'
        titleCameraPose(st[from], ctx, pos, target, from)
        titleCameraPose(st[mode], ctx, toPos, toTarget, mode)
        blendPose(pos, target, toPos, toTarget, sinceSwitch / BLEND_S)
      } else {
        titleCameraPose(st[mode], ctx, pos, target, mode)
      }
    }
    cam.position.set(pos[0], pos[1], pos[2])
    cam.lookAt(target[0], target[1], target[2])
  })

  useSceneCamera(camRef)
  return <perspectiveCamera ref={camRef} fov={55} near={1} far={CAMERA_FAR} />
}

/** A popped balloon's sparks: small spheres that fly out, fall and shrink away before `Balloons` drops them. */
function PopBurst({ position, color }: { position: THREE.Vector3; color: string }) {
  const groupRef = useRef<THREE.Group>(null)
  const elapsed = useRef(0)
  const [velocities] = useState(() => {
    // eslint-disable-next-line sc/no-math-random -- cosmetic: a pop's spark directions
    const jitter = Math.random
    return Array.from({ length: 8 }, () => new THREE.Vector3((jitter() - 0.5) * 40, jitter() * 30 + 10, (jitter() - 0.5) * 40))
  })

  useFrame((_, delta) => {
    elapsed.current += delta
    for (let i = 0; i < velocities.length; i++) {
      const spark = groupRef.current!.children[i]
      spark.position.addScaledVector(velocities[i], delta)
      velocities[i].y -= 60 * delta // gravity
      spark.scale.setScalar(Math.max(0, 1 - elapsed.current / 0.6))
    }
  })

  return (
    <group ref={groupRef} position={position}>
      {velocities.map((_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.8, 6, 6]} />
          <meshStandardMaterial color={color} />
        </mesh>
      ))}
    </group>
  )
}

function ShootableBalloon({
  position,
  color,
  onPop,
}: {
  position: [number, number, number]
  color: string
  onPop: (worldPos: THREE.Vector3, color: string) => void
}) {
  const groupRef = useRef<THREE.Group>(null)
  const bobRef = useRef<THREE.Group>(null)
  const [alive, setAlive] = useState(true)
  const [fullyGone, setFullyGone] = useState(false)

  useFrame(({ clock }, delta) => {
    const bob = bobRef.current
    if (bob) {
      // Each bobs out of step with the others, by where it hangs.
      const t = (position[0] * 7 + position[2] + clock.elapsedTime) * 0.375
      bob.position.y = 2 * Math.sin(t)
      bob.rotation.set(0.0375 * Math.cos(t), 0.0375 * Math.sin(t), 0.015 * Math.sin(t))
    }
    const group = groupRef.current
    if (!alive && group) {
      group.scale.setScalar(Math.max(0, group.scale.x - delta * 8))
      if (group.scale.x === 0) setFullyGone(true)
    }
  })

  function handleClick(e: THREE.Event & { stopPropagation: () => void }) {
    if (!alive) return
    e.stopPropagation()
    setAlive(false)
    onPop(groupRef.current!.getWorldPosition(new THREE.Vector3()), color)
  }

  if (fullyGone) return null

  return (
    <group ref={bobRef}>
      <group ref={groupRef} position={position} onClick={handleClick}>
        {/* Balloon body — larger hitbox sphere */}
        <mesh>
          <sphereGeometry args={[3, 10, 8]} />
          <meshStandardMaterial color={color} roughness={0.2} metalness={0.1} />
        </mesh>
        {/* Knot */}
        <mesh position={[0, -3.2, 0]}>
          <coneGeometry args={[0.8, 2, 6]} />
          <meshStandardMaterial color={color} />
        </mesh>
        {/* String */}
        <mesh position={[0, -8, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 8, 4]} />
          <meshStandardMaterial color="#999999" />
        </mesh>
      </group>
    </group>
  )
}

function Balloons({ colors }: { colors: readonly string[] }) {
  const balloonData = useMemo(() => {
    const rng = createRng(101)
    const items: { pos: [number, number, number]; color: string }[] = []
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2 + 0.5
      const r = 40 + (i % 4) * 25
      items.push({
        pos: [Math.cos(angle) * r, 45 + rng() * 20, Math.sin(angle) * r],
        color: colors[i % colors.length],
      })
    }
    return items
  }, [colors])

  const [pops, setPops] = useState<{ id: number; pos: THREE.Vector3; color: string }[]>([])
  const popId = useRef(0)

  function handlePop(pos: THREE.Vector3, color: string) {
    const id = popId.current++
    // Next frame, so the click frame stays light. Left to run if the title goes first: React ignores a set after the unmount.
    requestAnimationFrame(() => {
      setPops((prev) => [...prev, { id, pos, color }])
      setTimeout(() => setPops((prev) => prev.filter((p) => p.id !== id)), 700)
    })
  }

  // Bursts stay outside the drift, where the balloon popped.
  const driftRef = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    if (driftRef.current) driftRef.current.rotation.y += BALLOON_DRIFT_RAD_S * delta
  })

  return (
    <group>
      <group ref={driftRef}>
        {balloonData.map((b, i) => (
          <ShootableBalloon key={i} position={b.pos} color={b.color} onPop={handlePop} />
        ))}
      </group>
      {pops.map((p) => (
        <PopBurst key={p.id} position={p.pos} color={p.color} />
      ))}
    </group>
  )
}

/** Raycasts window clicks into the R3F scene for title-screen balloon popping */
function TitleClickRaycaster() {
  const { camera, scene, size } = useThree()
  const raycaster = useMemo(() => new THREE.Raycaster(), [])
  const ndc = useMemo(() => new THREE.Vector2(), [])

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      // The tap that ended attract mode only brings the menu back: not PLAY, not a balloon.
      if (consumeClickSwallow()) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      // A click on a button or a dialog (Settings over the title) is the UI's; stopping it here would swallow it.
      if (isUiTarget(e.target) || (e.target instanceof Element && e.target.closest('[role="dialog"]'))) return
      ndc.set(
        (e.clientX / size.width) * 2 - 1,
        -(e.clientY / size.height) * 2 + 1,
      )
      raycaster.setFromCamera(ndc, camera)
      const [hit] = raycaster.intersectObjects(scene.children, true)
      for (let obj: THREE.Object3D | null = hit?.object ?? null; obj; obj = obj.parent) {
        const onHit = (obj as { __r3f?: { handlers?: { onClick?: (e: unknown) => void } } }).__r3f?.handlers?.onClick
        if (onHit) {
          e.preventDefault()
          e.stopPropagation()
          onHit({ stopPropagation() {} })
          break
        }
      }
    }
    window.addEventListener('click', onClick, { capture: true })
    return () => window.removeEventListener('click', onClick, { capture: true })
  }, [camera, scene, size, raycaster, ndc])

  return null
}

/** Living theme-park panorama for the title screen */
export default function TitleScene() {
  const ride = useMemo(() => createTitleRide(), [])
  const crossingRide = useMemo(() => createTitleRide(CROSSING_LOOP), [])
  const clock = useRef<TitleClock>({ scene: 0 }).current
  const [dressing] = useState(todaysDressing)
  const light = dressing?.night ? NIGHTFALL : GOLDEN_HOUR
  const reduced = usePrefersReducedMotion()
  // Only once the shared programs are built, so the title's start doesn't pay for the show.
  const [showReady, setShowReady] = useState(false)
  const water = useMemo(() => {
    const material = createTitleWaterMaterial()
    if (light === NIGHTFALL) {
      material.uniforms.uSky.value.set(light.sky.horizon)
      material.uniforms.uDeep.value.set(light.sky.dusk)
    }
    return material
  }, [light])
  // In a transition, so the scene on screen keeps drawing while the night loads.
  const ending = useGameStore((s) => s.ending !== null)
  const [night, setNight] = useState(ending)
  useEffect(() => startTransition(() => setNight(ending)), [ending])
  useEffect(() => () => water.dispose(), [water])
  // The programs every world shares, for the level PLAY starts: built while the player looks at the title (#2558).
  const gl = useThree((s) => s.gl)
  // In a layout effect: its cleanup runs before the title's materials are disposed.
  useLayoutEffect(() => () => keepPrograms(gl), [gl])
  useEffect(() => {
    let left = false
    let cancel = () => {}
    loadLevelScene().then(
      ({ buildSharedPrograms }) => {
        if (!left) cancel = buildSharedPrograms(gl, nextRunLevel(useGameStore.getState()), () => {
          markStartup('sharedPrograms')
          if (dressing?.fireworks) setShowReady(true)
        })
      },
      () => {}, // A failed chunk is reported where the run needs it (`staleReload.ts`).
    )
    return () => {
      left = true
      cancel()
    }
  }, [gl, dressing])
  // The title keeps its flat horizon fog (no aerial tint, #836): the poster's still is drawn from this scene
  useEffect(() => setAerialFog(AERIAL_OFF), [])
  useFrame(() => {
    water.uniforms.uTime.value = clock.scene
  })

  return (
    <>
      <FlyByCamera ride={ride} clock={clock} />

      {night ? (
        <EndingNight water={water} />
      ) : (
        <>
          <fog attach="fog" args={[light.sky.horizon, HORIZON_FOG.near, HORIZON_FOG.far]} />
          <hemisphereLight {...light.hemi} />
          <directionalLight position={[-20, 45, -100]} {...light.key} />
          {showReady && !reduced && (
            <Suspense fallback={null}>
              <TitleFireworks />
            </Suspense>
          )}
        </>
      )}

      {/* Dark, but in every program's key: with a level's own three kinds of light, the title's programs are level 1's (#2558) */}
      <pointLight intensity={0} />

      {/* Ground, paths, midway, crowds, trees and the lake; wide enough that the chase shots never see the ground's edge */}
      <TitlePark water={water} dressing={dressing} />
      {/* The sky, and past the park: hills to the horizon, more rides, a town, their lights */}
      <TitleHorizon sky={!night} light={light} />

      {/* Rides */}
      {/* The coaster runs under the wheel's rim, outside its legs (titleCoaster.test.ts). */}
      <FerrisWheel position={[FERRIS_WHEEL.x, 0, FERRIS_WHEEL.z]} radius={FERRIS_WHEEL.radius} lampGlow={light.wheelGlow} />
      {CAROUSELS.map((c) => (
        <Carousel key={c.x} position={[c.x, 0, c.z]} radius={c.radius} lampGlow={light.carouselGlow} />
      ))}
      <TitleRides clock={clock} water={water} />

      <TitleCoaster ride={ride} clock={clock} keepColumn={clearOfCrossing} />
      <TitleCoaster ride={crossingRide} clock={clock} livery={CROSSING_LIVERY} name="title-crossing" />

      {/* Decorations */}
      <Balloons colors={dressing?.colors ?? BALLOON_COLORS} />

      <TitleSparkles />

      {/* Click-to-pop raycaster */}
      <TitleClickRaycaster />
    </>
  )
}
