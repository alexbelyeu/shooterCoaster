import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import { eventBus } from '@/core/EventBus'
import { sfx } from '@/audio/sfx'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { DARKNESS } from '@/track/darkSection.hot'
import type { BiomeFeaturesProps } from '@/levels/environments/shared/types'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { createWaterfallMaterial } from '@/levels/environments/shared/waterfall'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import { CLOUD_HOLE, CLOUD_TIME, NIGHT_CLOUD } from './cloudSea'
import { holeRadius, partingTimes } from './cloudParting'
import FallSpray from './FallSpray'
import GroundBelow from './GroundBelow'
import { SKY_LEVEL_TRACK } from './skyLevel'
import { AIRSHIP, CLOUD, HARBOUR, LIGHTHOUSE, MAST } from './config'
import { airshipGeometry, fallGeometry, harbourGeometry, islandGeometry, lampGeometry, LAMP_ROOM_Y } from './skyGeometry'
import { skyLayout } from './skyLayout'

/** The airship's sway at its mooring: radians of yaw and units of bob, and how fast (radians a game second). */
const MOORING = { yaw: 0.12, bob: 6, rate: 0.35 } as const
/**
 * The whiteout's veil (#1175): a white sphere this far round the camera, as opaque as the cloud deck's dark section is deep
 * (`DARKNESS`), over the sky dome, which no fog reaches, and everything past the white fog.
 */
const VEIL_RADIUS = 150
/** The waterfalls by day and under the moon (#1296): unlit, so the night's are painted darker and bluer. */
const FALL_LOOK = {
  day: { deep: [0.62, 0.78, 0.88], foam: [1, 1, 1] },
  night: { deep: [0.12, 0.18, 0.3], foam: [0.42, 0.48, 0.62] },
} as const
/** The lighthouse lamp's halo at night (world units across), its slow pulse as the lens turns. */
const BEACON = { size: 260, pulse: 0.9 } as const
/** The camera's jolt as the cloud sea tears open (#1400), and how long it shakes. */
const TEAR_TRAUMA = 0.6
const TEAR_TRAUMA_MS = 1800

/**
 * Sky Harbour's landmarks (#1172): the floating islands (one draw), their loose rocks (one), the waterfalls pouring off
 * their edges into the cloud sea (one), Harbour Island's lighthouse and mooring mast (one), the lamp (one) and the
 * airship swaying at the mast (one), the whiteout's veil in the cloud deck (one, only there), the waterfall near miss's
 * spray on the lens (one, only there: `FallSpray`); and the cloud sea's drift (`CLOUD_TIME`). At night (#1296) the cloud
 * sea, the falls and the veil take the moon's colours and the lighthouse burns with a halo (one more draw). From the
 * jump's landing the clouds part (#1400, `cloudParting.ts`): the hole's radius follows the ride (`CLOUD_HOLE`), the
 * world below shows through it (`GroundBelow`, one more draw, only then), and the tear roars and shakes the camera.
 */
export default function SkyFeatures({ track, atmosphere }: BiomeFeaturesProps) {
  const night = (atmosphere.lampGlow ?? 0) > 0
  const layout = useMemo(() => skyLayout(track), [track])
  const parting = useMemo(() => partingTimes(SKY_LEVEL_TRACK, track), [track])
  const assets = useMemo(() => ({
    island: islandGeometry(),
    rock: new THREE.DodecahedronGeometry(1, 0),
    fall: fallGeometry(),
    harbour: harbourGeometry(),
    lamp: lampGeometry(),
    airship: airshipGeometry(),
    propMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }),
    rockMat: new THREE.MeshStandardMaterial({ color: 0x9a7f6e, roughness: 0.9, flatShading: true }),
    lampMat: new THREE.MeshBasicMaterial({ color: 0xfff1c0, toneMapped: false }),
    veil: new THREE.SphereGeometry(VEIL_RADIUS, 16, 8),
    veilMat: new THREE.MeshBasicMaterial({ color: night ? NIGHT_CLOUD.lit : CLOUD.lit, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false }),
    fallMat: createWaterfallMaterial({ ...FALL_LOOK[night ? 'night' : 'day'], streaks: 12, spray: true }),
  }), [night])
  const beacon = useMemo(() => {
    if (!night) return null
    const map = buildDotTexture()
    return {
      map,
      point: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([LIGHTHOUSE.x, LAMP_ROOM_Y, LIGHTHOUSE.z], 3)),
      material: new THREE.PointsMaterial({ map, color: 0xffc070, size: BEACON.size, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }),
    }
  }, [night])
  useEffect(() => () => {
    if (beacon) for (const a of Object.values(beacon)) a.dispose()
  }, [beacon])
  useEffect(() => () => {
    for (const a of Object.values(assets)) a.dispose()
  }, [assets])

  const islands = useMemo(() => layout.islands.map((i) => yawScaleMatrix({ x: i.x, y: i.top, z: i.z }, i.yaw, i.radius)), [layout])
  const rocks = useMemo(() => layout.rocks.map((r) => yawScaleMatrix(r, r.yaw, r.size)), [layout])
  const falls = useMemo(() => layout.falls.map((f) => new THREE.Matrix4().compose(
    new THREE.Vector3(f.x, f.top, f.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.yaw),
    new THREE.Vector3(f.width, f.length, 1),
  )), [layout])

  const airshipRef = useRef<THREE.Mesh>(null)
  const veilRef = useRef<THREE.Mesh>(null)
  const groundRef = useRef<THREE.Mesh>(null)
  const torn = useRef(false)
  useEffect(() => {
    const testApi = window.__SC_TEST__
    if (testApi) testApi.cloudHole = { radius: 0, tear: parting.tear, full: parting.full }
    return () => {
      CLOUD_HOLE.value = 0
      const api = window.__SC_TEST__
      if (api) api.cloudHole = null
    }
  }, [parting])
  useFrame(({ camera }) => {
    const t = gameTime()
    CLOUD_TIME.value = t
    const radius = holeRadius(parting, rideProgress())
    CLOUD_HOLE.value = radius
    if (groundRef.current) groundRef.current.visible = radius > 0
    if (radius > 0 && !torn.current) {
      eventBus.emit(CAMERA_TRAUMA_EVENT, TEAR_TRAUMA, TEAR_TRAUMA_MS)
      sfx().cloudTear()
    }
    torn.current = radius > 0
    const report = window.__SC_TEST__?.cloudHole
    if (report) report.radius = radius
    if (beacon) beacon.material.opacity = 0.75 + 0.25 * Math.sin(t * BEACON.pulse)
    assets.fallMat.uniforms.uTime.value = t
    const ship = airshipRef.current
    if (ship) {
      ship.rotation.y = AIRSHIP.yaw + Math.sin(t * MOORING.rate) * MOORING.yaw
      ship.position.y = HARBOUR.top + MAST.height - AIRSHIP.radius * 0.2 + Math.sin(t * MOORING.rate * 1.7) * MOORING.bob
    }
    const veil = veilRef.current
    if (veil) {
      veil.visible = DARKNESS.value > 0
      veil.position.copy(camera.position)
      assets.veilMat.opacity = DARKNESS.value
    }
  })

  return (
    <>
      <StaticInstances matrices={islands} geometry={assets.island} material={assets.propMat} />
      <StaticInstances matrices={rocks} geometry={assets.rock} material={assets.rockMat} />
      <StaticInstances matrices={falls} geometry={assets.fall} material={assets.fallMat} />
      <mesh geometry={assets.harbour} material={assets.propMat} />
      <mesh geometry={assets.lamp} material={assets.lampMat} />
      {beacon && <points geometry={beacon.point} material={beacon.material} />}
      <mesh
        ref={airshipRef}
        geometry={assets.airship}
        material={assets.propMat}
        position={[MAST.x, HARBOUR.top + MAST.height, MAST.z]}
        rotation={[0, AIRSHIP.yaw, 0]}
      />
      <mesh ref={veilRef} geometry={assets.veil} material={assets.veilMat} visible={false} frustumCulled={false} renderOrder={10} />
      <FallSpray fall={layout.falls[0]} />
      <GroundBelow ref={groundRef} night={night} />
    </>
  )
}
