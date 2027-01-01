import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import { DARKNESS } from '@/track/darkSection.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { BiomeFeaturesProps } from '@/levels/environments/shared/types'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { createWaterfallMaterial } from '@/levels/environments/shared/waterfall'
import { geometryOf, mergePainted } from '@/levels/environments/shared/paintedParts'
import { buildDotTexture } from '@/levels/environments/shared/lampGlow'
import { createIslandTurfMaterial } from '@/levels/environments/shared/lawn'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { rocAfterDark } from '@/entities/bosses/stormRocAssets'
import { KITE_MAT } from '@/entities/enemies/skyEnemyAssets'
import { setSkyTime, withBeams } from './beams'
import FallSpray from './FallSpray'
import WindTells from './WindTells'
import { createFlagSwing, withFlagSwing } from './flagSwing'
import { LIGHTHOUSE } from './config'
import Moorings from './Moorings'
import { airshipGeometry, fallGeometry, harbourGeometry, hauledRockGeometry, islandGeometry, islandMaterial, islandsGeometry, lampGeometry, LAMP_ROOM_Y, lanternGeometry, turfGeometry } from './skyGeometry'
import { CARRIED, skyLayout, type Island } from './skyLayout'
import { islandTaken, setCarriedIslands } from './islandCarries'
import { HAULED, HAULED_ISLES, hauledAt } from './hauledIslands.hot'
import { windIsleAt } from './windIslands.hot'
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
/** What the lit clouds throw up on the islands' undersides (#3173): the dawn's peach, the moon's blue. */
const CLOUD_GLOW = { day: new THREE.Color(0.5, 0.42, 0.38), night: new THREE.Color(0.55, 0.62, 0.95) } as const
/** How far a lightning strike at full lifts the storm's light (`DARKNESS.lightning`). */
const STORM_LIFT = 2.5
/** The lighthouse lamp's halo at night (world units across), its slow pulse as the lens turns. */
const BEACON = { size: 260, pulse: 0.9 } as const
/** The loose islands by day: storm-dark against the pale sky (#3143), but not so dark their rock loses its colours (#3173). */
const STORM_DARK = new THREE.Color(0.64, 0.61, 0.68)
/** The pass by day: the sun breaking out over the cloud sea lights it gold against the deep blue. */
const SUN_GOLD = new THREE.Color(2.4, 2, 1.5)
const AS_PAINTED = new THREE.Color(1, 1, 1)
/** The first hauled island's lanterns at night (#2595), hung this far out of its rim. */
const LANTERN = { size: 13, out: 1.05 } as const
/** The light from the car on the kites' red at night (`RimOptions.key`). */
const KITE_KEY = 0.9
/** Carried off by the Kite Fortress: none on a ride whose rails don't break. */
const NONE: readonly number[] = []
/** The width of the fall it hauls over the rails (#2565). */
const HAULED_FALL_WIDTH = 190
/** A carried-off island's instance (#1531): scaled to nothing. */
const GONE = new THREE.Matrix4().makeScale(0, 0, 0)
const _at = new THREE.Vector3()
const _size = new THREE.Vector3()
const turned = (yaw: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
const _west = turned(-Math.PI / 2)
const _m = new THREE.Matrix4()
const islandMatrix = (i: Island) => yawScaleMatrix({ x: i.x, y: i.top, z: i.z }, i.yaw, i.radius)

/**
 * Sky Harbour's landmarks (#1172): the floating islands, each on its own rock keel (`islandKeel.ts`, #2078) with what stands on them and hangs
 * off them (buildings, docks, rigging, terraces, roots, airships at anchor, `skyDressing.ts`, #1754; one draw for both), their hills of turf (one, `islandTurf.ts`, #1839), their loose rocks (one), the waterfalls pouring off
 * their edges into the cloud sea (one), Harbour Island's lighthouse and mooring mast (one), the lamp (one) and the
 * airship at the mast (one, moored; on a run with Slip the Moorings the mechanic draws it, with its lines, shackles and cargo crates: `Moorings`), the storm's clouds in the cloud deck (one, only there, `stormVeil.ts`, #2100: its lightning, `stormLightning.ts`, lights them and the scene), the waterfall near miss's
 * spray on the lens (one, only there: `FallSpray`) and the crosswind's streamers (one, only in a gust: `WindTells`, #1468;
 * the harbour's windsocks swing in its own draw, `flagSwing.ts`); and the cloud sea's drift (`CLOUD_TIME`). At night (#1296) the cloud
 * sea and the falls take the moon's colours and the lighthouse burns with a halo (one more draw). The clouds
 * part on a level with that mechanic (#1400, `PartingClouds`), which tears the hole in the cloud sea's shader.
 * The small islands nearest the finale's breakable spans (`breakableSpans`, #1531) are drawn apart (one more draw, on a level
 * with them), each until the Kite Fortress carries it off (`islandCarries.ts`).
 * The loose ones the wind brings down before it (`windIslands.hot.ts`, #3143) and the islands it hauls about in its fight (`hauledIslands.hot.ts`, #2565) share their draw, but for the first hauled one, the rock
 * the car passes close under (#3242); its fall is one more, and at night the lanterns that light it another (#2595).
 */
export default function SkyFeatures({ track, atmosphere, breakableSpans, mechanics }: BiomeFeaturesProps) {
  const night = (atmosphere.lampGlow ?? 0) > 0
  const layout = useMemo(() => skyLayout(track), [track])
  const carried = breakableSpans?.length ? CARRIED : NONE
  useEffect(() => {
    setCarriedIslands(carried.map((n) => layout.islands[n]))
    return () => setCarriedIslands([])
  }, [layout, carried])
  const swing = useMemo(createFlagSwing, [])
  const assets = useMemo(() => ({
    island: islandGeometry(),
    hauled: hauledRockGeometry(night),
    lanterns: lanternGeometry(),
    rock: new THREE.IcosahedronGeometry(1, 0),
    fall: fallGeometry(),
    harbour: harbourGeometry(),
    lamp: lampGeometry(),
    airship: airshipGeometry(),
    propMat: withBeams(islandMaterial(), { cloudGlow: CLOUD_GLOW[night ? 'night' : 'day'] }),
    turfMat: withBeams(createIslandTurfMaterial()),
    // The harbour's own, double-sided for the windsocks' open cones, swinging their cloth (#1468)
    harbourMat: withFlagSwing(Object.assign(islandMaterial(), { side: THREE.DoubleSide }), swing),
    rockMat: new THREE.MeshStandardMaterial({ color: 0x9a7f6e, roughness: 0.9, flatShading: true }),
    lampMat: new THREE.MeshBasicMaterial({ color: 0xfff1c0, toneMapped: false }),
    veil: new THREE.SphereGeometry(STORM_VEIL_RADIUS, 32, 16),
    veilMat: createStormVeilMaterial(),
    fallMat: createWaterfallMaterial({ ...FALL_LOOK[night ? 'night' : 'day'], streaks: 12, spray: true }),
  }), [night, swing])
  const beacon = useMemo(() => {
    if (!night) return null
    const map = buildDotTexture()
    const lamp = { map, color: 0xffc070, transparent: true, depthWrite: false, toneMapped: false }
    return {
      map,
      point: geometryOf({ position: [LIGHTHOUSE.x, LAMP_ROOM_Y, LIGHTHOUSE.z] }),
      material: new THREE.PointsMaterial({ ...lamp, size: BEACON.size, blending: THREE.AdditiveBlending }),
      lanterns: new THREE.PointsMaterial({ ...lamp, size: LANTERN.size }),
    }
  }, [night])
  const dressed = useMemo(() => skyDressing(layout, track, carried), [layout, track, carried])
  const turf = useMemo(() => turfGeometry(skyTurf(layout, dressed, buildTrackIndex(track), carried)), [layout, dressed, track, carried])

  const islands = useMemo(() => mergePainted([
    islandsGeometry(layout.islands.flatMap((isle, n) => (carried.includes(n) ? [] : [{ matrix: islandMatrix(isle), seed: n }]))),
    skyDressingGeometry(dressed),
  ]), [layout, carried, dressed])
  useDispose(beacon, assets, turf, islands)
  const carriedMatrices = useMemo(() => carried.map((n) => islandMatrix(layout.islands[n])), [layout, carried])
  const carriedRef = useRef<THREE.InstancedMesh | null>(null)
  const rocks = useMemo(() => layout.rocks.map((r) => yawScaleMatrix(r, r.yaw, r.size)), [layout])
  const falls = useMemo(() => layout.falls.filter((f) => !carried.includes(f.isle)).map((f) => new THREE.Matrix4().compose(
    _at.set(f.x, f.top, f.z),
    turned(f.yaw),
    _size.set(f.width, f.length, 1),
  )), [layout, carried])

  // The spray on the lens: the climb's fall, then the one the Kite Fortress hauls over the rails
  const spray = useMemo(() => ({ ...layout.falls[0] }), [layout])
  const hauledFall = useRef<THREE.InstancedMesh>(null)
  const hauledRock = useRef<THREE.Mesh>(null)
  const lanterns = useRef<THREE.Points>(null)
  useEffect(() => {
    for (let i = 0; i < HAULED_ISLES.length; i++) carriedRef.current?.setColorAt(carried.length + i, night ? AS_PAINTED : i ? SUN_GOLD : STORM_DARK)
  }, [night, carried, assets])
  // By night the kites are lit from the car too, or their red goes black under the blue moon (#2947)
  useEffect(() => {
    KITE_MAT.userData.rim.uKey.value = night ? KITE_KEY : 0
    rocAfterDark(night)
  }, [night])
  const veilRef = useRef<THREE.Mesh>(null)
  const strike = useMemo(() => ({ level: 0, bearing: 0 }), [])
  useFrame(({ camera, scene }) => {
    const t = gameTime()
    setSkyTime(t)
    const carriedMesh = carriedRef.current
    const fall = hauledFall.current
    if (carriedMesh && fall) {
      for (let n = 0; n < carried.length; n++) carriedMesh.setMatrixAt(n, islandTaken(n) ? GONE : carriedMatrices[n])
      const hauling = fall.visible = t >= HAULED[0]
      // The wind's island takes the hauled ones' first place: it is gone before the fight
      const loose = hauling ? undefined : windIsleAt(_at, rideProgress())
      if (loose) carriedMesh.setMatrixAt(carried.length, _m.compose(_at, _west, _size.set(loose.radius, loose.radius * loose.tall, loose.radius)))
      carriedMesh.count = carried.length + (hauling ? HAULED_ISLES.length : loose ? 1 : 0)
      if (hauling) {
        for (let i = HAULED_ISLES.length - 1; i >= 0; i--) {
          const isle = HAULED_ISLES[i]
          const radius = t < HAULED[isle[0]] ? 0 : isle[4]
          _m.compose(hauledAt(_at, i, t), _west, _size.set(radius, radius * isle[5], radius))
          carriedMesh.setMatrixAt(carried.length + i, i ? _m : GONE)
        }
        // Island 0, laid last, is its own rock
        hauledRock.current?.matrix.copy(_m)
        lanterns.current?.matrix.copy(_m).scale(_size.setScalar(LANTERN.out))
        // Off its near edge: as long as the climb's fall and west like it
        spray.x = _at.x -= 0.92 * HAULED_ISLES[0][4]
        spray.z = _at.z
        spray.top = _at.y
        spray.width = HAULED_FALL_WIDTH
        fall.setMatrixAt(0, _m.compose(_at, _west, _size.set(spray.width, spray.length, 1)))
        fall.instanceMatrix.needsUpdate = true
        assets.fallMat.uniforms.uRider.value.copy(camera.position)
      }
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
          ref={carriedRef}
          args={[assets.island, assets.propMat, carried.length + HAULED_ISLES.length]}
          frustumCulled={false}
        />
      )}
      <StaticInstances matrices={rocks} geometry={assets.rock} material={assets.rockMat} />
      <StaticInstances matrices={falls} geometry={assets.fall} material={assets.fallMat} />
      <mesh geometry={assets.harbour} material={assets.harbourMat} />
      <mesh geometry={assets.lamp} material={assets.lampMat} />
      {beacon && <points geometry={beacon.point} material={beacon.material} />}
      {!mechanics.moorings && <Moorings active={false} airship={assets.airship} material={assets.propMat} />}
      <mesh ref={veilRef} geometry={assets.veil} material={assets.veilMat} visible={false} frustumCulled={false} renderOrder={10} />
      <instancedMesh ref={hauledFall} args={[assets.fall, assets.fallMat, 1]} visible={false} frustumCulled={false}>
        <mesh ref={hauledRock} geometry={assets.hauled} material={assets.propMat} matrixAutoUpdate={false} frustumCulled={false} />
        {beacon && <points ref={lanterns} geometry={assets.lanterns} material={beacon.lanterns} matrixAutoUpdate={false} frustumCulled={false} />}
      </instancedMesh>
      <FallSpray fall={spray} />
      <WindTells swing={swing} />
    </>
  )
}
