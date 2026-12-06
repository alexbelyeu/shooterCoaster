import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { hitBystander } from '@/combat/bystanderHit'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { BONUS_SCORED_EVENT, type BonusScoredEvent } from '@/combat/hitFeedback'
import { gameTime } from '@/core/gameClock'
import { eventBus } from '@/core/EventBus'
import {
  CLIMBER_ARM_GEO, CLIMBER_BODY_GEO, CLIMBER_HIP, CLIMBER_LEGS_GEO, CLIMBER_MAT, CLIMBER_ROPE_MAT, CLIMBER_SHOULDER,
} from '@/entities/enemies/gymEnemyAssets'
import { THE_CATCH } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { e2eCatch, isE2E } from '@/testing/e2eState'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { RideSpeeds } from '@/track/ridePhysics'
import { GYM_LEVEL_WALLS } from './gymLevel'
import { CATCH, CAUGHT_WORD, FALLING_WORD, canCatch, catchSite, catchStage } from './theCatch'
import { catchPose, newCatchPose } from './theCatch.hot'

const CLIMBER_ID = 'catch-climber'
const QUICKDRAW_ID = 'catch-quickdraw'
/** The figure's scale and hit radius: the wall climbers' (`Climber`). */
const SCALE = 8
const HIT_RADIUS = 14
/** The quickdraw: a bright gold, unlit and over 1 so Bloom haloes it, pulsing `pulseHz` while it can be shot. */
const QUICKDRAW_COLOUR = new THREE.Color('#ffd23a')
const QUICKDRAW_GLOW = { base: 1.6, pulse: 1.4, pulseHz: 3 } as const
const HALO = { scale: 2.6, opacity: 0.45 } as const
const ROPE_RADIUS = 0.8
/** Arms in the figure's frame (`Climber`'s): reaching on the wall, flung up as they fall, a thumbs-up caught. */
const ARMS = { reach: [-2.6, 0.5], low: [-1.3, 0.7], flung: [-2.95, 0.9], thumb: [-1.6, 1.4] } as const
const REACH_RATE = 2.2

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _y = new THREE.Vector3(0, 1, 0)

/**
 * The catch (#1393, `theCatch.ts`): a climber at the top of Alaska peels off as the car climbs it, and the quickdraw under
 * them (`kind: 'prop'`) catches them if shot in the window. The climber is a bystander all along: a hit costs as any
 * climber's. Mounted with the gym's features; nothing without a ride plan and a wall beside the car (the dev pages).
 */
export default function TheCatch({ track, speeds }: { track: ArcTable; speeds: RideSpeeds }) {
  const site = useMemo(() => catchSite(track, speeds.plan, GYM_LEVEL_WALLS), [track, speeds])
  const runId = useGameStore((s) => s.runId)
  const assets = useMemo(
    () => ({
      quickdraw: new THREE.OctahedronGeometry(CATCH.drawRadius, 0),
      quickdrawMaterial: new THREE.MeshBasicMaterial({ color: QUICKDRAW_COLOUR, toneMapped: false }),
      halo: new THREE.SphereGeometry(CATCH.drawRadius * HALO.scale, 10, 8),
      haloMaterial: new THREE.MeshBasicMaterial({ color: QUICKDRAW_COLOUR, transparent: true, opacity: HALO.opacity, depthWrite: false, blending: THREE.AdditiveBlending }),
      rope: new THREE.CylinderGeometry(ROPE_RADIUS, ROPE_RADIUS, 1, 5, 1, true).translate(0, 0.5, 0),
    }),
    [],
  )
  useEffect(
    () => () => {
      assets.quickdraw.dispose()
      assets.quickdrawMaterial.dispose()
      assets.halo.dispose()
      assets.haloMaterial.dispose()
      assets.rope.dispose()
    },
    [assets],
  )
  // Faces into the wall, its +y up the wall (`Climber`'s basis).
  const facing = useMemo(() => {
    if (!site) return new THREE.Quaternion()
    const { right, up, normal } = site
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-right.x, -right.y, -right.z),
      new THREE.Vector3(up.x, up.y, up.z),
      new THREE.Vector3(-normal.x, -normal.y, -normal.z),
    )
    return new THREE.Quaternion().setFromRotationMatrix(basis)
  }, [site])
  const climber = useRef<THREE.Group>(null)
  const flip = useRef<THREE.Group>(null)
  const leftArm = useRef<THREE.Group>(null)
  const rightArm = useRef<THREE.Group>(null)
  const quickdraw = useRef<THREE.Group>(null)
  const rope = useRef<THREE.Mesh>(null)
  const state = useMemo(
    () => ({ fallAt: Number.NaN, caughtAt: Number.NaN, open: false, onWall: false, pose: newCatchPose(), position: new THREE.Vector3(), draw: new THREE.Vector3() }),
    [],
  )

  useEffect(() => {
    if (!site) return
    state.fallAt = Number.NaN
    state.caughtAt = Number.NaN
    state.open = false
    state.onWall = true
    state.position.set(site.climber.x, site.climber.y, site.climber.z)
    state.draw.set(site.quickdraw.x, site.quickdraw.y, site.quickdraw.z)
    registerCollisionTarget({
      id: CLIMBER_ID,
      kind: 'bystander',
      getPosition: () => state.position,
      radiusSq: HIT_RADIUS ** 2,
      onHit: () => hitBystander(CLIMBER_ID, 'climber', state.position),
    })
    if (isE2E) Object.assign(e2eCatch, { mounted: true, fellAt: null, caughtAt: null, stage: 'waiting' })
    return () => {
      unregisterCollisionTarget(CLIMBER_ID)
      unregisterCollisionTarget(QUICKDRAW_ID)
      if (isE2E) e2eCatch.mounted = false
    }
  }, [site, runId, state])

  const catchThem = () => {
    const levelTime = gameTime() + useGameStore.getState().runStartAt
    const sinceFall = levelTime - state.fallAt
    if (!state.open || !canCatch(sinceFall)) return
    state.caughtAt = sinceFall
    state.open = false
    unregisterCollisionTarget(QUICKDRAW_ID)
    const store = useGameStore.getState()
    store.addScore(THE_CATCH.score)
    const bonus: BonusScoredEvent = { position: state.position, score: THE_CATCH.score, multiplier: store.combo.multiplier, label: CAUGHT_WORD }
    eventBus.emit(BONUS_SCORED_EVENT, bonus)
    const at = placeSound(state.draw)
    sfx().ropeBite(at)
    sfx().cheer(at)
    if (isE2E) Object.assign(e2eCatch, { caughtAt: levelTime, stage: 'caught' })
  }

  const quickdrawTarget = useMemo(
    () => ({ id: QUICKDRAW_ID, kind: 'prop' as const, getPosition: () => state.draw, radiusSq: CATCH.drawHitRadius ** 2, onHit: () => catchThem() }),
    // `catchThem` reads only `state` and the store, both stable.
    [state],
  )
  const shout = useMemo<BonusScoredEvent>(() => ({ position: state.position, score: 0, multiplier: 1, label: FALLING_WORD }), [state])

  useFrame(() => {
    if (!site || !climber.current) return
    const { phase, runStartAt } = useGameStore.getState()
    const t = gameTime() + runStartAt
    if (Number.isNaN(state.fallAt) && phase === 'playing') {
      const d = distanceAtT(track, rideProgress())
      if (d >= site.openS && d < site.closeS) {
        state.fallAt = t
        state.open = true
        registerCollisionTarget(quickdrawTarget)
        eventBus.emit(BONUS_SCORED_EVENT, shout)
        if (isE2E) {
          e2eCatch.fellAt = t
          e2eCatch.stage = 'falling'
        }
      }
    }
    const sinceFall = Number.isNaN(state.fallAt) ? -1 : t - state.fallAt
    if (state.open && !canCatch(sinceFall)) {
      state.open = false
      unregisterCollisionTarget(QUICKDRAW_ID)
      if (isE2E) e2eCatch.stage = 'lowered'
    }
    if (isE2E && catchStage(sinceFall, state.caughtAt) !== e2eCatch.stage && e2eCatch.stage !== 'caught') e2eCatch.stage = catchStage(sinceFall, state.caughtAt)

    const pose = catchPose(sinceFall, state.caughtAt, site.floorDrop, state.pose)
    const { climber: c, up, normal } = site
    state.position.set(c.x - up.x * pose.drop + normal.x * pose.out, c.y - up.y * pose.drop + normal.y * pose.out, c.z - up.z * pose.drop + normal.z * pose.out)
    const g = climber.current
    g.visible = pose.visible
    g.position.copy(state.position)
    if (state.onWall && !pose.visible) {
      state.onWall = false
      unregisterCollisionTarget(CLIMBER_ID)
    }
    if (flip.current) flip.current.rotation.x = pose.flip
    // Arms: reaching up the wall in turn, flung up as they fall, a thumbs-up on the rope.
    const falling = sinceFall >= 0
    const reach = 0.5 + 0.5 * Math.sin(t * REACH_RATE)
    const left = pose.thumbs ? ARMS.flung : falling ? ARMS.flung : reach > 0.5 ? ARMS.reach : ARMS.low
    const right = pose.thumbs ? ARMS.thumb : falling ? ARMS.flung : reach > 0.5 ? ARMS.low : ARMS.reach
    if (leftArm.current) leftArm.current.rotation.set(left[0], 0, left[1])
    if (rightArm.current) rightArm.current.rotation.set(right[0], 0, -right[1])

    // The rope from the anchor over them (or the quickdraw once caught) to their harness.
    if (rope.current) {
      rope.current.visible = pose.visible
      _a.set(c.x - up.x * pose.ropeFrom, c.y - up.y * pose.ropeFrom, c.z - up.z * pose.ropeFrom)
      _b.subVectors(state.position, _a)
      const length = _b.length()
      rope.current.position.copy(_a)
      if (length > 1e-3) rope.current.quaternion.setFromUnitVectors(_y, _b.divideScalar(length))
      rope.current.scale.set(1, Math.max(length, 1e-3), 1)
    }
    if (quickdraw.current) {
      quickdraw.current.visible = !(state.caughtAt >= 0) && sinceFall < CATCH.windowS
      const glow = state.open ? QUICKDRAW_GLOW.base + QUICKDRAW_GLOW.pulse * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * QUICKDRAW_GLOW.pulseHz)) : 1
      assets.quickdrawMaterial.color.copy(QUICKDRAW_COLOUR).multiplyScalar(glow)
      assets.haloMaterial.opacity = state.open ? HALO.opacity : 0
    }
  })

  if (!site) return null
  const [sx, sy, sz] = CLIMBER_SHOULDER
  return (
    <>
      <group ref={climber} quaternion={facing}>
        <group ref={flip} scale={SCALE}>
          <mesh geometry={CLIMBER_BODY_GEO} material={CLIMBER_MAT} />
          <group ref={leftArm} position={[sx, sy, sz]}>
            <mesh geometry={CLIMBER_ARM_GEO} material={CLIMBER_MAT} />
          </group>
          <group ref={rightArm} position={[-sx, sy, sz]}>
            <mesh geometry={CLIMBER_ARM_GEO} material={CLIMBER_MAT} />
          </group>
          <group position={CLIMBER_HIP}>
            <mesh geometry={CLIMBER_LEGS_GEO} material={CLIMBER_MAT} />
          </group>
        </group>
      </group>
      <mesh ref={rope} geometry={assets.rope} material={CLIMBER_ROPE_MAT} frustumCulled={false} />
      <group ref={quickdraw} position={[site.quickdraw.x, site.quickdraw.y, site.quickdraw.z]}>
        <mesh geometry={assets.quickdraw} material={assets.quickdrawMaterial} />
        <mesh geometry={assets.halo} material={assets.haloMaterial} />
      </group>
    </>
  )
}
