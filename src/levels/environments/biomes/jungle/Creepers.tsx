import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { BONUS_POPUP_EVENT, type BonusPopupEvent } from '@/combat/hitFeedback'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { placeSound, sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { CREEPER_CUT_DEATH_STYLE, CREEPER_SNAG_DEATH_STYLE } from '@/effects/deathStyles'
import type { HeightFunction } from '@/utils/terrainNoise'
import { useGameStore } from '@/store/useGameStore'
import type { ArcTable } from '@/track/arcLength'
import type { RideSpeeds } from '@/track/ridePhysics'
import { snagRide } from '@/track/rideDrag.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { RIDE_EYE } from './config'
import {
  CREEPER_SECONDS,
  OVERGROWTH,
  OVERGROWTH_EVENT,
  SNAG_DRAG,
  creeperCrossing,
  creeperGap,
  creeperGrowth,
  creeperPoint,
  knotScale,
  placeCreepers,
  type Creeper,
} from './overgrowth'

/** Vine segments along each creeper, root to root. */
const SEGMENTS = 28
const VINE_RADIUS = 0.3 * RIDE_EYE
const LEAF = { length: 1.4 * RIDE_EYE, width: 0.6 * RIDE_EYE } as const
const VINE_GREEN = new THREE.Color('#2f5a1e')
const LEAF_GREEN = new THREE.Color('#5c9a2e')
/** The car tearing through: a kick, and the leaves burst this far ahead of the seat. */
const SNAG_TRAUMA = 0.5
const SNAG_TRAUMA_MS = 350
const SNAG_AHEAD = 3 * RIDE_EYE
const CUT_LABEL = 'Cut!'
const targetId = (i: number) => `creeper-${i}`

/** A creeper's phase: not yet grown, growing across the rails (its knot shootable once it shows), cut, or torn through. */
const WAITING = 0
const GROWING = 1
const CUT = 2
const TORN = 3

/** One vine segment (+y, length 1 centred on its origin) with a leaf off its side, painted by vertex colour. */
function segmentGeometry(): THREE.BufferGeometry {
  const stem = new THREE.CylinderGeometry(VINE_RADIUS, VINE_RADIUS, 1, 5, 1, true).toNonIndexed()
  const leaf = new THREE.PlaneGeometry(LEAF.width, LEAF.length).toNonIndexed().rotateZ(-0.9).translate(LEAF.length * 0.4, 0.2, 0)
  for (const [g, c] of [[stem, VINE_GREEN], [leaf, LEAF_GREEN]] as const) {
    const n = g.attributes.position.count
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.deleteAttribute('uv')
  }
  const merged = mergeGeometries([stem, leaf])
  stem.dispose()
  leaf.dispose()
  if (!merged) throw new Error('creeper segment merge failed')
  return merged
}

const VINE_PARS = /* glsl */ `
attribute vec2 aVine;
uniform vec2 uCreeper[${CREEPER_SECONDS.length}];
`
/**
 * `aVine`: the segment's creeper and its place along it (0–1); `uCreeper[i]`: that creeper's growth (unrolled from its
 * left root) and the gap opening from its knot when cut. A segment past the growth or in the gap collapses to its origin;
 * the stem fattens toward the knot.
 */
const VINE_GROW = /* glsl */ `
  vec2 creeper = uCreeper[int(aVine.x + 0.5)];
  float shown = smoothstep(aVine.y, aVine.y + 0.06, creeper.x * 1.06);
  float fromKnot = abs(aVine.y - 0.5);
  float kept = smoothstep(0.5 * creeper.y - 0.04, 0.5 * creeper.y, fromKnot);
  float fat = 1.0 + 1.6 * exp(-pow(fromKnot / 0.07, 2.0));
  transformed.xz *= fat;
  transformed *= shown * kept;
`

/**
 * Overgrowth (#1415, pure rules in `overgrowth.ts`): creepers that grow across the rails a moment before the car gets
 * there, every creeper's segments one instanced draw (growth and gap in uniforms) and their seed-pod knots another. A
 * knot is a `prop` collision target while it shows: shot, the creeper is cut ("Cut!", a bonus) and whips back from the
 * knot; missed, the car tears through it, a burst of leaves, a kick, and the ride is held back (`rideDrag.hot.ts`).
 * Reset each run (`runId`).
 */
export default function Creepers({ track, speeds, groundFn }: { track: ArcTable; speeds: RideSpeeds; groundFn: HeightFunction }) {
  const runId = useGameStore((s) => s.runId)
  const creepers = useMemo(() => placeCreepers(track, speeds, RIDE_EYE), [track, speeds])
  const count = creepers.length
  const vines = useRef<THREE.InstancedMesh>(null)
  const knots = useRef<THREE.InstancedMesh>(null)
  const state = useMemo(
    () => ({ phase: new Uint8Array(count), age: new Float32Array(count), gone: new Float32Array(count), was: 0 }),
    [count],
  )

  const assets = useMemo(() => {
    const uCreeper = { value: creepers.map(() => new THREE.Vector2()) }
    const vineMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
    vineMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uCreeper = uCreeper
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VINE_PARS}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VINE_GROW}`)
    }
    vineMaterial.customProgramCacheKey = () => 'sc-creeper-vine'
    const segment = segmentGeometry()
    const vine = new Float32Array(count * SEGMENTS * 2)
    const matrices: THREE.Matrix4[] = []
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    const q = new THREE.Quaternion()
    const reach = OVERGROWTH.reach * RIDE_EYE
    creepers.forEach((c, k) => {
      const groundL = groundFn(c.x - c.rightX * reach, c.z - c.rightZ * reach) - 2
      const groundR = groundFn(c.x + c.rightX * reach, c.z + c.rightZ * reach) - 2
      for (let s = 0; s < SEGMENTS; s++) {
        creeperPoint(c, s / SEGMENTS, reach, groundL, groundR, a)
        creeperPoint(c, (s + 1) / SEGMENTS, reach, groundL, groundR, b)
        const length = a.distanceTo(b)
        q.setFromUnitVectors(up, b.clone().sub(a).normalize())
        matrices.push(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, length * 1.15, 1)))
        vine[(k * SEGMENTS + s) * 2] = k
        vine[(k * SEGMENTS + s) * 2 + 1] = (s + 0.5) / SEGMENTS
      }
    })
    segment.setAttribute('aVine', new THREE.InstancedBufferAttribute(vine, 2))
    return {
      uCreeper,
      segment,
      matrices,
      vineMaterial,
      knot: new THREE.IcosahedronGeometry(OVERGROWTH.knotRadius * RIDE_EYE, 1),
      knotMaterial: new THREE.MeshStandardMaterial({ color: '#e8662a', emissive: '#ff7a2a', emissiveIntensity: 0.35, roughness: 0.6, flatShading: true }),
      positions: creepers.map((c) => new THREE.Vector3(c.x, c.y, c.z)),
      at: new THREE.Vector3(),
      ahead: new THREE.Vector3(),
      matrix: new THREE.Matrix4(),
      scale: new THREE.Vector3(),
      noTurn: new THREE.Quaternion(),
    }
  }, [creepers, count, groundFn])

  useEffect(
    () => () => {
      assets.segment.dispose()
      assets.vineMaterial.dispose()
      assets.knot.dispose()
      assets.knotMaterial.dispose()
    },
    [assets],
  )

  useEffect(() => {
    const mesh = vines.current
    if (!mesh) return
    assets.matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.instanceMatrix.needsUpdate = true
  }, [assets])

  /** The knot's collision target, registered as it shows; a hit cuts the creeper. */
  const knotTargets = useMemo(() => {
    const cut = (i: number) => {
      if (state.phase[i] !== GROWING) return
      state.phase[i] = CUT
      state.gone[i] = 0
      unregisterCollisionTarget(targetId(i))
      const store = useGameStore.getState()
      store.addScore(OVERGROWTH.score)
      const at = assets.positions[i]
      const popup: BonusPopupEvent = { position: at, multiplier: store.combo.multiplier, score: OVERGROWTH.score, label: CUT_LABEL }
      eventBus.emit(BONUS_POPUP_EVENT, popup)
      getExplosionPool()?.explode(at, CREEPER_CUT_DEATH_STYLE)
      sfx().kill(store.combo.count, 'snap', placeSound(at))
      eventBus.emit(OVERGROWTH_EVENT, 'cut')
    }
    return creepers.map((_, i) => ({
      id: targetId(i),
      kind: 'prop' as const,
      getPosition: () => assets.positions[i],
      radiusSq: (OVERGROWTH.hitRadius * RIDE_EYE) ** 2,
      onHit: () => cut(i),
    }))
  }, [assets, creepers, state])

  useEffect(() => {
    state.phase.fill(WAITING)
    state.was = 0
    return () => {
      for (const target of knotTargets) unregisterCollisionTarget(target.id)
    }
  }, [knotTargets, runId, state])

  useFrame(({ camera }, delta) => {
    const { phase: gamePhase, timeScale } = useGameStore.getState()
    const dt = gamePhase === 'playing' ? delta * timeScale : 0
    const t = rideProgress()
    const was = state.was
    state.was = t
    let any = false
    for (let i = 0; i < count; i++) {
      const c: Creeper = creepers[i]
      const crossing = creeperCrossing(c, was, t)
      if (crossing === 'grow' && state.phase[i] === WAITING) {
        state.phase[i] = GROWING
        state.age[i] = 0
        eventBus.emit(OVERGROWTH_EVENT, 'grow')
      } else if (crossing === 'reach' && state.phase[i] === GROWING) {
        state.phase[i] = TORN
        state.gone[i] = 0
        unregisterCollisionTarget(targetId(i))
        snagRide(SNAG_DRAG)
        camera.getWorldDirection(assets.ahead)
        assets.at.copy(camera.position).addScaledVector(assets.ahead, SNAG_AHEAD)
        getExplosionPool()?.explode(assets.at, CREEPER_SNAG_DEATH_STYLE)
        eventBus.emit(CAMERA_TRAUMA_EVENT, SNAG_TRAUMA, SNAG_TRAUMA_MS)
        sfx().kill(1, 'flutter', null)
        eventBus.emit(OVERGROWTH_EVENT, 'snag')
      }

      const p = state.phase[i]
      let growth = 0
      let gap = 0
      if (p !== WAITING) {
        const shown = knotScale(creeperGrowth(state.age[i])) > 0
        state.age[i] += dt
        growth = creeperGrowth(state.age[i])
        if (p === GROWING && !shown && knotScale(growth) > 0) registerCollisionTarget(knotTargets[i])
        if (p === CUT || p === TORN) {
          state.gone[i] += dt
          gap = creeperGap(state.gone[i], p === TORN)
        }
        if (gap < 1) any = true
      }
      assets.uCreeper.value[i].set(growth, gap * 1.1)
      const knot = knots.current
      if (knot) {
        const pulse = 1 + 0.08 * Math.sin(state.age[i] * 7)
        assets.scale.setScalar(Math.max(knotScale(growth) * (1 - gap) * pulse, 1e-4))
        knot.setMatrixAt(i, assets.matrix.compose(assets.positions[i], assets.noTurn, assets.scale))
      }
    }
    if (knots.current) {
      knots.current.instanceMatrix.needsUpdate = true
      knots.current.visible = any
    }
    if (vines.current) vines.current.visible = any
  })

  return (
    <>
      <instancedMesh
        ref={vines}
        args={[assets.segment, assets.vineMaterial, count * SEGMENTS]}
        visible={false}
        frustumCulled={false}
        userData={{ seeThrough: true }}
      />
      <instancedMesh
        ref={knots}
        args={[assets.knot, assets.knotMaterial, count]}
        visible={false}
        frustumCulled={false}
        userData={{ seeThrough: true }}
      />
    </>
  )
}
