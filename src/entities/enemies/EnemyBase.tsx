import { useRef, useState, useCallback, useEffect, useContext, useMemo } from 'react'
import { smallShare } from './enemyReadability'
import { hitRadiusOf } from './hitRadius'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { houseRule, useGameStore } from '@/store/useGameStore'
import { gameTime } from '@/core/gameClock'
import { registerCollisionTarget, unregisterCollisionTarget, type CollisionTarget, type HitInfo } from '@/combat/CollisionManager'
import { READ_THE_WIND } from '@/levels/scoring'
import type { EnemyType } from '@/types/level'
import { registerE2EEnemy, unregisterE2EEnemy } from '@/testing/e2eState'
import { PHOTO_SUBJECT } from '@/canvas/ridePhotoPose.hot'
import { entryPoint, type FormationMotion } from '@/entities/spawning/formationMotion'
import type { Vec3 } from '@/utils/vec3'
import type { WallSlot } from '@/entities/spawning/enemyPlacement'
import type { SwimOrbit } from '@/entities/spawning/swimOrbit'
import type { EnemyFloor } from '@/entities/spawning/darkFloor'
import type { SandWake } from '@/entities/spawning/sandWake'
import type { CrashPad } from '@/entities/spawning/padFlight.hot'
import type { Squad } from '@/entities/spawning/surveillance'
import type { Roost } from './batRoost'
import type { Flock } from './puffFlock'
import type { BridgeSlot } from '@/entities/spawning/bridgeSpec'
import { FREEZE_DEATH_LAYERS, STONE_SHATTER_DEATH_STYLE, deathStyleOf, scaleDeathStyle, type DeathStyle } from '@/effects/deathStyles'
import { createKillPop, finishKillPop, startKillPop, tickKillPop, type KillBonus } from './killPop'
import { hitBystander } from '@/combat/bystanderHit'
import { creditTo } from '@/combat/hitFeedback'
import { createStatue, shatter, standing, statueDrop, type Statue } from '@/combat/flashFreeze'
import { ENEMY_PLACEMENT } from '@/entities/spawning/enemyPlacement'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import { WorldContext } from '@/levels/environments/worlds'
import { breakIce, freezeInto, freezesOn, scoreShatter, statueGone } from './iceStatue'
import { TRICK_POINTS, trickFor } from '@/combat/trickShots'
import { trickKill } from '@/combat/trickView.hot'
import { STONE_GAZE } from '@/combat/stoneGaze'
import { setStone, stoneAt } from './stonePest'
import { markDown } from './enemyDown'
import type { Shoal } from './shoalFlee.hot'

const _eye = new THREE.Vector3()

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
  /** A shark surfing the Rogue Wave (#1375): its mark along the crest (`rogueWave.hot.ts` `surfPoint`). */
  surf?: number
  /**
   * Its wave's flying-fish shoal (#1614, #1921, `EnemyWave.shoal`, `shoalFlee.hot.ts`): a fish waits under the water in it till
   * a shark sets it off; the shark that comes with the fish hunts its nearest waiting fish.
   */
  shoal?: Shoal
  /** Every shoal of the run (#1921): a swimming shark sets off any it comes near. */
  shoals?: readonly Shoal[]
  /** Stands on this floor (a dark section's, `spawning/darkFloor.ts`, facing down it; or a height it hangs at: a perch's, `spawning/perch.ts`, or its formation's `up`) instead of the terrain. */
  floor?: EnemyFloor
  /** Game seconds after it mounts that it appears (a swarm's later group, #928; a break-out wave's member, #1382): hidden, no target and still until then. */
  after?: number
  /** Travels under the sand to `spawnPosition` first (#1361, `spawning/sandWake.ts`). */
  wake?: SandWake
  /** Sits on this crash pad until it opens, then flies off it (#1394, `spawning/padFlight.hot.ts`): level 6's rats. */
  pad?: CrashPad
  /** Hunts with its wave's squad (#1404, level 7's Spotted!, `entities/spawning/surveillance.ts`); `spotter`: it carries the searchlight. */
  squad?: Squad
  spotter?: boolean
  /** Hangs asleep in its wave's roost (#1610, level 10's bats, `batRoost.ts`); `roostIndex`: its bat there. */
  roost?: Roost
  roostIndex?: number
  /** Drifts together with its wave's storm puffs into thunderheads (#1401, `EnemyWave.merge`, `puffMerge.ts`). */
  flock?: Flock
  /** It got away unshot (a climber topped out): gone, unscored. */
  onEscape?: (id: string) => void
  /** Asked each frame: true once the spawner finds it out of the rest of the run's reach (`LEAVES_UNSEEN`), and it slips away as if escaped. */
  leaves?: (id: string) => boolean
  /** Carries a spider clutch to drop on the rails ahead (#1612, level 8's toucans, `toucanCarry.ts`). */
  carries?: boolean
  /** Not a target (#518): a hit costs the penalty and the combo (`combat/bystanderHit.ts`), never a kill. */
  bystander?: boolean
  /** A bonus, no enemy (the hidden golden target, #1304): hit and scored like one, but the radar, aim assist and e2e counts treat it apart (`kind: 'bonus'`). */
  bonus?: boolean
  /** From a wave in the dark (#1410, `EnemyWave.echo`): hidden there till an echo shows it, and an Echo! on a kill while it does (`Bat.tsx`). */
  echo?: boolean
  /** Stands on level 8's rope bridge at this spot (#1417, `biomes/jungle/ropeBridge.ts`) and falls with it when it is cut. */
  bridge?: BridgeSlot
  /** Drawn, hit and burst at this size (default 1): level 1's balloons in the Hall of Mirrors' tube (#1369). */
  scale?: number
  /** The hit sphere's widening on top of `scale`, which draws too (a thunderhead is hit 2x wider than the puff, #1401). */
  radiusScale?: number
  /** A balloon's callable colour (the Barker's Call, #1367), dealt by the spawner in wave order (`barkerCall.ts` `balloonColour`). */
  colour?: number
  /** A billboard bot a repair drone rebuilt (#1613, `botRepair.hot.ts`): it flickers on, and is never rebuilt again. */
  rebuilt?: boolean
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
  /**
   * Called once as it is shot, before its kill pop starts: its hit reaction (#463, an imp throws its arms up), or what its
   * kill sets off in the world (#1613: a billboard bot calls a repair drone, a repair drone drops its job). Its group is
   * still where it was hit.
   */
  onHit?: () => void
  /** Points over `scoreValue` the hit earns and its popup's label, asked as it is shot (a sand wake unearthed, #1361). */
  killBonus?: () => KillBonus | null
  /** Its burst instead of its type's (a golden balloon pops in gold). */
  deathStyle?: DeathStyle
  /**
   * Asked each frame, and answering the same once it leaves 'wait': hidden, still and no target while 'wait', then shown
   * ('go') or unmounted unseen and uncounted ('gone'). A balloon animal's loose balloons, mounted with it and let go as it pops (#1608).
   * For targets pre-mounted with a parent; an enemy mounted when it appears goes through `joinEnemy`.
   */
  release?: () => 'wait' | 'go' | 'gone'
  /** Its origin's height over its feet, for one that stands on something: drawn smaller (Small Game, #2566), it is let down to stand there still. */
  feet?: number
  /** Which way that height is, a unit vector, where it isn't world up (a spider's wall). */
  up?: THREE.Vector3
  /** Its base points at the moment it is hit, instead of `scoreValue` (a called balloon pays double, #1367). */
  pointsAtHit?: () => number
  /** Called on each hit before the kill: true when it takes the hit and lives on (a jellyfish charging, #1374). */
  absorbHit?: () => boolean
  /** Asked as it is shot on a Flash Freeze level: true when its kill leaves no statue (a snowman a brute has picked up, #1609). */
  noStatue?: () => boolean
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
 * On a Flash Freeze level (#1381, `combat/flashFreeze.ts`) the kill pop ends in a breath of frost instead of the burst, and
 * the enemy stays as an ice statue (`kind: 'statue'`, its own hit sphere) that takes any shot from behind it: a flier hangs,
 * then drops and breaks on the snow, a ground enemy stands, then sinks. A shot shatters it for a bonus (`iceStatue.ts`).
 */
export default function EnemyBase({
  id,
  type,
  spawnPosition,
  scoreValue,
  radius,
  onKill,
  onEscape,
  leaves,
  bystander = false,
  bonus = false,
  entry,
  children,
  updatePosition,
  onHit,
  killBonus,
  deathStyle: style = deathStyleOf(type),
  after = 0,
  release,
  scale = 1,
  feet = 0,
  up = THREE.Object3D.DEFAULT_UP,
  radiusScale = 1,
  pointsAtHit,
  absorbHit,
  noStatue,
  colour,
}: EnemyBaseProps) {
  // Small Game (#2566): sized each frame, by its distance (`smallShare`).
  const small = useGameStore((s) => (bystander || bonus ? undefined : houseRule(s.runMode)?.smallGame))
  const least = small?.scale ?? 1
  const pay = small?.pay ?? 1
  const share = useRef(least)
  const lowered = useRef(0)
  const target = useRef<CollisionTarget | null>(null)
  const drawnScale = scale * least
  const deathStyle = useMemo(() => scaleDeathStyle(style, drawnScale), [style, drawnScale])
  const hitRadius = hitRadiusOf(radius, scale, radiusScale)
  const meshRef = useRef<THREE.Group>(null)
  const [alive, setAlive] = useState(true)
  const aliveRef = useRef(true)
  const entryT = useRef(entry ? 0 : 1)
  const clockAt = useRef<number | null>(null)
  const waitLeft = useRef(after)
  const [waiting, setWaiting] = useState(after > 0 || release !== undefined)
  const waitingRef = useRef(waiting)
  // Shootable from here on: down from its fly-in, its wait over.
  const arrived = useRef(!entry && !waiting)
  // Mount-time only: a re-render (e.g. `waiting` flipping) must not move the enemy back.
  const [startPosition] = useState((): [number, number, number] => {
    const p = entry?.from ?? spawnPosition
    return [p.x, p.y, p.z]
  })

  // Dying between the hit and the explosion.
  const pop = useRef(createKillPop()).current

  // Flash Freeze: the kill's statue, once it stands, and the height it froze at.
  const [freezes] = useState(() => !bystander && !bonus && freezesOn(useGameStore.getState().currentLevel))
  const [frozen, setFrozen] = useState(false)
  const statue = useRef<Statue | null>(null)
  const frozeAtY = useRef(0)
  const statueless = useRef(false)
  const heightFn = useContext(TerrainContext)
  const worldTrick = useContext(WorldContext)?.trick
  const iceId = `${id}:ice`
  const frostStyle = useMemo((): DeathStyle => ({ ...deathStyle, layers: FREEZE_DEATH_LAYERS, flash: 0 }), [deathStyle])
  // The Medusa's gaze (#1892): stone and still while it holds it.
  const stone = useRef(false)
  const shotStone = useRef(false)

  const endStatue = useCallback(() => {
    statue.current = null
    statueGone(meshRef.current)
    unregisterCollisionTarget(iceId)
    setAlive(false)
  }, [iceId])

  const shatterStatue = useCallback(() => {
    const s = statue.current
    const group = meshRef.current
    if (!s || !group) return
    const points = shatter(s)
    if (points === 0) return
    breakIce(group.position, points)
    endStatue()
  }, [endStatue])

  const kill = useCallback((hit?: HitInfo) => {
    // Stone breaks on one hit, whatever its armour.
    if (!aliveRef.current || (!stone.current && absorbHit?.())) return
    aliveRef.current = false
    shotStone.current = stone.current
    unregisterCollisionTarget(id)
    if (meshRef.current) markDown(meshRef.current)
    const own = killBonus?.()
    statueless.current = noStatue?.() ?? false
    onHit?.()
    // A gust carried the shot onto it (#1398): "Read the Wind!" pays on top.
    const read = hit?.windRead === true
    const trick = hit && !bonus && meshRef.current
      ? trickFor(trickKill(type, meshRef.current, colour, freezes && !statueless.current), hit.pull, gameTime(), worldTrick, !!own || read)
      : null
    pop.trick = trick ? TRICK_POINTS : 0
    pop.label = read ? READ_THE_WIND.label : (own?.label ?? trick ?? undefined)
    const points = pay * ((pointsAtHit ? pointsAtHit() : scoreValue) + (own?.points ?? 0) + (read ? READ_THE_WIND.bonus : 0) + pop.trick)
    pop.scale = scale * share.current
    startKillPop(pop, meshRef.current, points)
  }, [id, type, colour, freezes, worldTrick, bonus, pay, scale, scoreValue, pointsAtHit, absorbHit, onHit, killBonus, noStatue, pop])

  /** End of the kill pop: explosion, events, unmount. */
  const finishKill = useCallback(() => {
    const group = meshRef.current
    if (group && freezes && !statueless.current) {
      finishKillPop(pop, group, group.position.clone(), frostStyle)
      onKill(id)
      freezeInto(group)
      const radiusNow = hitRadius * share.current
      statue.current = createStatue(group.position, radiusNow, ENEMY_PLACEMENT[type].surface === 'air' ? 'drop' : 'sink')
      frozeAtY.current = group.position.y
      registerCollisionTarget({ id: iceId, getPosition: () => group.position, radiusSq: radiusNow * radiusNow, onHit: shatterStatue, kind: 'statue', drawnBy: () => group })
      setFrozen(true)
      return
    }
    if (group) {
      finishKillPop(pop, group, group.position.clone(), shotStone.current ? STONE_SHATTER_DEATH_STYLE : deathStyle)
      if (shotStone.current) creditTo(pop.by, () => scoreShatter(group.position, STONE_GAZE.shatterBonus))
      onKill(id)
    }
    setAlive(false)
  }, [id, deathStyle, onKill, pop, freezes, frostStyle, hitRadius, type, iceId, shatterStatue])

  /** A statue's game seconds: it drops or sinks, and goes once fallen (a dropped one breaks on the snow, no bonus). */
  const tickStatue = useCallback((s: Statue, group: THREE.Object3D, dt: number) => {
    s.age += dt
    group.position.y = frozeAtY.current - statueDrop(s.age, s.fall)
    if (s.fall === 'drop') group.rotation.x += dt * 2.5
    s.y = group.position.y
    if (s.fall === 'drop' && standing(s) && group.position.y <= heightFn(group.position.x, group.position.z)) {
      breakIce(group.position, 0)
      endStatue()
    } else if (!standing(s)) endStatue()
  }, [heightFn, endStatue])

  useEffect(() => {
    const group = meshRef.current
    return () => {
      statueGone(group)
      unregisterCollisionTarget(iceId)
    }
  }, [iceId])

  const spare = useCallback(() => {
    if (!aliveRef.current) return
    aliveRef.current = false
    unregisterCollisionTarget(id)
    if (meshRef.current) hitBystander(id, type, meshRef.current.position, style)
    setAlive(false)
  }, [id, type, style])

  const deadPos = useRef(new THREE.Vector3(0, -9999, 0)).current
  const register = useCallback(() => {
    const hittable = { id, getPosition: () => meshRef.current?.position ?? deadPos, radiusSq: (hitRadius * share.current) ** 2 }
    target.current = registerCollisionTarget(bystander
      ? { ...hittable, onHit: spare, kind: 'bystander' }
      : { ...hittable, onHit: kill, ...(bonus && { kind: 'bonus' as const }), drawnBy: () => meshRef.current })
  }, [id, hitRadius, kill, spare, bystander, bonus, deadPos])

  useEffect(() => {
    if (arrived.current) register()
    return () => unregisterCollisionTarget(id)
  }, [id, register])

  useEffect(() => {
    if (!alive) {
      unregisterCollisionTarget(id)
    }
  }, [alive, id])

  // e2e readability probe (no-op unless ?e2e=1)
  useEffect(() => {
    // A statue is no enemy (#1381): the readability probes and the e2e counts leave it.
    if (!alive || frozen || waiting || !meshRef.current) return
    registerE2EEnemy(id, bonus ? 'bonus' : type, meshRef.current, drawnScale, colour)
    return () => unregisterE2EEnemy(id)
  }, [alive, frozen, waiting, id, type, bonus, drawnScale, colour])

  /** Small Game: its size for where it stands now, let down onto its feet. */
  const fit = (group: THREE.Group, camera: THREE.Camera) => {
    if (!small) return
    const now = (share.current = smallShare(type, scale, least, _eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(group.position), camera.projectionMatrix.elements[5]))
    lowered.current = feet * (1 - now)
    group.position.addScaledVector(up, -lowered.current)
    group.scale.setScalar(scale * now)
    if (target.current) target.current.radiusSq = (hitRadius * now) ** 2
  }

  useFrame(({ camera }) => {
    const { phase, timeScale } = useGameStore.getState()
    if (!meshRef.current || phase !== 'playing') return
    if (timeScale === 0) return
    // The fly-in and the motion run on the game clock, the one the waves are timed on (#469: on the frame's own
    // delta, a smoke run stepping level time had its enemies arrive seconds of level time late on a fast runner).
    const now = gameTime()
    const moved = Math.max(0, now - (clockAt.current ?? now))
    clockAt.current = now

    const go = release?.()
    if (go === 'wait') return
    if (go === 'gone') {
      aliveRef.current = false
      setAlive(false)
      return
    }
    if (go && waitingRef.current) {
      waitingRef.current = false
      setWaiting(false)
    }
    if (waitLeft.current > 0) {
      waitLeft.current -= moved
      if (waitLeft.current > 0) return
      // Its first pose before the frame it shows in.
      waitingRef.current = false
      setWaiting(false)
    }
    if (entry && entryT.current < 1) {
      entryT.current = Math.min(1, entryT.current + moved / entry.seconds)
      entryPoint(meshRef.current.position, entry.from, spawnPosition, entryT.current, entry.spin)
      fit(meshRef.current, camera)
    } else if (aliveRef.current) {
      // It moves on the frame the stone takes it, so a pest caught as it lands stands on the ground, not at its landing spot
      // (a rat's spot is its feet's height under its body: in the stone it sat sunk into the gym's mats, #1900).
      const held = stone.current
      if (!bystander && !bonus && stoneAt(meshRef.current.position) !== stone.current) {
        stone.current = !stone.current
        setStone(meshRef.current)
      }
      if (held && stone.current) return
      // Game time, not the render clock, so a pause never jumps an orbiting enemy.
      // The motions place it at full size, some of them from where it was.
      meshRef.current.position.addScaledVector(up, lowered.current)
      lowered.current = 0
      const outcome = leaves?.(id) ? 'escaped' : updatePosition(meshRef.current, spawnPosition, now, moved)
      fit(meshRef.current, camera)
      if (outcome === 'fell') kill()
      else if (outcome === 'doomed') unregisterCollisionTarget(id)
      else if (outcome === 'escaped') {
        aliveRef.current = false
        unregisterCollisionTarget(id)
        setAlive(false)
        onEscape?.(id)
      }
    } else if (statue.current) {
      tickStatue(statue.current, meshRef.current, moved)
    } else if (tickKillPop(pop, moved)) {
      // Frozen in the white pop until it is over.
      finishKill()
    }
    // A target on the frame it arrives, never once React has rendered: a frame could run before that, and level 5's lava
    // bombs then aimed at one enemy fewer, so the whole ride went another way by the runner's speed (#2836).
    if (!arrived.current && aliveRef.current && entryT.current === 1) {
      arrived.current = true
      register()
    }
  })

  if (!alive) return null

  return (
    <group ref={meshRef} name={PHOTO_SUBJECT} position={startPosition} scale={drawnScale} visible={!waiting}>
      {children}
    </group>
  )
}
