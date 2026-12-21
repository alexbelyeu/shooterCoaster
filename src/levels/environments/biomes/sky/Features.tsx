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
import { createIslandTurfMaterial } from '@/levels/environments/shared/lawn'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { CLOUD_TIME } from './cloudSea'
import FallSpray from './FallSpray'
import WindTells from './WindTells'
import { createFlagSwing, withFlagSwing } from './flagSwing'
import { LIGHTHOUSE } from './config'
import Moorings from './Moorings'
import { airshipGeometry, fallGeometry, harbourGeometry, islandGeometry, islandMaterial, islandsGeometry, lampGeometry, LAMP_ROOM_Y, turfGeometry } from './skyGeometry'
import { carriedIslands, skyLayout, type Island } from './skyLayout'
import { carriesVersion, islandTaken, setCarriedIslands } from './islandCarries'
import { skyDressing } from './skyDressing'
import { skyDressingGeometry } from './skyDressingGeometry'
import { skyTurf } from './islandTurf'
import { lightningAt } from './stormLightning'
import { createStormVeilMaterial, STORM_VEIL_RADIUS } from './stormVeil'

/** The waterfalls by day and under the moon (#1296): unlit, so the night's are painted darker and bluer. */
const FALL_LOOK = {
  day: { deep: [0.62, 0.78, 0.88], foam: [1, 1, 1] },
  night: { deep: [0.12, 0.18, 0.3], foam: [0.42, 0.48, 0.62] },
} as const
/** How far a lightning strike at full lifts the storm's light (`DARKNESS.lightning`). */
const STORM_LIFT = 2.5
/** The lighthouse lamp's halo at night (world units across), its slow pulse as the lens turns. */
const BEACON = { size: 260, pulse: 0.9 } as const
/** A carried-off island's instance (#1531): scaled to nothing. */
const GONE = new THREE.Matrix4().makeScale(0, 0, 0)
const islandMatrix = (i: Island) => yawScaleMatrix({ x: i.x, y: i.top, z: i.z }, i.yaw, i.radius)

/**
 * Sky Harbour's landmarks (#1172): the floating islands, each on its own rock keel (one draw, `islandKeel.ts`, #2078) and their hills of turf (one, `islandTurf.ts`, #1839), their loose rocks (one), what stands on them and hangs
 * off them (one: buildings, docks, rigging, terraces, roots, airships at anchor, `skyDressing.ts`, #1754), the waterfalls pouring off
 * their edges into the cloud sea (one), Harbour Island's lighthouse and mooring mast (one), the lamp (one) and the
 * airship at the mast (one, moored; on a run with Slip the Moorings the mechanic draws it, with its lines, shackles and cargo crates: `Moorings`), the storm's clouds in the cloud deck (one, only there, `stormVeil.ts`, #2100: its lightning, `stormLightning.ts`, lights them and the scene), the waterfall near miss's
 * spray on the lens (one, only there: `FallSpray`) and the crosswind's streamers (one, only in a gust: `WindTells`, #1468;
 * the harbour's windsocks swing in its own draw, `flagSwing.ts`); and the cloud sea's drift (`CLOUD_TIME`). At night (#1296) the cloud
 * sea and the falls take the moon's colours and the lighthouse burns with a halo (one more draw). The clouds
 * part on a level with that mechanic (#1400, `PartingClouds`), which tears the hole in the cloud sea's shader.
 * The small islands nearest the finale's breakable spans (`breakableSpans`, #1531) are drawn apart (one more draw, on a level
 * with them), each until the Kite Fortress carries it off (`islandCarries.ts`).
 */
export default function SkyFeatures({ track, atmosphere, breakableSpans, mechanics }: BiomeFeaturesProps) {
  const night = (atmosphere.lampGlow ?? 0) > 0
  const layout = useMemo(() => skyLayout(track), [track])
  const carried = useMemo(() => carriedIslands(layout, track, breakableSpans ?? []), [layout, track, breakableSpans])
  useEffect(() => {
    setCarriedIslands(carried.map((n) => layout.islands[n]))
    return () => setCarriedIslands([])
  }, [layout, carried])
  const swing = useMemo(createFlagSwing, [])
  const assets = useMemo(() => ({
    island: islandGeometry(),
    rock: new THREE.DodecahedronGeometry(1, 0),
    fall: fallGeometry(),
    harbour: harbourGeometry(),
    lamp: lampGeometry(),
    airship: airshipGeometry(),
    propMat: islandMaterial(),
    turfMat: createIslandTurfMaterial(),
    // The harbour's own, double-sided for the windsocks' open cones, swinging their cloth (#1468)
    harbourMat: withFlagSwing(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true, side: THREE.DoubleSide }), swing),
    rockMat: new THREE.MeshStandardMaterial({ color: 0x9a7f6e, roughness: 0.9, flatShading: true }),
    lampMat: new THREE.MeshBasicMaterial({ color: 0xfff1c0, toneMapped: false }),
    veil: new THREE.SphereGeometry(STORM_VEIL_RADIUS, 32, 16),
    veilMat: createStormVeilMaterial(),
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
  const dressed = useMemo(() => skyDressing(layout, track, carried), [layout, track, carried])
  const dressing = useMemo(() => skyDressingGeometry(dressed), [dressed])
  useEffect(() => () => dressing.dispose(), [dressing])
  const turf = useMemo(() => turfGeometry(skyTurf(layout, dressed, buildTrackIndex(track), carried)), [layout, dressed, track, carried])
  useEffect(() => () => turf.dispose(), [turf])

  const islands = useMemo(() => islandsGeometry(layout.islands.flatMap((isle, n) => (carried.includes(n) ? [] : [{ matrix: islandMatrix(isle), seed: n }]))), [layout, carried])
  useEffect(() => () => islands.dispose(), [islands])
  const carriedMatrices = useMemo(() => carried.map((n) => islandMatrix(layout.islands[n])), [layout, carried])
  const carriedRef = useRef<THREE.InstancedMesh | null>(null)
  const carriedDrawn = useRef(-1)
  const rocks = useMemo(() => layout.rocks.map((r) => yawScaleMatrix(r, r.yaw, r.size)), [layout])
  const falls = useMemo(() => layout.falls.filter((f) => !carried.includes(f.isle)).map((f) => new THREE.Matrix4().compose(
    new THREE.Vector3(f.x, f.top, f.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.yaw),
    new THREE.Vector3(f.width, f.length, 1),
  )), [layout, carried])

  const veilRef = useRef<THREE.Mesh>(null)
  const strike = useMemo(() => ({ level: 0, bearing: 0 }), [])
  useFrame(({ camera, scene }) => {
    const t = gameTime()
    CLOUD_TIME.value = t
    const carriedMesh = carriedRef.current
    if (carriedMesh && carriedDrawn.current !== carriesVersion()) {
      carriedDrawn.current = carriesVersion()
      for (let n = 0; n < carriedMatrices.length; n++) carriedMesh.setMatrixAt(n, islandTaken(n) ? GONE : carriedMatrices[n])
      carriedMesh.instanceMatrix.needsUpdate = true
    }
    if (beacon) beacon.material.opacity = 0.75 + 0.25 * Math.sin(t * BEACON.pulse)
    assets.fallMat.uniforms.uTime.value = t
    const veil = veilRef.current
    const depth = DARKNESS.value
    DARKNESS.lightning = depth > 0 ? STORM_LIFT * depth * lightningAt(t, strike).level : 0
    if (veil) {
      veil.visible = depth > 0
      veil.position.copy(camera.position)
      const u = assets.veilMat.uniforms
      u.uBolt.value = DARKNESS.lightning
      u.uBearing.value = strike.bearing
      if (scene.fog) u.uFog.value.copy(scene.fog.color)
    }
  })

  return (
    <>
      <mesh geometry={islands} material={assets.propMat} />
      <mesh geometry={turf} material={assets.turfMat} />
      {carried.length > 0 && (
        <instancedMesh
          ref={(mesh) => {
            // A new mesh (night's assets) starts with every island at the origin: lay them out on the next frame
            carriedRef.current = mesh
            carriedDrawn.current = -1
          }}
          args={[assets.island, assets.propMat, carried.length]}
          frustumCulled={false}
        />
      )}
      <StaticInstances matrices={rocks} geometry={assets.rock} material={assets.rockMat} />
      <mesh geometry={dressing} material={assets.propMat} />
      <StaticInstances matrices={falls} geometry={assets.fall} material={assets.fallMat} />
      <mesh geometry={assets.harbour} material={assets.harbourMat} />
      <mesh geometry={assets.lamp} material={assets.lampMat} />
      {beacon && <points geometry={beacon.point} material={beacon.material} />}
      {!mechanics.moorings && <Moorings active={false} airship={assets.airship} material={assets.propMat} />}
      <mesh ref={veilRef} geometry={assets.veil} material={assets.veilMat} visible={false} frustumCulled={false} renderOrder={10} />
      <FallSpray fall={layout.falls[0]} />
      <WindTells swing={swing} />
    </>
  )
}
