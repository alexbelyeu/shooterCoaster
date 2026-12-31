import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import type { KillBonus } from './killPop'
import { useEnemyRandom } from './enemyRandom'
import { flyBack } from './leftBehind.hot'
import { useGameStore } from '@/store/useGameStore'
import type { DeathStyle } from '@/effects/deathStyles'
import { setFlashMaterial } from './hitFlash'
import { useMarch } from './useMarch'
import { useSlipAway } from './useSlipAway'
import type { SlipAway } from './slipAway.hot'
import { CARRION_STAGE, atSupper, carrionPose, createCarrion, joinFlock, leaveFlock, postCrow, type CarrionPose } from './carrion.hot'
import { BIRD_EYE_MAT, CROW_FLINCH_MAT, createBirdFeatherMaterial, birdWingPose, type FeatherShade } from './birdEnemyAssets'
import { useDispose } from '../../levels/environments/shared/useDispose'

/** Flap rates (radians of flap phase per game second) while hovering and in a dive. */
const CROW_FLAP_HOVER = 4.5
const CROW_FLAP_DIVE = 8

/** The rider's look this frame, shared: one bird reads it at a time. */
const LOOK = new THREE.Vector3()
/** A bird's pose down at a kill this frame, shared the same way. */
const CARRION_POSE: CarrionPose = { x: 0, y: 0, z: 0, heading: 0 }
/** Wings (arm, hand) standing at a kill: the arm raised, the hand hanging, a crow mantling over the body. */
const MANTLE_ARM = -0.7
const MANTLE_HAND = 1.6

const tagFlinch = (mesh: THREE.Mesh | null) => {
  if (mesh) setFlashMaterial(mesh, CROW_FLINCH_MAT)
}

type FlapBirdProps = EnemyProps & {
  deathStyle?: DeathStyle
  /** Climbs out of the frame, unscored, once seen this long (the crow, #1059); without it, it stays. */
  flee?: SlipAway
  /** Answers a scorpion's kill nearby (the crow, #1366, `carrion.hot.ts`): spirals down to it, stands, lifts off. */
  carrion?: boolean
  /**
   * Flies it this frame instead of its own flight when it answers a heading in plan (radians, atan2 of z over x): a
   * toucan's run with a spider clutch (#1612, `toucanCarry.hot.ts`). Its slip away waits while it does.
   */
  steer?: (position: THREE.Vector3, delta: number) => number | null
  onHit?: () => void
  killBonus?: () => KillBonus | null
} & (
  | {
      /** Its feathers, painted, with the crow's wings (`aWing`), and its unlit eyes. */
      body: THREE.BufferGeometry
      eyes: THREE.BufferGeometry
      /** What daylight gives its shaded feathers up close; none for a bird bright enough without it. */
      shade?: FeatherShade
    }
  | {
      /** A rigged model in their place (the Blender crow, `BlenderCrow.tsx`), posed by `pose` from the flap phase each frame. */
      model: ReactNode
      pose: (phase: number) => void
    }
)

/**
 * A bird with the crow's wings: painted feathers and eyes in two draw calls (the crow, the toucan), or a rigged `model` (the Blender crow, the skua) posed by `pose`; painted wings flap in the
 * feather material's vertex shader. It takes turns hovering (slow flap, body bob) and diving (fast flap, nose down),
 * banking into its sway. One the rider has gone past unshot flies back round in front of it (`flyBack`; every bird
 * flies in a formation wave, placed ahead of the rider for that stretch alone). With `flee`, one left too long once seen
 * climbs out of the frame instead, unscored, and never flies back. With `carrion`, it answers a scorpion's kill nearby.
 */
export default function FlapBird(props: FlapBirdProps) {
  const pose = 'model' in props ? props.pose : undefined
  const { steer } = props
  // One speed for the whole flock, or its V stretches apart.
  const { heading, moving } = useMarch(props.motion)
  const own = useEnemyRandom(props.id, (rng) => ({
    angle: rng() * Math.PI * 2, speed: 0.4 + rng() * 0.6, flapOffset: rng() * Math.PI * 2,
  }))
  const moveAngle = heading ?? own.angle
  const moveSpeed = heading === undefined ? own.speed : 0.7
  const { flapOffset } = own
  // The sway's share across the bird's heading (local +x): its bank follows it.
  const sway = Math.sin(moveAngle) - 0.5 * Math.cos(moveAngle)
  const flap = useMemo(() => ({ value: new THREE.Vector2() }), [])
  // Only the painted-feather bird draws it; a rigged `model` brings its own materials.
  const isModel = 'model' in props
  const shade = 'model' in props ? undefined : props.shade
  const featherMat = useMemo(() => (isModel ? null : createBirdFeatherMaterial(flap, shade)), [flap, isModel, shade])
  useDispose(featherMat)
  const rigRef = useRef<THREE.Group>(null)
  const phase = useRef(flapOffset)
  const camera = useThree((s) => s.camera)
  // Its fly-back state, and where the rider's eye was last frame: a bird flying back outpaces the ride.
  const back = useMemo(() => ({ flying: false, lastEye: camera.position.clone(), fled: 0 }), [camera])
  const flee = useSlipAway(props.flee)
  const carrion = useMemo(() => (props.carrion ? createCarrion(flapOffset / (Math.PI * 2)) : null), [props.carrion, flapOffset])
  useEffect(() => {
    if (!carrion) return
    joinFlock(carrion)
    return () => leaveFlock(carrion)
  }, [carrion])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number, delta: number) => {
      const dt = delta * 60
      const wobble = Math.sin(time * 1.5) * 0.3
      const rode = back.lastEye.distanceTo(camera.position)
      back.lastEye.copy(camera.position)
      const rig = rigRef.current
      const steered = steer ? steer(mesh.position, delta) : null
      if (steered !== null) {
        flee(mesh.position, time, true)
        back.flying = false
        mesh.rotation.y = moveAngle - steered
        phase.current += delta * CROW_FLAP_DIVE
        if (pose) pose(phase.current)
        else birdWingPose(phase.current, flap.value)
        if (rig) {
          rig.rotation.x = 0.2
          rig.rotation.z = 0
          rig.position.y = 0
        }
        return
      }
      const stage = carrion ? carrionPose(carrion, time, CARRION_POSE) : CARRION_STAGE.none
      mesh.userData.trick = atSupper(stage) ? 1 : 0
      if (stage !== CARRION_STAGE.none) {
        // Down at a kill: its slip away waits, and it flies back from wherever it lifts off.
        flee(mesh.position, time, true)
        back.flying = false
        mesh.position.set(CARRION_POSE.x, CARRION_POSE.y, CARRION_POSE.z)
        mesh.rotation.y = moveAngle - CARRION_POSE.heading
        const ground = stage === CARRION_STAGE.ground
        // A glide down on slow beats, nose down; standing, mantling; lifting off, beating hard, nose up.
        phase.current += delta * (stage === CARRION_STAGE.lift ? CROW_FLAP_DIVE * 1.5 : CROW_FLAP_HOVER * 0.5)
        if (ground) flap.value.set(MANTLE_ARM, MANTLE_HAND)
        else birdWingPose(phase.current, flap.value)
        if (rig) {
          rig.rotation.x = stage === CARRION_STAGE.spiral ? 0.4 : ground ? 0.2 : -0.25
          rig.rotation.z = stage === CARRION_STAGE.spiral ? -0.5 : 0
          rig.position.y = 0
        }
        return
      }
      // None starts back during the boss fight: the rider's shots belong to the boss then.
      const fled = flee(mesh.position, time)
      if (fled < 0) return 'escaped'
      mesh.position.y += fled - back.fled
      back.fled = fled
      // A fleeing bird stops flying back, even mid-flight: the fly-back's pull toward the eye would cancel the climb.
      if (fled > 0) back.flying = false
      if (carrion) postCrow(carrion, mesh.position.x, mesh.position.y, mesh.position.z, fled > 0, time)
      const game = useGameStore.getState()
      const start = game.bossArrivedAt === null || game.bossSeconds !== null
      const facing = (fled === 0 ? flyBack(back, mesh.position, camera.position, camera.getWorldDirection(LOOK), delta, rode, start) : null) ?? moveAngle
      if (!back.flying) {
        const speed = moving() ? moveSpeed : 0
        mesh.position.x += (Math.cos(moveAngle) * speed + wobble) * dt
        mesh.position.z += (Math.sin(moveAngle) * speed + wobble * 0.5) * dt
      }
      mesh.position.y += Math.sin(time * 2 + flapOffset) * 0.05 * dt
      // Its model faces `moveAngle`: the base turns it to the heading it flies back on.
      mesh.rotation.y = moveAngle - facing

      const dive = 0.5 + 0.5 * Math.sin(time * 0.7 + flapOffset)
      phase.current += delta * (CROW_FLAP_HOVER + (CROW_FLAP_DIVE - CROW_FLAP_HOVER) * dive)
      if (pose) pose(phase.current)
      else birdWingPose(phase.current, flap.value)

      if (rig) {
        rig.rotation.x = 0.1 + 0.25 * dive
        rig.rotation.z = -0.5 * sway * Math.cos(time * 1.5)
        // The body rises on each downstroke, most while hovering.
        rig.position.y = -0.35 * (1 - dive) * Math.cos(phase.current)
      }
    },
    [moveAngle, moveSpeed, moving, flapOffset, flap, sway, camera, back, pose, flee, carrion, steer],
  )

  return (
    <EnemyBase {...props} updatePosition={updatePosition}>
      <group scale={[8, 8, 8]} rotation={[0, -moveAngle + Math.PI / 2, 0]}>
        <group ref={rigRef}>
          {'model' in props ? props.model : (
            <>
              <mesh ref={tagFlinch} geometry={props.body} material={featherMat ?? undefined} />
              <mesh geometry={props.eyes} material={BIRD_EYE_MAT} />
            </>
          )}
        </group>
      </group>
    </EnemyBase>
  )
}
