import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { placeSound, sfx } from '@/audio/sfx'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { AXLE_STEAM_DEATH_STYLE, PARK_DUST_DEATH_STYLE } from '@/effects/deathStyles'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { HeightFunction } from '@/utils/terrainNoise'
import { yawScaleMatrix } from '../../shared/yawScaleMatrix'
import { ROTATION_SPEED, ferrisWheelAssets, gondolaAngles, paintCabins } from '../../FerrisWheel'
import { setLampGlow } from '../../shared/lampGlow'
import { RUNAWAY, RUNAWAY_WHEEL, STAND_HUB, type RunawayRoll, type StallHit } from './runawayWheel'
import { rollPhase, stallTip, wheelPose, type WheelPose } from './runawayWheel.hot'
import { paletteColors, type Stall } from './parkSpec'
import { buildStallGeometries, createStallMaterials } from './stallGeometry'
import { feedbackSeconds } from '@/testing/e2eState'

const GONDOLAS = 12
/** A phase step this big is a jump (the smoke's `rideTo`, Boss Rush), not the ride: no sounds, dust or shake. */
const MAX_PHASE_STEP = 0.2
/** Mild: it comes to rest ~500 units from the rider on the second lift (none with reduced motion, `effectiveShakeScale`). */
const CRASH_TRAUMA = 0.25
const CRASH_TRAUMA_MS = 700
/** The rest crash, when it hits the carousel's roof: this share of its travel. */
const CRASH_AT = 0.97
/** A thud each quarter turn as it rolls: its rumble across the park. */
const THUD_EVERY = (Math.PI / 2) * RUNAWAY_WHEEL.radius
/** A stall goes over away from the wheel, about its far edge, and slides this far. */
const TIP_PIVOT = 10
const TIP_SLIDE = 14

const _m = new THREE.Matrix4()
const _r = new THREE.Matrix4()
const _t = new THREE.Matrix4()
const _axis = new THREE.Vector3()
const _at = new THREE.Vector3()
const _lastPose = {} as WheelPose
/** The tipped stalls of one variant: one instanced mesh for its neutral parts, one for its accents. */
interface TippedGroup {
  hits: StallHit[]
  /** Each hit's index in `roll.hits`. */
  slots: number[]
  base: THREE.Matrix4[]
  geometry: { neutral: THREE.BufferGeometry; accent: THREE.BufferGeometry }
  colors: THREE.Color[]
  meshes: (THREE.InstancedMesh | null)[]
}

/** A stall's matrix `tip` of the way over: about its far edge from the wheel, sliding on. */
function tipMatrix(stall: Stall, base: THREE.Matrix4, hit: StallHit, tip: number, out: THREE.Matrix4): THREE.Matrix4 {
  const px = stall.x + hit.dirX * TIP_PIVOT
  const pz = stall.z + hit.dirZ * TIP_PIVOT
  const slide = TIP_SLIDE * tip
  _axis.set(hit.dirZ, 0, -hit.dirX)
  _r.makeRotationAxis(_axis, RUNAWAY.tipAngle * tip)
  out.makeTranslation(-px, -stall.y, -pz).premultiply(_r)
  _t.makeTranslation(px + hit.dirX * slide, stall.y, pz + hit.dirZ * slide)
  return out.premultiply(_t).multiply(base)
}

/**
 * Level 1's runaway wheel (#1372): the big Ferris wheel on its stand until 30 s, then its plan (`runawayWheel.ts`) on the
 * ride's distance: the stand left leaning, the wheel rolling with its gondolas folded in, the stalls it reaches tipped over.
 * It draws in place of the big wheel and the stalls it hits (`Features.tsx`, `Decorations.tsx`); nothing raycasts it.
 */
export default function RunawayWheel({
  track,
  roll,
  stalls,
  groundFn,
  lampGlow = 0,
}: {
  track: ArcTable
  roll: RunawayRoll
  stalls: readonly Stall[]
  groundFn: HeightFunction
  lampGlow?: number
}) {
  const r = RUNAWAY_WHEEL.radius
  const angles = useMemo(() => gondolaAngles(GONDOLAS), [])
  const assets = useMemo(() => ferrisWheelAssets(r, angles), [r, angles])
  const stallAssets = useMemo(() => ({ geometries: buildStallGeometries(), ...createStallMaterials() }), [])
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets])
  useEffect(
    () => () => {
      stallAssets.geometries.forEach((g) => (g.neutral.dispose(), g.accent.dispose()))
      stallAssets.neutral.dispose()
      stallAssets.accent.dispose()
    },
    [stallAssets],
  )
  useEffect(() => {
    setLampGlow(assets.tinted, 0.45 * lampGlow)
    setLampGlow(stallAssets.neutral, 0.18 * lampGlow)
    setLampGlow(stallAssets.accent, 0.18 * lampGlow)
  }, [assets, stallAssets, lampGlow])

  const tipped = useMemo<TippedGroup[]>(
    () =>
      stallAssets.geometries
        .map((geometry, v) => {
          const hits = roll.hits.filter((h) => stalls[h.index].variant === v)
          return {
            hits,
            slots: hits.map((h) => roll.hits.indexOf(h)),
            base: hits.map((h) => yawScaleMatrix(stalls[h.index], stalls[h.index].yaw)),
            geometry,
            colors: paletteColors(hits.map((h) => stalls[h.index].color)),
            meshes: [null, null],
          }
        })
        .filter((g) => g.hits.length > 0),
    [roll, stalls, stallAssets],
  )

  const standRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<THREE.Group>(null)
  const spinRef = useRef<THREE.Group>(null)
  const frames = useRef<THREE.InstancedMesh>(null)
  const cabins = useRef<THREE.InstancedMesh>(null)
  const state = useMemo(() => ({ phase: -1, idle: 0, tips: roll.hits.map(() => -1), pose: {} as WheelPose }), [roll])
  const ground = groundFn(RUNAWAY_WHEEL.x, RUNAWAY_WHEEL.z)

  /** Gondolas round the rim at `spin`, hanging upright, or `fold` of the way to pinned along their spoke, toward the hub. */
  const placeGondolas = useCallback(
    (spin: number, fold: number) => {
      const f = frames.current
      const c = cabins.current
      if (!f || !c) return
      for (let i = 0; i < angles.length; i++) {
        const a = angles[i] + spin
        const lean = Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))
        _m.makeRotationZ(fold * lean).setPosition(Math.cos(a) * r, Math.sin(a) * r, 0)
        f.setMatrixAt(i, _m)
        c.setMatrixAt(i, _m)
      }
      f.instanceMatrix.needsUpdate = true
      c.instanceMatrix.needsUpdate = true
    },
    [angles, r],
  )

  const setCabins = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      cabins.current = mesh
      if (!mesh) return
      paintCabins(mesh, angles.length)
      placeGondolas(0, 0)
      // Round the hub, upright or folded: this sphere bounds them for good.
      mesh.computeBoundingSphere()
      frames.current?.computeBoundingSphere()
    },
    [angles, placeGondolas],
  )

  // Set up standing; the frame loop tips them from there.
  const tippedRefs = useMemo(() => {
    const setTipped = (group: TippedGroup, part: 0 | 1) => (mesh: THREE.InstancedMesh | null) => {
      group.meshes[part] = mesh
      if (!mesh) return
      group.slots.forEach((slot) => (state.tips[slot] = -1))
      group.hits.forEach((_h, i) => {
        mesh.setMatrixAt(i, group.base[i])
        if (part === 1) mesh.setColorAt(i, group.colors[i])
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    return tipped.map((group) => [setTipped(group, 0), setTipped(group, 1)] as const)
  }, [tipped, state])

  useFrame((_, delta) => {
    const stand = standRef.current
    const body = bodyRef.current
    const spin = spinRef.current
    if (!stand || !body || !spin) return
    const u = rollPhase(roll, distanceAtT(track, rideProgress()))
    const last = state.phase
    state.phase = u
    // On its stand it turns as the other wheels do.
    if (u <= 0) state.idle += ROTATION_SPEED * feedbackSeconds(delta)
    const pose = wheelPose(roll, u, groundFn, state.pose)
    stand.rotation.z = pose.standLean
    body.position.set(pose.x, pose.y, pose.z)
    body.rotation.set(pose.lean, pose.yaw, 0)
    spin.rotation.z = state.idle + pose.spin
    placeGondolas(spin.rotation.z, pose.fold)

    const lastTravel = wheelPose(roll, last, groundFn, _lastPose).travel
    const ride = u - last <= MAX_PHASE_STEP && u > last
    for (let k = 0; k < tipped.length; k++) {
      const group = tipped[k]
      for (let i = 0; i < group.hits.length; i++) {
        const hit = group.hits[i]
        const tip = stallTip(hit, pose.travel)
        const slot = group.slots[i]
        if (tip === state.tips[slot]) continue
        if (ride && state.tips[slot] <= 0 && tip > 0) {
          const s = stalls[hit.index]
          _at.set(s.x, s.y + 8, s.z)
          getExplosionPool()?.explode(_at, PARK_DUST_DEATH_STYLE)
          sfx().kill(0, 'crunch', placeSound(_at))
        }
        state.tips[slot] = tip
        tipMatrix(stalls[hit.index], group.base[i], hit, tip, _m)
        for (let m = 0; m < group.meshes.length; m++) {
          const mesh = group.meshes[m]
          if (!mesh) continue
          mesh.setMatrixAt(i, _m)
          mesh.instanceMatrix.needsUpdate = true
        }
      }
    }
    if (!ride) return
    if (last <= 0 && u > 0) {
      _at.set(RUNAWAY_WHEEL.x, ground + STAND_HUB, RUNAWAY_WHEEL.z)
      getExplosionPool()?.explode(_at, AXLE_STEAM_DEATH_STYLE)
      sfx().kill(1, 'snap', placeSound(_at))
    }
    const crash = CRASH_AT * roll.path.length
    if (lastTravel < crash && pose.travel >= crash) {
      _at.set(pose.x - Math.cos(pose.yaw) * r * 0.8, pose.y - r + 30, pose.z + Math.sin(pose.yaw) * r * 0.8)
      getExplosionPool()?.explode(_at, PARK_DUST_DEATH_STYLE)
      eventBus.emit(CAMERA_TRAUMA_EVENT, CRASH_TRAUMA, CRASH_TRAUMA_MS)
      sfx().kill(1, 'crunch', placeSound(_at))
    } else if (Math.floor(pose.travel / THUD_EVERY) > Math.floor(lastTravel / THUD_EVERY)) {
      _at.set(pose.x, pose.y - r, pose.z)
      sfx().kill(0, 'crunch', placeSound(_at))
    }
  })

  return (
    <>
      <group ref={standRef} position={[RUNAWAY_WHEEL.x, ground, RUNAWAY_WHEEL.z]}>
        <mesh geometry={assets.frame} material={assets.painted} />
      </group>
      <group ref={bodyRef} rotation-order="YXZ" position={[RUNAWAY_WHEEL.x, ground + STAND_HUB, RUNAWAY_WHEEL.z]}>
        <group ref={spinRef}>
          <mesh geometry={assets.wheel} material={assets.painted} />
        </group>
        <instancedMesh ref={frames} args={[assets.gondolaFrame, assets.painted, angles.length]} />
        <instancedMesh ref={setCabins} args={[assets.cabin, assets.tinted, angles.length]} />
      </group>
      {tipped.map((group, k) => (
        <group key={k}>
          <instancedMesh ref={tippedRefs[k][0]} args={[group.geometry.neutral, stallAssets.neutral, group.hits.length]} frustumCulled={false} />
          <instancedMesh ref={tippedRefs[k][1]} args={[group.geometry.accent, stallAssets.accent, group.hits.length]} frustumCulled={false} />
        </group>
      ))}
    </>
  )
}

