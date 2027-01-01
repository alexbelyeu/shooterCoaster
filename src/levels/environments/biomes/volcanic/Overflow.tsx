import { ADDITIVE } from '@/levels/environments/shared/lampGlow'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { sfx } from '@/audio/sfx'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { layer, type DeathStyle } from '@/effects/deathStyles'
import { levelTime, useGameStore } from '@/store/useGameStore'
import { rideProgress } from '@/track/rideProgress.hot'
import { getTerrainMeshSize } from '@/utils/terrainNoise'
import { hashString } from '@/utils/rng'
import { VOLCANO_SITE } from '../../volcanoGeometry'
import { createLavaMaterial } from '../../LavaShader'
import type { MechanicProps } from '@/levels/levelMechanics'
import { useFbmOctaves } from '@/canvas/useRenderBudget'
import { createFlowMaterial, volcanoBaseY } from './volcanoShared'
import { LAKE_GAIN, LAVA_TOP, OVERFLOW, calderaGlow, hillGlow, overflowLevel, skimValleys, stormIn, treeCatches } from './overflow'
import { DUSK } from '../../shared/dusk'
import { HILL_LIGHT, LAKE_LIGHT } from './lakeLight'
import { createOverflowFlows, createOverflowSheet, FLOW_ROWS, flowIndexPerRow } from './overflowGeometry'
import { sceneSeconds } from '@/testing/e2eState'
import { useDispose } from '../../shared/useDispose'

/** The flows pour from the rim to the foot over these level seconds, ahead of the lake's rise. */
const FLOWS = { from: OVERFLOW.from - 3, seconds: 5 } as const
/** The lake under the rivers' glow (1.7): it fills the plain's view, so it burns lower. */
const SHEET_INTENSITY = 1.3
/** A burning tree's flame: grows over `growS`, its height a share of the tree's, flickering by `flicker`; added over the sky, so a brighter colour clips to pale yellow (#2358). */
const FLAME = { growS: 1.2, height: 0.9, width: 0.16, flicker: 0.12 } as const
const FLAME_COLOR = new THREE.Color(0.5, 0.12, 0.01)
/** Its outline (radius, height), a tongue of fire that fades to nothing at the tip. */
const TONGUE = [[0.5, 0], [1, 0.2], [0.4, 0.6], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y))
/** The sparks fly as the car is this far (track share) short of a valley's floor, so the rider sees them under the nose. */
const SPARK_LEAD = 0.002
/** A level-second jump past this (a run started part way) fires none of the one-shot cues it skipped. */
const MAX_STEP_S = 1

const WHEEL_SPARKS: DeathStyle = {
  layers: [
    layer('spark', 26, 0.8, ['#ffffff', '#ffe28a', '#ffa030'], [40, 120], { glow: 4, up: 70, drag: 1.4, gravity: 200 }),
    layer('mote', 8, 2.5, ['#ff7a20', '#ff4a10'], [10, 35], { glow: 2.2, up: 30, drag: 2, gravity: -10 }),
  ],
  lifetime: 1, scale: 1, lift: 2, sound: 'crunch',
}

const _m = new THREE.Matrix4()
const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _at = new THREE.Vector3()

/**
 * Level 5's Overflow (#1386, `overflow.ts`, its `mechanics.overflow`): one sheet, one flows mesh and one instanced flame set.
 * It also rolls the ash storm in (`DUSK`, #2620) and brings the lake's light on the rock round it up with the lake (`LAKE_LIGHT`, #2098).
 */
export default function Overflow({ heightFn, groundFn, track, trees }: Pick<MechanicProps<true>, 'heightFn' | 'groundFn' | 'track' | 'trees'>) {
  const baseY = volcanoBaseY(heightFn)
  const octaves = useFbmOctaves()
  const runId = useGameStore((s) => s.runId)
  const sheet = useRef<THREE.Mesh>(null)
  const flames = useRef<THREE.InstancedMesh>(null)
  const assets = useMemo(() => {
    const flameGeo = new THREE.LatheGeometry(TONGUE, 6)
    const at = flameGeo.attributes.position
    flameGeo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: at.count * 3 }, (_, i) => 1 - at.getY(Math.floor(i / 3))), 3))
    return {
      sheetGeo: createOverflowSheet(groundFn, getTerrainMeshSize('volcanic')),
      sheetMat: createLavaMaterial(0.05, SHEET_INTENSITY, 'sheet', octaves),
      flowGeo: createOverflowFlows(),
      // The flanks' streaks, as the volcano's own flows draw them.
      flowMat: createFlowMaterial(octaves),
      flameGeo,
      flameMat: new THREE.MeshBasicMaterial({ color: FLAME_COLOR, vertexColors: true, ...ADDITIVE, toneMapped: false }),
    }
  }, [groundFn, octaves])
  useDispose(assets)

  useEffect(
    () => () => {
      DUSK.value = 0
      LAKE_LIGHT.value = 0
      HILL_LIGHT.value = 0
      LAVA_TOP.value = -Infinity
    },
    [],
  )

  const burning = useMemo(
    () =>
      trees
        .map((tree) => ({ tree, at: treeCatches(tree.y, (hashString(`${tree.x},${tree.z}`) % 1000) / 1000) }))
        .filter((b) => b.at < Infinity),
    [trees],
  )
  const valleys = useMemo(
    () => skimValleys(track, groundFn).map((v) => ({ ...v, ground: groundFn(v.x, v.z) })),
    [track, groundFn],
  )
  const state = useRef({ lastT: -1, sparked: [] as boolean[] })

  useEffect(() => {
    state.current.lastT = -1
    state.current.sparked = valleys.map(() => false)
  }, [runId, valleys])

  useFrame(({ clock }) => {
    const t = levelTime()
    const level = overflowLevel(t)
    LAVA_TOP.value = level
    DUSK.value = stormIn(t)
    HILL_LIGHT.value = hillGlow(t)
    LAKE_LIGHT.value = calderaGlow(t) * LAKE_GAIN.value
    const { sheetMat, flowGeo, flowMat } = assets
    sheetMat.uniforms.uTime.value = sceneSeconds(clock.elapsedTime)
    flowMat.uniforms.uTime.value = sceneSeconds(clock.elapsedTime)
    sheetMat.uniforms.uLevel.value = level
    sheetMat.uniforms.uIntensity.value = SHEET_INTENSITY * Math.sqrt(LAKE_GAIN.value)
    if (sheet.current) sheet.current.position.y = level

    const poured = Math.min(Math.max((t - FLOWS.from) / FLOWS.seconds, 0), 1)
    flowGeo.setDrawRange(0, Math.round(poured * FLOW_ROWS) * flowIndexPerRow)

    const mesh = flames.current
    if (mesh) {
      for (let i = 0; i < burning.length; i++) {
        const { tree, at } = burning[i]
        const grown = Math.min(Math.max((t - at) / FLAME.growS, 0), 1)
        const size = tree.height * grown * (1 + FLAME.flicker * Math.sin(sceneSeconds(clock.elapsedTime) * 9 + i * 1.7))
        _p.set(tree.x, Math.max(tree.y, level), tree.z)
        _s.set(size * FLAME.width, size * FLAME.height, size * FLAME.width)
        mesh.setMatrixAt(i, _m.compose(_p, _q, _s))
      }
      mesh.instanceMatrix.needsUpdate = true
    }

    const s = state.current
    const { phase } = useGameStore.getState()
    const stepped = s.lastT >= 0 && t - s.lastT <= MAX_STEP_S && phase === 'playing'
    if (stepped && s.lastT < OVERFLOW.from && t >= OVERFLOW.from) sfx().overflowRumble()
    s.lastT = t
    if (!stepped) return
    const ride = rideProgress()
    for (let i = 0; i < valleys.length; i++) {
      const v = valleys[i]
      if (s.sparked[i] || ride < v.t - SPARK_LEAD || ride > v.t + SPARK_LEAD) continue
      s.sparked[i] = true
      if (level > v.ground + 1 && v.y - level < OVERFLOW.sparkReach) getExplosionPool()?.explode(_at.set(v.x, v.y, v.z), WHEEL_SPARKS)
    }
  })

  return (
    <>
      <mesh ref={sheet} geometry={assets.sheetGeo} material={assets.sheetMat} position-y={OVERFLOW.low} />
      <mesh geometry={assets.flowGeo} material={assets.flowMat} position={[VOLCANO_SITE.x, baseY, VOLCANO_SITE.z]} />
      {burning.length > 0 && <instancedMesh ref={flames} args={[assets.flameGeo, assets.flameMat, burning.length]} frustumCulled={false} />}
    </>
  )
}
