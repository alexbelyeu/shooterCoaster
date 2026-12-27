import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { levelSeconds } from '@/core/gameClock'
import type { BiomeFeaturesProps } from '@/levels/environments/shared/types'
import { buildRingedRock } from '@/levels/environments/shared/ringedRock'
import { useContactShadows } from '@/levels/environments/shared/ContactShadows'
import { roundCaster } from '@/levels/environments/shared/contactShadows'
import { mergePainted } from '@/levels/environments/shared/paintedParts'
import { createWaterfallMaterial } from '@/levels/environments/shared/waterfall'
import { LAMP_WARM } from '@/levels/environments/shared/lampGlow'
import { CLIFF, FALLS, RAVINE, TEMPLE } from './config'
import Bloom from './Bloom'
import { bloomSpan, guardianDusk } from './bloom'
import { godRays, mistBanks } from './jungleLayout'
import { CURTAIN, curtainRadius } from './curtain'
import CurtainSplash from './CurtainSplash'
import JungleNight from './JungleNight'
import { dryFront, mountedSluice } from './sluice'
import { billboardGeometry } from '../../shared/billboards'
import { createMistMaterial } from './jungleShaders'
import { bridgePostsGeometry, raysGeometry, sluiceStoneGeometry } from './jungleProps'
import { buildTempleGeometry } from './templeGeometry'
import TemplePassage from './TemplePassage'
import { DUSK } from '../../shared/dusk'
import { useDispose } from '../../shared/useDispose'
import { levelTime } from '@/store/useGameStore'
import { sceneSeconds } from '@/testing/e2eState'

const CLIFF_BANDS = ['#6c6a55', '#5b5a48', '#7a765e', '#4f5440'].map((c) => new THREE.Color(c))
const CLIFF_MOSS = new THREE.Color('#4a6a2a')
/** The curtain's columns and rows, and its width at its lip in the old 120-wide sheet's streaks (the shader's `across`). */
const CURTAIN_SEGMENTS = { across: 40, down: 12 }
const CURTAIN_ACROSS = (2 * CURTAIN.halfSpan * CURTAIN.lip) / FALLS.width
const POOL_RADIUS = 140
/** The river down the ravine's floor (#1228), as a share of the floor's width. */
const RIVER_WIDTH = 0.5
/** The falling curtain by day and under the moon (#1296): unlit, so the night's is painted darker and bluer. */
const CURTAIN_LOOK = {
  day: { deep: [0.42, 0.62, 0.62], foam: [0.93, 0.97, 0.95] },
  night: { deep: [0.08, 0.16, 0.2], foam: [0.36, 0.44, 0.5] },
} as const
/** The mist banks by day and at night, when pale mist would glow against the dark. */
const MIST_LOOK = { day: { color: 0xdfeadb, opacity: 0.4 }, night: { color: 0x3a4e5a, opacity: 0.35 } } as const

/** The day's mist in the light of the Guardian's eyes (#2621). */
const MIST_DAY = new THREE.Color(MIST_LOOK.day.color)
const MIST_DUSK = new THREE.Color(0xd89a3c)

/** The waterfall's pool and the river down the ravine's floor, both water: one mesh. */
function waterGeometry(): THREE.BufferGeometry {
  const pool = new THREE.CircleGeometry(POOL_RADIUS, 32).rotateX(-Math.PI / 2).translate(FALLS.x, FALLS.ground + 3, FALLS.z)
  const [dx, dz] = [RAVINE.bx - RAVINE.ax, RAVINE.bz - RAVINE.az]
  const river = new THREE.PlaneGeometry(Math.hypot(dx, dz), 2 * RAVINE.halfWidth * RIVER_WIDTH)
    .rotateX(-Math.PI / 2)
    .rotateY(Math.atan2(-dz, dx))
    .translate((RAVINE.ax + RAVINE.bx) / 2, RAVINE.y + 3, (RAVINE.az + RAVINE.bz) / 2)
  return mergePainted([pool, river])
}

/** The cliff as rings over the pool's ground: buried at its foot, its lip overhanging so the fall drops clear. */
function cliffGeometry(): THREE.BufferGeometry {
  const r = CLIFF.radius
  const rings = [
    { y: -220, r: r * 0.95 },
    { y: 0, r: r * 0.95 },
    { y: FALLS.drop * 0.45, r: r * 1.0 },
    { y: FALLS.drop, r: r * 1.08 },
    { y: FALLS.drop + 30, r: r * 0.98 },
  ]
  return buildRingedRock(rings, 14, 0.05, 871, CLIFF_BANDS, CLIFF_MOSS, 12)
}

/** The waterfall's curtain (`curtain.ts`): an arc round the cliff, thrown out from its lip; uv's v is 1 at the lip. */
function curtainGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, CURTAIN_SEGMENTS.across, CURTAIN_SEGMENTS.down)
  const pos = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < pos.count; i++) {
    const bearing = CURTAIN.bearing + (uv.getX(i) - 0.5) * 2 * CURTAIN.halfSpan
    const h = uv.getY(i) * FALLS.drop
    const r = curtainRadius(h)
    pos.setXYZ(i, CLIFF.x + r * Math.sin(bearing), FALLS.ground + h, CLIFF.z + r * Math.cos(bearing))
  }
  g.computeBoundingSphere()
  return g
}

/**
 * Jungle Ruins' set-pieces (#870): the stepped temple on its terrace ahead of the first drop, its dark passage's
 * torches (#1238), and the waterfall beside it, temple and cliff in one draw; the falling curtain the ride passes behind (#1224)
 * and its splash, its pool and the river down the ravine (#1228), the mist banks in the valleys, the ravine and the trench and
 * the god rays slanting into the clearings (#1193). As the Guardian wakes the day goes to a deep amber (`DUSK`, #2621) and the
 * mist takes it. At night (#1296) no god rays, the curtain and the mist darkened, the
 * stone warm under the temple's torches, and the fireflies (`JungleNight`). The Bloom (#1418): the temple's glyphs flare as
 * the car leaves its passage and the jungle grows in over the rest of the ride (`Bloom`). Level 8's Overgrowth, sluice and
 * rope bridge are its mechanics (`mechanics/`): the sluice's and the bridge's static stone joins the temple's mesh when they
 * are mounted, and once the sluice is shut (`mountedSluice`) the curtain runs dry.
 */
export default function JungleFeatures({ groundFn, track, speeds, atmosphere, mechanics }: BiomeFeaturesProps) {
  const withSluice = !!mechanics.sluice
  const withBridge = !!mechanics.ropeBridge
  const glow = atmosphere.lampGlow ?? 0
  const night = glow > 0
  const stone = useMemo(() => {
    const temple = buildTempleGeometry()
      .rotateY(TEMPLE.yaw)
      .translate(TEMPLE.x, TEMPLE.ground, TEMPLE.z)
    const cliff = cliffGeometry().translate(CLIFF.x, FALLS.ground, CLIFF.z)
    return mergePainted([temple, cliff, ...(withSluice ? [sluiceStoneGeometry()] : []), ...(withBridge ? [bridgePostsGeometry()] : [])])
  }, [withSluice, withBridge])
  const stoneMat = useMemo(
    () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true, emissive: LAMP_WARM, emissiveIntensity: 0.05 * glow }),
    [glow],
  )

  const sheet = useMemo(() => curtainGeometry(), [])
  const sheetMat = useMemo(
    () => createWaterfallMaterial({ ...CURTAIN_LOOK[night ? 'night' : 'day'], streaks: 38, spray: false, across: CURTAIN_ACROSS }),
    [night],
  )

  const water = useMemo(() => waterGeometry(), [])
  const poolMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: 0x3f7a6e, roughness: 0.15, metalness: 0.3 }),
    [],
  )

  const mist = useMemo(() => billboardGeometry(mistBanks(track, groundFn)), [track, groundFn])
  const mistMat = useMemo(() => {
    const look = MIST_LOOK[night ? 'night' : 'day']
    return createMistMaterial(look.color, look.opacity)
  }, [night])
  const rays = useMemo(
    () => raysGeometry(godRays(track, groundFn), atmosphere.sunDirection, atmosphere.sunLightColor),
    [track, groundFn, atmosphere],
  )
  const rayMat = useMemo(
    () => new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }),
    [],
  )

  const span = useMemo(() => bloomSpan(track, speeds), [track, speeds])

  useContactShadows(useMemo(() => [roundCaster(TEMPLE.x, TEMPLE.z, TEMPLE.base * 1.3, 0.5)], []))

  useFrame(({ clock, camera }) => {
    const t = sceneSeconds(clock.elapsedTime)
    sheetMat.uniforms.uTime.value = t
    sheetMat.uniforms.uRider.value.copy(camera.position)
    const sluice = mountedSluice.state
    sheetMat.uniforms.uDry.value = sluice ? dryFront(sluice, levelSeconds()) : 0
    mistMat.uniforms.uTime.value = t
    if (!atmosphere.dusk) return
    const dusk = guardianDusk(levelTime())
    DUSK.value = dusk
    mistMat.uniforms.uColor.value.lerpColors(MIST_DAY, MIST_DUSK, dusk)
    rayMat.opacity = 1 - dusk
  })

  useEffect(
    () => () => {
      DUSK.value = 0
    },
    [],
  )
  useDispose(stone, sheet, water, mist, rays, stoneMat, sheetMat, poolMat, mistMat, rayMat)

  return (
    <>
      <mesh geometry={stone} material={stoneMat} />
      <mesh geometry={water} material={poolMat} />
      <mesh geometry={sheet} material={sheetMat} renderOrder={1} />
      {/* Its quads spread far past their centres, which are all the bounds know of */}
      <mesh geometry={mist} material={mistMat} renderOrder={2} frustumCulled={false} />
      {!night && <mesh geometry={rays} material={rayMat} renderOrder={3} />}
      <CurtainSplash track={track} />
      <TemplePassage track={track} span={span} />
      <Bloom track={track} groundFn={groundFn} span={span} atmosphere={atmosphere} night={night} />
      {night && <JungleNight track={track} groundFn={groundFn} glow={glow} />}
    </>
  )
}
