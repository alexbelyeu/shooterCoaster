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
import Cloister from './Cloister'
import CurtainSplash from './CurtainSplash'
import JungleNight from './JungleNight'
import { dryFront, mountedSluice } from './sluice'
import { billboardGeometry } from '../../shared/billboards'
import { createMistMaterial } from './jungleShaders'
import { bridgePostsGeometry, sunShafts, sluiceStoneGeometry } from './jungleProps'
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
 * Jungle Ruins' set-pieces (#870): temple, cliff and falls, water, mist, sun shafts by day (`JungleNight` at night), the dark passage and the Bloom.
 * The sluice's and the rope bridge's static stone joins the temple's mesh when those mechanics are mounted.
 */
export default function JungleFeatures({ groundFn, track, speeds, atmosphere, mechanics }: BiomeFeaturesProps) {
  const withSluice = !!mechanics.sluice
  const withBridge = !!mechanics.ropeBridge
  const glow = atmosphere.lampGlow ?? 0
  const night = glow > 0
  const a = useMemo(() => {
    const temple = buildTempleGeometry()
      .rotateY(TEMPLE.yaw)
      .translate(TEMPLE.x, TEMPLE.ground, TEMPLE.z)
    const cliff = cliffGeometry().translate(CLIFF.x, FALLS.ground, CLIFF.z)
    const when = night ? 'night' : 'day'
    const mist = MIST_LOOK[when]
    return {
      stone: mergePainted([temple, cliff, ...(withSluice ? [sluiceStoneGeometry()] : []), ...(withBridge ? [bridgePostsGeometry()] : [])]),
      stoneMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, flatShading: true, emissive: LAMP_WARM, emissiveIntensity: 0.05 * glow }),
      sheet: curtainGeometry(),
      sheetMat: createWaterfallMaterial({ ...CURTAIN_LOOK[when], streaks: 38, spray: false, across: CURTAIN_ACROSS }),
      water: waterGeometry(),
      poolMat: new THREE.MeshStandardMaterial({ color: 0x3f7a6e, roughness: 0.15, metalness: 0.3 }),
      mist: billboardGeometry(mistBanks(track, groundFn)),
      mistMat: createMistMaterial(mist.color, mist.opacity),
      span: bloomSpan(track, speeds),
      rays: sunShafts(godRays(track, groundFn), atmosphere),
    }
  }, [withSluice, withBridge, glow, night, track, speeds, groundFn, atmosphere])
  useDispose(a)

  useContactShadows(useMemo(() => [roundCaster(TEMPLE.x, TEMPLE.z, TEMPLE.base * 1.3, 0.5)], []))

  useFrame(({ clock, camera }) => {
    const t = sceneSeconds(clock.elapsedTime)
    a.sheetMat.uniforms.uTime.value = t
    a.sheetMat.uniforms.uRider.value.copy(camera.position)
    const sluice = mountedSluice.state
    a.sheetMat.uniforms.uDry.value = sluice ? dryFront(sluice, levelSeconds()) : 0
    a.mistMat.uniforms.uTime.value = t
    const dusk = guardianDusk(levelTime())
    DUSK.value = dusk
    if (night) return
    a.mistMat.uniforms.uColor.value.lerpColors(MIST_DAY, MIST_DUSK, dusk)
    a.rays.material.opacity = 1 - dusk
  })

  useEffect(
    () => () => {
      DUSK.value = 0
    },
    [],
  )

  return (
    <>
      <mesh geometry={a.stone} material={a.stoneMat} />
      <mesh geometry={a.water} material={a.poolMat} />
      <mesh geometry={a.sheet} material={a.sheetMat} renderOrder={1} />
      {/* Its quads spread far past their centres, which are all the bounds know of */}
      <mesh geometry={a.mist} material={a.mistMat} renderOrder={2} frustumCulled={false} />
      {!night && <mesh {...a.rays} renderOrder={3} />}
      <CurtainSplash track={track} />
      <TemplePassage track={track} span={a.span} />
      <Bloom track={track} groundFn={groundFn} span={a.span} atmosphere={atmosphere} night={night} />
      <Cloister track={track} groundFn={groundFn} />
      {night && <JungleNight track={track} groundFn={groundFn} glow={glow} />}
    </>
  )
}
