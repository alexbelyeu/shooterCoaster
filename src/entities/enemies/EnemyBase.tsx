import { useRef, useState, useCallback, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGameStore } from '@/store/useGameStore'
import { gameTime } from '@/core/gameClock'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import type { EnemyType } from '@/types/level'
import { registerE2EEnemy, unregisterE2EEnemy } from '@/testing/e2eState'
import { PHOTO_SUBJECT } from '@/canvas/ridePhotoPose.hot'
import { entryPoint, type FormationMotion } from '@/entities/spawning/spawnPlacement'
import type { Vec3 } from '@/utils/vec3'
import type { WallSlot } from '@/entities/spawning/enemyPlacement'
import type { SwimOrbit } from '@/entities/spawning/swimOrbit'
import type { EnemyFloor } from '@/entities/spawning/darkFloor'
import type { SandWake } from '@/entities/spawning/sandWake'
import type { Squad } from '@/entities/spawning/surveillance'
import type { BridgeSlot } from '@/levels/environments/biomes/jungle/ropeBridge'
import { DEATH_STYLES, type DeathStyle } from '@/effects/deathStyles'
import { createKillPop, finishKillPop, startKillPop, tickKillPop, type KillBonus } from './killPop'
import { hitBystander } from '@/combat/bystanderHit'

export interface EnemyProps {
  id: string
  spawnPosition: THREE.Vector3
  type: EnemyType
  scoreValue: number
  radius: number
  onKill: (id: string) => void
  /** Fly in from `entry.from` to `spawnPosition` first. */
  entry?: EnemyEntry
  /** A formation member's motion after its entry. */
  motion?: FormationMotion
  wall?: WallSlot
  /** A swimmer's circle through `spawnPosition`, placed clear of the world (`spawning/swimOrbit.ts`). */
  orbit?: SwimOrbit
  /** Stands on this floor (a dark section's, `spawning/darkFloor.ts`, facing down it; or a perch's height, `spawning/perch.ts`) instead of the terrain. */
  floor?: EnemyFloor
  /** Travels under the sand to `spawnPosition` first (#1361, `spawning/sandWake.ts`). */
  wake?: SandWake
  /** Hunts with its wave's squad (#1404, level 7's Spotted!, `entities/spawning/surveillance.ts`); `spotter`: it carries the searchlight. */
  squad?: Squad
  spotter?: boolean
  /** It got away unshot (a climber topped out): gone, unscored. */
  onEscape?: (id: string) => void
  /** Not a target (#518): a hit costs the penalty and the combo (`combat/bystanderHit.ts`), never a kill. */
  bystander?: boolean
  /** A bonus, no enemy (the hidden golden target, #1304): hit and scored like one, but the radar, aim assist and e2e counts treat it apart (`kind: 'bonus'`). */
  bonus?: boolean
  /** Stands on level 8's rope bridge at this spot (#1417, `biomes/jungle/ropeBridge.ts`) and falls with it when it is cut. */
  bridge?: BridgeSlot
  /** A balloon's callable colour (the Barker's Call, #1367), dealt by the spawner in wave order (`barkerCall.ts` `balloonColour`). */
  colour?: number
}

export interface EnemyEntry {
  from: Vec3
  /** Radians the path unwinds around the vertical axis through `from`. */
  spin: number
  seconds: number
}

interface EnemyBaseProps extends EnemyProps {
  children: React.ReactNode
  updatePosition: (
    mesh: THREE.Object3D,
    spawnPos: THREE.Vector3,
    time: number,
    delta: number,
  ) => void | 'escaped' | 'fell' | 'doomed'
  /** Its hit reaction (#463): called once as it is shot, to pose it for the kill pop (an imp throws its arms up). */
  onHit?: () => void
  /** Points over `scoreValue` the hit earns and its popup's label, asked as it is shot (a sand wake unearthed, #1361). */
  killBonus?: () => KillBonus | null
  /** Its burst instead of its type's (a golden balloon pops in gold). */
  deathStyle?: DeathStyle
  /** Game seconds after it mounts that it appears (a swarm's later group, #928): hidden, no target and still until then. */
  after?: number
  /** Its base points at the moment it is hit, instead of `scoreValue` (a called balloon pays double, #1367). */
  pointsAtHit?: () => number
}

/**
 * Shared base for all enemy types.
 * Handles visibility, collision registration, formation entry and death.
 * An entering enemy is not a collision target until it reaches its slot, so touch aim assist never snaps to one still flying in.
 * One that comes `after` a while is hidden, still and no target until then.
 *
 * Death is the shared kill pop (`killPop.ts`): on hit the enemy is scored immediately, stops moving and
 * flashes white at 1.2x scale for ENEMY_HIT_FLASH_MS (game time); then it emits
 * 'enemy:killed', plays its type's death effect (`effects/deathStyles.ts`) and unmounts.
 * An enemy whose `updatePosition` returns 'escaped' unmounts at once, unscored, through `onEscape`; 'fell', it is killed
 * where it is, scored with its `killBonus` like a shot one (a rider of level 8's cut rope bridge, #1417); 'doomed', it
 * stops being a target and goes on moving until it falls, so the model player spends no shot on a kill already made.
 * A bystander is shot like an enemy but puffs out at once through `hitBystander`, with no kill pop.
 */
export default function EnemyBase({
  id,
  type,
  spawnPosition,
  scoreValue,
  radius,
  onKill,
  onEscape,
  bystander = false,
  bonus = false,
  entry,
  children,
  updatePosition,
  onHit,
  killBonus,
  deathStyle = DEATH_STYLES[type],
  after = 0,
  pointsAtHit,
  colour,
}: EnemyBaseProps) {
  const meshRef = useRef<THREE.Group>(null)
  const [alive, setAlive] = useState(true)
  const aliveRef = useRef(true)
  const entryT = useRef(entry ? 0 : 1)
  const clockAt = useRef<number | null>(null)
  const [entered, setEntered] = useState(!entry)
  const waitLeft = useRef(after)
  const [waiting, setWaiting] = useState(after > 0)
  // Mount-time only: a re-render (e.g. `entered` flipping) must not move the enemy back.
  const [startPosition] = useState((): [number, number, number] => {
    const p = entry?.from ?? spawnPosition
    return [p.x, p.y, p.z]
  })

  // Dying between the hit and the explosion.
  const pop = useRef(createKillPop()).current

  const kill = useCallback(() => {
    if (!aliveRef.current) return
    aliveRef.current = false
    unregisterCollisionTarget(id)
    const bonus = killBonus?.()
    onHit?.()
    pop.label = bonus?.label
    startKillPop(pop, meshRef.current, (pointsAtHit ? pointsAtHit() : scoreValue) + (bonus?.points ?? 0))
  }, [id, scoreValue, pointsAtHit, onHit, killBonus, pop])

  /** End of the kill pop: explosion, events, unmount. */
  const finishKill = useCallback(() => {
    const group = meshRef.current
    if (group) {
      finishKillPop(pop, group, group.position.clone(), deathStyle, { label: pop.label })
      onKill(id)
    }
    setAlive(false)
  }, [id, deathStyle, onKill, pop])

  const spare = useCallback(() => {
    if (!aliveRef.current) return
    aliveRef.current = false
    unregisterCollisionTarget(id)
    if (meshRef.current) hitBystander(id, type, meshRef.current.position)
    setAlive(false)
  }, [id, type])

  // Register with CollisionManager
  const deadPos = useRef(new THREE.Vector3(0, -9999, 0)).current
  useEffect(() => {
    if (!entered || waiting) return
    const getPosition = () => meshRef.current?.position ?? deadPos
    registerCollisionTarget({
      id,
      getPosition,
      radiusSq: radius * radius,
      onHit: bystander ? spare : kill,
      ...(bystander ? { kind: 'bystander' as const } : bonus ? { kind: 'bonus' as const } : {}),
    })
    return () => unregisterCollisionTarget(id)
  }, [id, radius, kill, spare, bystander, bonus, entered, waiting])

  // Unregister when dead
  useEffect(() => {
    if (!alive) {
      unregisterCollisionTarget(id)
    }
  }, [alive, id])

  // e2e readability probe (no-op unless ?e2e=1)
  useEffect(() => {
    if (!alive || waiting || !meshRef.current) return
    registerE2EEnemy(id, bonus ? 'bonus' : type, meshRef.current, colour)
    return () => unregisterE2EEnemy(id)
  }, [alive, waiting, id, type, bonus, colour])

  useFrame(() => {
    const { phase, timeScale } = useGameStore.getState()
    if (!meshRef.current || phase !== 'playing') return
    if (timeScale === 0) return
    // The fly-in and the motion run on the game clock, the one the waves are timed on (#469: on the frame's own
    // delta, a smoke run stepping level time had its enemies arrive seconds of level time late on a fast runner).
    const now = gameTime()
    const moved = Math.max(0, now - (clockAt.current ?? now))
    clockAt.current = now

    if (waitLeft.current > 0) {
      waitLeft.current -= moved
      if (waitLeft.current > 0) return
      // Its first pose before the frame it shows in.
      setWaiting(false)
    }
    if (entry && entryT.current < 1) {
      entryT.current = Math.min(1, entryT.current + moved / entry.seconds)
      entryPoint(meshRef.current.position, entry.from, spawnPosition, entryT.current, entry.spin)
      if (entryT.current === 1) setEntered(true)
    } else if (aliveRef.current) {
      // Game time, not the render clock, so a pause never jumps an orbiting enemy.
      const outcome = updatePosition(meshRef.current, spawnPosition, now, moved)
      if (outcome === 'fell') kill()
      else if (outcome === 'doomed') unregisterCollisionTarget(id)
      else if (outcome === 'escaped') {
        aliveRef.current = false
        unregisterCollisionTarget(id)
        setAlive(false)
        onEscape?.(id)
      }
    } else if (tickKillPop(pop, moved)) {
      // Frozen in the white pop until it is over.
      finishKill()
    }
  })

  if (!alive) return null

  return (
    <group ref={meshRef} name={PHOTO_SUBJECT} position={startPosition} visible={!waiting}>
      {children}
    </group>
  )
}
