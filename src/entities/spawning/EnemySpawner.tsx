import { useMemo, useState, useCallback, useEffect, useRef, useContext } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { EnemyType, EnemyWave, GoldenTargetSpot, LevelConfig } from '@/types/level'
import { indexAtT, tAtDistance } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { RideSpeeds } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { RUN_SECONDS } from '@/levels/pacing'
import { BOSS_KILL_HOLD_SECONDS, nothingLeft, runReach } from '@/levels/bossWin'
import { getCollisionTargets } from '@/combat/CollisionManager'
import { useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import type { HeightFunction } from '@/utils/terrainNoise'
import { useWorld } from '@/levels/environments/worlds'
import GoldenBalloon from '../enemies/GoldenBalloon'
import GoldenTarget from '../enemies/GoldenTarget'
import { GOLDEN_TARGET_RADIUS, goldenTargetPosition } from '../enemies/goldenTarget'
import BossSpawner from '../bosses/BossSpawner'
import { BOSS_SPECS } from '../bosses/bossSpecs'
import { RIDE_ARRIVAL_LEAD_S } from '../bosses/bossModel'
import { SCORE_VALUES } from '@/levels/scoring'
import { createRng, hashString } from '@/utils/rng'
import { recordE2EEscape, recordE2ESpawns, recordE2ESquads, registerE2EWaves } from '@/testing/e2eState'
import type { Squad } from '@/entities/spawning/surveillance'
import { createFlock } from '@/entities/enemies/puffFlock'
import type { Shoal } from '@/entities/enemies/shoalFlee.hot'
import { requestSlowMo } from '@/combat/slowMo.hot'
import { lastShot } from '@/combat/hitFeedback'
import type { EnemyEntry } from '../enemies/EnemyBase'
import type { Roost } from '../enemies/batRoost'
import { CARRION_GROUND } from '../enemies/carrion.hot'
import type { TowMechanic } from '@/track/mechanics'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import type { Vec3 } from '@/utils/vec3'
import { ENEMY_RADII } from './enemyRadii'
import { ENEMY_JOIN, type EnemyJoinEvent } from './joinEnemy'
import { rideAheadOfWaves, trackPoint } from './spawnPlacement'
import { countJoin, fromRelease, newSpawnRun, releaseEventsOf, stillUp, waveArrival } from './spawnRun'
import { clearCheckDue, countGone, leaveCheckDue, markLeavers } from './spawnRun.hot'
import { waveCardSize } from './waveCard'
import { generateEnemies, generateGoldenBalloons, seededSpot } from './waveEnemies'
import { placeWave, type DealtWaves, type Placed, type WaveWorld } from './wavePlacement'
import type { WaveRelease } from './waveRelease'
import { enemiesLeft, enemyCounts, nextWaveDue, onRoute, openingWave, tickWaves } from './waveSchedule'

interface EnemySpawnerProps extends WaveWorld {
  waves: EnemyWave[]
  goldenBalloonCount?: number
  /** The world's hidden golden target (#1304); none when unset. Never part of a wave, and never left to shoot for the boss win. */
  goldenTarget?: GoldenTargetSpot
  /** What the boss stands on: `groundFn`, or the level's `standOn` over it (Antarctica's broken shelf, #1566). */
  bossGround?: HeightFunction
  /** The level's finale. */
  boss?: LevelConfig['boss']
  /** The ride's speeds: waves are placed where the rider will be looking (`RideAhead`). */
  rideSpeeds: RideSpeeds
  /** The track's tow, for its boss to carry the car (#1426). */
  tow?: TowMechanic
  /** Deals a `spotter` wave's squad from its seeded rng (`BiomeDefinition.squad`: the city's, #1404), so its rules ship in that world's chunk. */
  squad?: (rng: () => number) => Squad
}

type Mounted = Placed<THREE.Vector3>

const toVector3 = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z)
const mounted = (p: Placed): Mounted => ({ ...p, position: toVector3(p.position) })

/** An enemy that joined mid-run (`joinEnemy.ts`): flying in from where it came out of another. */
interface JoinedEnemy {
  id: string
  type: EnemyType
  position: THREE.Vector3
  entry: EnemyEntry
  rebuilt?: boolean
}

export default function EnemySpawner({
  waves,
  goldenBalloonCount = 0,
  goldenTarget,
  trackTable,
  groundFn,
  bossGround = groundFn,
  boss,
  rideSpeeds,
  trackScale,
  walls,
  bounds,
  keepOff,
  clearAir,
  clearGround,
  hardRoute,
  tow,
  darkSections,
  perch,
  slip,
  pads,
  roost,
  spill,
  breakOut,
  bridge,
  surf,
  squad: dealSquad,
  planWake,
}: EnemySpawnerProps) {
  const heightFn = useContext(TerrainContext)
  const { enemies: components, ShoalShimmer } = useWorld()
  const getThree = useThree((s) => s.get)
  const runSeed = useGameStore((s) => s.runSeed)
  const world = useMemo<WaveWorld>(
    () => ({
      trackTable, groundFn, trackScale, walls, bounds, keepOff, clearAir, clearGround, hardRoute, darkSections, perch, slip, pads, roost, spill, breakOut, bridge, surf, planWake,
    }),
    [trackTable, groundFn, trackScale, walls, bounds, keepOff, clearAir, clearGround, hardRoute, darkSections, perch, slip, pads, roost, spill, breakOut, bridge, surf, planWake],
  )
  // One stream per run: the same seed gives the same enemies and golden balloons.
  const { enemies, goldenBalloons } = useMemo(() => {
    const rng = createRng(runSeed)
    return {
      enemies: generateEnemies(waves, heightFn, rng, world),
      goldenBalloons: generateGoldenBalloons(goldenBalloonCount, heightFn, rng, trackTable).map((g) => ({ ...g, position: toVector3(g.position) })),
    }
  }, [runSeed, waves, goldenBalloonCount, heightFn, trackTable, world])
  useEffect(() => {
    // Formation and trackside members digest their seeded slots: their world positions depend on where the rider is at activation.
    recordE2ESpawns([...enemies, ...goldenBalloons].map(seededSpot))
  }, [enemies, goldenBalloons])
  // The ground a scorpion's kill draws crows down onto (#1366): clear of every route's rails and the landmarks.
  useEffect(() => {
    const tracks = hardRoute ? [buildTrackIndex(trackTable), buildTrackIndex(hardRoute.table)] : [buildTrackIndex(trackTable)]
    const ground = { tracks, keepOff: keepOff ?? [], groundAt: heightFn }
    CARRION_GROUND.current = ground
    return () => {
      if (CARRION_GROUND.current === ground) CARRION_GROUND.current = null
    }
  }, [trackTable, hardRoute, keepOff, heightFn])
  const phase = useGameStore((s) => s.phase)

  const waveDelays = useMemo(() => waves.map((w) => w.spawnDelay ?? 0), [waves])
  // The ride a run takes from GO, so each wave knows how far the rider goes while it flies in and before the next one.
  const rideAhead = useMemo(
    () => rideAheadOfWaves(trackTable, rideSpeeds, waves, boss?.at, trackScale),
    [trackTable, rideSpeeds, waves, boss?.at, trackScale],
  )

  const [generation, setGeneration] = useState(0)
  // Each roost wave's roost (#1610), fresh for every run as its bats remount, hung as its wave comes (`placeWave`).
  const roosts = useMemo(() => {
    const byWave = new Map<number, Roost>()
    waves.forEach((w, i) => {
      if (w.roost && roost) byWave.set(i, roost.create(w.count))
    })
    return byWave
  }, [waves, roost, runSeed, generation])

  const dealt = useMemo<DealtWaves>(() => ({ waves, enemies, rideAhead, roosts, runSeed, world }), [waves, enemies, rideAhead, roosts, runSeed, world])
  const place = useCallback(
    (i: number, riderIndex: number, camera: Vec3, there: ReadonlyMap<string, Placed>) => {
      // Read as the wave is placed, never watched: turning the phone moves nothing already out.
      const { width, height } = getThree().size
      return placeWave(dealt, i, { index: riderIndex, camera, aspect: width / height, shotSerial: lastShot.serial }, there)
    },
    [dealt, getThree],
  )

  const initialActiveWave = useMemo(() => openingWave(waves), [waves])
  const runId = useGameStore((s) => s.runId)
  // Waves live from the start are placed for the start of the track, where every run begins; `runId`: again each run, for the screen as it is then held.
  const initialPlacements = useMemo(() => {
    const start = trackPoint(trackTable, 0)
    const m = new Map<string, Mounted>()
    for (let i = 0; i <= initialActiveWave; i++) {
      for (const [id, p] of place(i, 0, start, m)) m.set(id, mounted(p))
    }
    return m
  }, [place, initialActiveWave, trackTable, runId])
  const [placements, setPlacements] = useState(initialPlacements)
  // A new run or seed re-places during render, before stale positions mount.
  const [placedFor, setPlacedFor] = useState({ runId, initialPlacements })
  if (placedFor.runId !== runId || placedFor.initialPlacements !== initialPlacements) {
    setPlacedFor({ runId, initialPlacements })
    setPlacements(initialPlacements)
  }

  const [activeWaveIndex, setActiveWaveIndex] = useState(initialActiveWave)
  /** The labelled wave that has just arrived. */
  const [announcedWave, setAnnouncedWave] = useState<number | null>(
    phase === 'playing' && waves[0]?.waveLabel ? 0 : null,
  )
  const run = useRef(newSpawnRun(waves.length))
  const leaves = useCallback((id: string) => run.current.leaving.has(id), [])
  /** The `releasedBy` events, `|`-joined: a stable effect dependency. */
  const releaseEvents = useMemo(() => releaseEventsOf(waves).join('|'), [waves])
  const reach = useMemo(() => runReach(trackTable, rideSpeeds), [trackTable, rideSpeeds])
  const bossRideAt = useMemo(() => {
    if (!boss || !BOSS_SPECS[boss.type].arriveOnRide) return undefined
    const t = (s: number) => tAtDistance(trackTable, riddenAt(reach.profile, s - RIDE_ARRIVAL_LEAD_S))
    return { tell: t(boss.at - BOSS_SPECS[boss.type].tell.seconds), arrive: t(boss.at) }
  }, [boss, trackTable, reach])
  const goldenTargetAt = useMemo(() => {
    if (!goldenTarget) return null
    const p = goldenTargetPosition(trackTable, reach.profile, goldenTarget, new THREE.Vector3())
    // Never in the ground, whatever the terrain under the spot does.
    p.y = Math.max(p.y, groundFn(p.x, p.z) + GOLDEN_TARGET_RADIUS)
    return p
  }, [goldenTarget, trackTable, reach, groundFn])
  /** The counted enemies' kinds by id, to find them among the collision targets. */
  const enemyTypes = useMemo(() => new Map(enemies.flatMap((e) => (e.bystander ? [] : [[e.id, e.type as EnemyType] as const]))), [enemies])
  // A hard-route wave's members join the count when it arrives (`SpawnRun.joined`): an easy-route run never meets them.
  const totalEnemyCount = useMemo(() => enemies.filter((e) => !e.bystander && !waves[e.waveIndex].route).length, [enemies, waves])
  const [joined, setJoined] = useState<JoinedEnemy[]>([])

  const runRef = useRef(runId)
  const firstWaveAnnounced = useRef(phase === 'playing')
  // Each spotter wave's squad (#1404), fresh for every run (a restart too) as its drones remount, its sweep seeded from the run and the wave.
  const squads = useMemo(() => {
    const byWave = new Map<number, Squad>()
    waves.forEach((w, i) => {
      if (w.spotter) {
        if (!dealSquad) throw new Error("a spotter wave needs the biome's squad")
        byWave.set(i, dealSquad(createRng(runSeed ^ hashString(`squad:${i}`))))
      }
    })
    return byWave
  }, [waves, runSeed, generation, dealSquad])
  useEffect(() => recordE2ESquads(squads), [squads])

  // Each merge wave's flock (#1401, thunderheads), fresh for every run as its puffs remount.
  const flocks = useMemo(() => waves.map((w) => (w.merge ? createFlock() : undefined)), [waves, runSeed, generation])
  // Each shoal wave's shoal (#1921), fresh for every run as its fish remount; every swimming shark can set one off.
  const shoals = useMemo(() => waves.map((w): Shoal | undefined => (w.shoal ? [] : undefined)), [waves, runSeed, generation])
  const liveShoals = useMemo(() => shoals.filter((s) => s !== undefined), [shoals])

  // A new run (Restart from pause included) resets the waves and remounts the enemies and the boss.
  useEffect(() => {
    if (runRef.current === runId) return
    runRef.current = runId
    setActiveWaveIndex(initialActiveWave)
    setAnnouncedWave(null)
    firstWaveAnnounced.current = false
    run.current = newSpawnRun(waves.length)
    setJoined([])
    useGameStore.getState().setEnemyCounts(0, totalEnemyCount)
    setGeneration((g) => g + 1)
  }, [runId, initialActiveWave, waves, totalEnemyCount])

  // Also after a resume, when the run was paused during its countdown.
  useEffect(() => {
    if (phase !== 'playing' || firstWaveAnnounced.current) return
    firstWaveAnnounced.current = true
    setAnnouncedWave(waves[0]?.waveLabel ? 0 : null)
  }, [phase, runId, waves])

  useEffect(() => useGameStore.getState().setEnemyCounts(0, totalEnemyCount), [totalEnemyCount])

  useEffect(() => {
    if (announcedWave === null) return
    const t = setTimeout(() => setAnnouncedWave(null), 2000)
    return () => clearTimeout(t)
  }, [announcedWave])

  const publishCounts = useCallback(() => {
    const { killed, escaped, joined: extra } = run.current
    const { remaining, total, hit } = enemyCounts(totalEnemyCount + extra, killed.size, escaped)
    useGameStore.getState().setEnemyCounts(hit, total)
    return remaining
  }, [totalEnemyCount])

  /**
   * Places wave `i` ahead of the rider (once per run), mounts and announces it. False while it waits (`waveArrival`), so it
   * is asked again.
   */
  const activateWave = useCallback(
    (i: number): boolean => {
      const tally = run.current
      const arrival = waveArrival(tally, waves[i], useGameStore.getState().route, rideProgress(), hardRoute?.signT)
      if (arrival !== 'now') return arrival === 'off'
      const p = getThree().camera.position
      const camera = { x: p.x, y: p.y, z: p.z }
      const riderIndex = indexAtT(trackTable, rideProgress())
      setPlacements((prev) => {
        const first = enemies.find((e) => e.waveIndex === i)
        if (!first || prev.has(first.id)) return prev
        const next = new Map(prev)
        for (const [id, placed] of place(i, riderIndex, camera, stillUp(tally, prev))) next.set(id, mounted(fromRelease(tally, waves[i], placed)))
        return next
      })
      setActiveWaveIndex((a) => Math.max(a, i))
      if (waves[i].waveLabel) setAnnouncedWave(i)
      if (waves[i].weather) eventBus.emit('weather:start', waves[i].weather)
      if (waves[i].route) {
        tally.joined += waves[i].count
        publishCounts()
      }
      return true
    },
    [getThree, trackTable, hardRoute, enemies, place, waves, publishCounts],
  )

  useEffect(() => {
    if (!releaseEvents) return
    const offs = releaseEvents.split('|').map((event) => {
      const onRelease = (e: unknown) => {
        const { at, extra } = e as WaveRelease
        run.current.released.set(event, { at: { ...at }, extra })
      }
      eventBus.on(event, onRelease)
      return () => eventBus.off(event, onRelease)
    })
    return () => offs.forEach((off) => off())
  }, [releaseEvents])

  // An enemy out of another joins the count; only a `mount` (#1339's ghosts) is mounted here, a `split` came mounted with its parent (#1608).
  useEffect(() => {
    const onJoin = (join: unknown) => {
      const ev = join as EnemyJoinEvent
      // A type this world's chunk doesn't have would be counted and never mounted, so the run would never clear.
      if (ev.kind === 'mount' && !components[ev.type]) return
      const ids = countJoin(run.current, ev)
      if (ids.length === 0) return
      publishCounts()
      if (ev.kind === 'split') return
      const { type, from, to, seconds, rebuilt } = ev
      setJoined((prev) => [...prev, { id: ids[0], type, position: toVector3(to), entry: { from, spin: 0, seconds }, rebuilt }])
    }
    eventBus.on(ENEMY_JOIN, onJoin)
    return () => eventBus.off(ENEMY_JOIN, onJoin)
  }, [publishCounts, components])

  useEffect(() => {
    registerE2EWaves(() => ({
      levelTime: RUN_SECONDS - useGameStore.getState().timeRemaining,
      due: nextWaveDue(waveDelays, run.current.waves),
      lastTick: run.current.lastTick,
      roosts,
      table: trackTable,
    }))
    return () => registerE2EWaves(null)
  }, [waveDelays, roosts, trackTable])
  const tellWave = useCallback((i: number) => {
    if (!onRoute(waves[i], useGameStore.getState().route)) return
    run.current.told.add(i)
    eventBus.emit('wave:incoming', waves[i].waveLabel, waveCardSize(waves, i))
  }, [waves])
  // On the level timer like the boss, so a pause holds them; the rendered phase keeps a restart from reading the last run's timer.
  useFrame(() => {
    const s = useGameStore.getState()
    if (phase !== 'playing' || s.phase !== 'playing') return
    const levelTime = RUN_SECONDS - s.timeRemaining
    tickWaves(waveDelays, levelTime, run.current.waves, tellWave, activateWave)
    run.current.lastTick = levelTime
    const t = rideProgress()
    const eye = getThree().camera.position
    if (leaveCheckDue(run.current, levelTime)) markLeavers(run.current, getCollisionTargets(), enemyTypes, reach, groundFn, eye, t, levelTime)
    // The boss beaten with nothing left to shoot or still to come: GameTimer ends the run after the defeat's hold (#961).
    if (!clearCheckDue(run.current, levelTime, t, tow)) return
    const { joined: extra, killed, escaped, goneGolden, bossBeaten } = run.current
    const left = enemiesLeft(totalEnemyCount + extra, killed.size, escaped) - countGone(run.current, getCollisionTargets(), enemyTypes, reach, groundFn, eye, t, levelTime)
    if (!nothingLeft(bossBeaten, left, goldenBalloons.length - goneGolden.size, nextWaveDue(waveDelays, run.current.waves))) return
    run.current.cleared = true
    eventBus.emit('run:cleared')
  })

  useEffect(() => {
    // A boss whose defeat ends the run (#1498) clears it at the kill, whatever is still up.
    const endsRun = boss && BOSS_SPECS[boss.type].endsRun
    const onDefeated = () => {
      run.current.bossBeaten = true
      if (!endsRun || run.current.cleared) return
      run.current.cleared = true
      eventBus.emit('run:cleared', BOSS_KILL_HOLD_SECONDS)
    }
    eventBus.on('boss:defeated', onDefeated)
    return () => eventBus.off('boss:defeated', onDefeated)
  }, [boss])

  const onKill = useCallback(
    (id: string) => {
      run.current.killed.add(id)
      if (publishCounts() === 0) requestSlowMo('lastKill')
    },
    [publishCounts],
  )

  const onGoldenGone = useCallback((id: string) => { run.current.goneGolden.add(id) }, [])

  // Gone without a kill (a climber topped out, a target flown past): a miss, kept in the total but never a kill (#480,
  // #2101); no last-kill slow-mo. A bystander is in no count.
  const onEscape = useCallback(
    (id: string) => {
      run.current.escaped++
      recordE2EEscape(id)
      publishCounts()
    },
    [publishCounts],
  )

  useEffect(() => {
    if (announcedWave === null) return
    eventBus.emit('wave:announce', waves[announcedWave].waveLabel, waveCardSize(waves, announcedWave), run.current.told.has(announcedWave))
  }, [announcedWave, waves])

  return (
    <>
      {ShoalShimmer && liveShoals.map((shoal, i) => <ShoalShimmer key={`${i}-${generation}-${runSeed}`} shoal={shoal} />)}
      {enemies.map((enemy) => {
        const placed = enemy.waveIndex <= activeWaveIndex ? placements.get(enemy.id) : undefined
        const type = enemy.type as EnemyType
        const Component = components[type]
        if (!placed || !Component) return null
        return (
          <Component
            key={`${enemy.id}-${generation}-${runSeed}`}
            id={enemy.id}
            type={type}
            spawnPosition={placed.position}
            entry={placed.entry}
            motion={placed.motion}
            scoreValue={enemy.scoreValue}
            radius={enemy.radius}
            onKill={onKill}
            wall={placed.wall}
            orbit={placed.orbit}
            floor={placed.floor}
            surf={placed.surf}
            shoal={shoals[enemy.waveIndex]}
            shoals={liveShoals}
            after={placed.after}
            scale={placed.scale}
            wake={placed.wake}
            pad={placed.pad}
            bridge={placed.bridge}
            squad={squads.get(enemy.waveIndex)}
            spotter={enemy.spotter}
            carries={enemy.carries}
            roost={roosts.get(enemy.waveIndex)}
            roostIndex={enemy.roostSlot}
            flock={flocks[enemy.waveIndex]}
            onEscape={enemy.bystander ? undefined : onEscape}
            leaves={leaves}
            bystander={enemy.bystander}
            echo={waves[enemy.waveIndex].echo}
            colour={enemy.colour}
          />
        )
      })}
      {joined.map((enemy) => {
        const Component = components[enemy.type]
        return Component && (
          <Component
            key={`${enemy.id}-${generation}-${runSeed}`}
            id={enemy.id}
            type={enemy.type}
            spawnPosition={enemy.position}
            entry={enemy.entry}
            scoreValue={SCORE_VALUES[enemy.type]}
            radius={ENEMY_RADII[enemy.type]}
            onKill={onKill}
            onEscape={onEscape}
            rebuilt={enemy.rebuilt}
          />
        )
      })}
      {goldenBalloons.map((gb) => (
        <GoldenBalloon
          key={`${gb.id}-${generation}-${runSeed}`}
          id={gb.id}
          type="balloon"
          spawnPosition={gb.position}
          scoreValue={gb.scoreValue}
          radius={gb.radius}
          onKill={onGoldenGone}
          onEscape={onGoldenGone}
        />
      ))}
      {goldenTargetAt && (
        <GoldenTarget
          key={`golden-target-${generation}-${runSeed}`}
          position={goldenTargetAt}
          until={boss ? boss.at - BOSS_SPECS[boss.type].tell.seconds : RUN_SECONDS}
        />
      )}
      {boss && (
        <BossSpawner
          key={`boss-${generation}-${runSeed}`}
          boss={boss}
          track={trackTable}
          groundFn={bossGround}
          rideAt={bossRideAt}
          tow={tow}
        />
      )}
    </>
  )
}

