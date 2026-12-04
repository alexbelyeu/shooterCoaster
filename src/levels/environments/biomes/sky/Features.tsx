import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import { DARKNESS } from '@/track/darkSection.hot'
import type { BiomeFeaturesProps } from '@/levels/environments/shared/types'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { createWaterfallMaterial } from '@/levels/environments/shared/waterfall'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import { CLOUD_TIME, NIGHT_CLOUD } from './cloudSea'
import FallSpray from './FallSpray'
import WindTells from './WindTells'
import { createFlagSwing, withFlagSwing } from './flagSwing'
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

/**
 * Sky Harbour's landmarks (#1172): the floating islands (one draw), their loose rocks (one), the waterfalls pouring off
 * their edges into the cloud sea (one), Harbour Island's lighthouse and mooring mast (one), the lamp (one) and the
 * airship swaying at the mast (one), the whiteout's veil in the cloud deck (one, only there), the waterfall near miss's
 * spray on the lens (one, only there: `FallSpray`) and the crosswind's streamers (one, only in a gust: `WindTells`, #1468;
 * the harbour's windsocks swing in its own draw, `flagSwing.ts`); and the cloud sea's drift (`CLOUD_TIME`). At night (#1296) the cloud sea, the falls and the veil
 * take the moon's colours and the lighthouse burns with a halo (one more draw).
 */
export default function SkyFeatures({ track, atmosphere }: BiomeFeaturesProps) {
  const night = (atmosphere.lampGlow ?? 0) > 0
  const layout = useMemo(() => skyLayout(track), [track])
  const swing = useMemo(createFlagSwing, [])
  const assets = useMemo(() => ({
    island: islandGeometry(),
    rock: new THREE.DodecahedronGeometry(1, 0),
    fall: fallGeometry(),
    harbour: harbourGeometry(),
    lamp: lampGeometry(),
    airship: airshipGeometry(),
    propMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }),
    // The harbour's own, double-sided for the windsocks' open cones, swinging their cloth (#1468)
    harbourMat: withFlagSwing(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true, side: THREE.DoubleSide }), swing),
    rockMat: new THREE.MeshStandardMaterial({ color: 0x9a7f6e, roughness: 0.9, flatShading: true }),
    lampMat: new THREE.MeshBasicMaterial({ color: 0xfff1c0, toneMapped: false }),
    veil: new THREE.SphereGeometry(VEIL_RADIUS, 16, 8),
    veilMat: new THREE.MeshBasicMaterial({ color: night ? NIGHT_CLOUD.lit : CLOUD.lit, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false }),
    fallMat: createWaterfallMaterial({ ...FALL_LOOK[night ? 'night' : 'day'], streaks: 12, spray: true }),
  }), [night, swing])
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
  useFrame(({ camera }) => {
    const t = gameTime()
    CLOUD_TIME.value = t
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
      <mesh geometry={assets.harbour} material={assets.harbourMat} />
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
      <WindTells swing={swing} />
    </>
  )
}
