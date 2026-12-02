import { useCallback, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { gameClockStep } from '@/core/gameClock'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import {
  BOSS_DEFEAT_DEATH_STYLE, GUARDIAN_BREAK_DEATH_STYLE, GUARDIAN_DUST_CLOUD_DEATH_STYLE, GUARDIAN_DUST_DEATH_STYLE,
  GUARDIAN_PART_DEATH_STYLE, RUBBLE_DEATH_STYLE,
} from '@/effects/deathStyles'
import { GUARDIAN_SITE } from '@/levels/environments/biomes/jungle/config'
import BossBase, { type BossFrame, type BossProps } from './BossBase'
import type { WeakPointSpec } from './bossModel'
import { GUARDIAN_BODY } from './bossBodies'
import { useBossProjectiles, type BossProjectileKind } from './bossProjectiles'
import { GUARDIAN_RUBBLE, TEMPLE_GUARDIAN } from './bossSpecs'
import {
  GUARDIAN_ARM_GEO, GUARDIAN_BODY_GEO, GUARDIAN_GLYPH_MAT, GUARDIAN_GLYPH_OPEN_GEO, GUARDIAN_GLYPH_SHUT_GEO, GUARDIAN_JAW_AT,
  GUARDIAN_JAW_GEO, GUARDIAN_RUBBLE_GEO, GUARDIAN_STONE_MAT,
} from './guardianAssets'
import {
  GUARDIAN_BREAK_POINTS, GUARDIAN_DEFEAT, GUARDIAN_DUST_ALONG, GUARDIAN_LEAN, GUARDIAN_RUBBLE_FLIGHT, GUARDIAN_SCALE,
  crumbleSink, crumbleTilt, guardianShut, jawAngle, leanTarget, riseOffset, slamImpactBetween, slamRaise,
} from './guardianMotion.hot'

const B = GUARDIAN_BODY
const SIDES = [1, -1] as const
const WEAK_POINTS = TEMPLE_GUARDIAN.weakPoints
/** Its arms' swing about the shoulder: fists on the ground in front at rest, over its head raised. */
const ARM_REST = -0.75
const ARM_RAISED = -2.6
/** Each glyph's size: the chest's biggest, the eyes' smallest. */
const GLYPH_SCALE: Record<string, number> = { 'chest-l': 1, 'chest-r': 1, 'eye-l': 0.62, 'eye-r': 0.62, brow: 0.78 }
const TURN_TAU = 0.8
const RISE_TRAUMA = [0.45, 900] as const
const SLAM_TRAUMA = [0.3, 350] as const
const RUBBLE_TRAUMA = [0.22, 260] as const
const BREAK_TRAUMA = [0.7, 1200] as const
/** The tell: dust raining over where it will wake, and the ground rumbling. */
const TELL_DUST_EVERY_S = 0.3
const TELL_RUMBLE_EVERY_S = 0.6
const TELL_RUMBLE = [0.12, 500] as const
const EXIT_SECONDS = GUARDIAN_DEFEAT.breakS + GUARDIAN_DEFEAT.sinkS + 0.4

const _cam = new THREE.Vector3()
const _p = new THREE.Vector3()

function burst(at: THREE.Vector3, style = GUARDIAN_DUST_DEATH_STYLE, trauma?: readonly [number, number]) {
  getExplosionPool()?.explode(at, style)
  if (trauma) eventBus.emit(CAMERA_TRAUMA_EVENT, trauma[0], trauma[1])
}

const RUBBLE: BossProjectileKind = {
  flight: GUARDIAN_RUBBLE_FLIGHT,
  score: GUARDIAN_RUBBLE.score,
  radius: GUARDIAN_RUBBLE.radius,
  deathStyle: RUBBLE_DEATH_STYLE,
  spin: { x: 2, xPerSlot: 1, y: 1.5, yPerSlot: 0.4 },
  passTrauma: RUBBLE_TRAUMA,
}

/**
 * Jungle Ruins finale (#1180): a carved stone colossus tears out of a buried temple dead ahead of the finale's straight
 * (`GUARDIAN_SITE`) and leans over the track. Shoot its gold glyphs, chest, eyes, then brow, each open only between its
 * slams; the rubble each slam hurls is a bonus kill. On defeat it crumbles into the ground in a cloud of dust.
 */
export default function TempleGuardian(props: BossProps) {
  const { id, groundFn, incoming, active } = props
  const camera = useThree((s) => s.camera)
  const armRefs = useRef<(THREE.Group | null)[]>([null, null])
  const fistRefs = useRef<(THREE.Group | null)[]>([null, null])
  const jawRef = useRef<THREE.Group>(null)
  const rubble = useBossProjectiles(id, RUBBLE)

  const [tellStep] = useState(gameClockStep)
  const sim = useMemo(
    () => ({
      ground: 0,
      placed: false,
      yaw: 0,
      lean: 0,
      throws: 0,
      tell: -1,
      nextDust: 0,
      nextRumble: 0,
      broke: false,
      dusted: false,
    }),
    [],
  )

  // The tell: dust raining over the site and the ground rumbling. Runs before BossBase's frame does.
  useFrame(() => {
    if (!incoming || active) return
    // Game time, like BossBase: a pause or the end of the run holds it, slow-mo slows it.
    sim.tell = Math.max(0, sim.tell) + tellStep()
    const ground = groundFn(GUARDIAN_SITE.x, GUARDIAN_SITE.z)
    if (sim.tell >= sim.nextDust) {
      const k = Math.round(sim.nextDust / TELL_DUST_EVERY_S)
      sim.nextDust += TELL_DUST_EVERY_S
      _p.set(GUARDIAN_SITE.x + Math.sin(k * 2.4) * 320, ground + 520 + Math.cos(k * 1.7) * 120, GUARDIAN_SITE.z + Math.cos(k * 2.4) * 200)
      burst(_p)
    }
    if (sim.tell >= sim.nextRumble) {
      sim.nextRumble += TELL_RUMBLE_EVERY_S
      eventBus.emit(CAMERA_TRAUMA_EVENT, TELL_RUMBLE[0], TELL_RUMBLE[1])
    }
  })

  const move = useCallback(
    ({ root, dt, age, sinceDefeat, retract }: BossFrame) => {
      const fighting = sinceDefeat < 0
      camera.getWorldPosition(_cam)
      const { x, z } = GUARDIAN_SITE
      if (!sim.placed) sim.ground = groundFn(x, z)

      // Every glyph shut while it tears out and through each slam (#1059).
      const shut = fighting && guardianShut(age)
      for (let i = 0; i < WEAK_POINTS.length; i++) retract(WEAK_POINTS[i].id, shut)

      const raise = fighting ? slamRaise(age) : 0
      const target = Math.atan2(_cam.x - x, _cam.z - z)
      sim.yaw = sim.placed ? sim.yaw + Math.atan2(Math.sin(target - sim.yaw), Math.cos(target - sim.yaw)) * (1 - Math.exp(-dt / TURN_TAU)) : target
      sim.lean += ((fighting ? leanTarget(age, raise) : 0) - sim.lean) * (1 - Math.exp(-dt / GUARDIAN_LEAN.tau))
      root.scale.setScalar(GUARDIAN_SCALE)
      root.rotation.order = 'YXZ'
      root.rotation.y = sim.yaw
      root.rotation.x = sim.lean + crumbleTilt(sinceDefeat)
      root.position.set(x, sim.ground + riseOffset(age) + crumbleSink(sinceDefeat), z)
      if (!sim.placed) {
        sim.placed = true
        burst(_p.set(x, sim.ground + 80, z), GUARDIAN_BREAK_DEATH_STYLE, RISE_TRAUMA)
      }

      const jaw = jawRef.current
      if (jaw) jaw.rotation.x = fighting ? jawAngle(age) : 0.1
      for (let i = 0; i < 2; i++) {
        const arm = armRefs.current[i]
        if (!arm) continue
        arm.rotation.x = ARM_REST + raise * (ARM_RAISED - ARM_REST)
        arm.rotation.z = SIDES[i] * (0.12 + 0.1 * Math.max(0, raise))
      }

      // A slam's impact: the ground jolts, dust bursts off its fists and each fist hurls a block at the rider.
      if (fighting && slamImpactBetween(age - dt, age)) {
        eventBus.emit(CAMERA_TRAUMA_EVENT, SLAM_TRAUMA[0], SLAM_TRAUMA[1])
        for (let i = 0; i < 2; i++) {
          const fist = fistRefs.current[i]
          if (!fist) continue
          burst(fist.getWorldPosition(_p))
          if (sim.throws < GUARDIAN_RUBBLE.max && rubble.launch(fist, SIDES[i])) sim.throws++
        }
      }

      rubble.step(dt, camera)

      // Defeat: it cracks into blocks and moss, then the dust of its fall rolls out over the ride.
      if (!fighting && !sim.broke && sinceDefeat >= GUARDIAN_DEFEAT.breakS) {
        sim.broke = true
        for (const p of GUARDIAN_BREAK_POINTS) burst(_p.set(p[0], p[1], p[2]).applyMatrix4(root.matrixWorld), GUARDIAN_BREAK_DEATH_STYLE)
        eventBus.emit(CAMERA_TRAUMA_EVENT, BREAK_TRAUMA[0], BREAK_TRAUMA[1])
      }
      if (!fighting && !sim.dusted && sinceDefeat >= GUARDIAN_DEFEAT.dustS) {
        sim.dusted = true
        for (const f of GUARDIAN_DUST_ALONG) burst(_p.set(x, sim.ground + 200, z).lerp(_cam, f), GUARDIAN_DUST_CLOUD_DEATH_STYLE)
      }
    },
    [camera, groundFn, sim, rubble],
  )

  const renderWeakPoint = useCallback((w: WeakPointSpec, exposed: boolean) => {
    const s = GLYPH_SCALE[w.id] ?? 1
    return exposed
      ? <mesh geometry={GUARDIAN_GLYPH_OPEN_GEO} material={GUARDIAN_GLYPH_MAT} scale={s} />
      : <mesh geometry={GUARDIAN_GLYPH_SHUT_GEO} material={GUARDIAN_STONE_MAT} scale={s} />
  }, [])

  const body = (
    <>
      <mesh geometry={GUARDIAN_BODY_GEO} material={GUARDIAN_STONE_MAT} />
      <group ref={jawRef} position={GUARDIAN_JAW_AT}>
        <mesh geometry={GUARDIAN_JAW_GEO} material={GUARDIAN_STONE_MAT} />
      </group>
      {SIDES.map((side, i) => (
        <group key={`arm-${side}`} ref={(g) => { armRefs.current[i] = g }} position={[side * B.shoulder[0], B.shoulder[1], B.shoulder[2]]}>
          <mesh geometry={GUARDIAN_ARM_GEO} material={GUARDIAN_STONE_MAT} />
          {/* Its fist, where the rubble leaves from. */}
          <group ref={(g) => { fistRefs.current[i] = g }} position={[0, -B.armLength - 50, 60]} />
        </group>
      ))}
    </>
  )

  return (
    <BossBase
      {...props}
      spec={TEMPLE_GUARDIAN}
      move={move}
      body={body}
      renderWeakPoint={renderWeakPoint}
      exitSeconds={EXIT_SECONDS}
      defeatBurst={BOSS_DEFEAT_DEATH_STYLE}
      deathStyle={GUARDIAN_PART_DEATH_STYLE}
    >
      <instancedMesh ref={rubble.ref} args={[GUARDIAN_RUBBLE_GEO, GUARDIAN_STONE_MAT, GUARDIAN_RUBBLE_FLIGHT.pool]} visible={active} frustumCulled={false} count={0} />
    </BossBase>
  )
}
