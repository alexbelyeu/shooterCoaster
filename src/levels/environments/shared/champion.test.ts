import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevels } from '@/levels/shippedLevels'
import { RUN_SECONDS } from '@/levels/pacing'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { withTunnels } from '@/track/setPieces'
import { getTrackDimensions } from '@/track/trackDimensions'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { tunnelAt } from '@/track/tunnelRide.hot'
import { goldenTargetPosition } from '@/entities/enemies/goldenTarget'
import { inRiderFrame, indexAhead, riderFrame } from '@/entities/spawning/riderView'
import { champion as park } from '../biomes/themePark/champion'
import { champion as desert } from '../biomes/desert/champion'
import { champion as ocean } from '../biomes/ocean/champion'
import { champion as arctic } from '../biomes/arctic/champion'
import { champion as inferno } from '../biomes/volcanic/champion'
import { champion as gym } from '../biomes/gym/champion'
import { champion as jungle } from '../biomes/jungle/champion'
import { champion as city } from '../biomes/city/champion'
import { champion as sky } from '../biomes/sky/champion'
import { champion as mine } from '../biomes/mine/champion'
import { nightSight as parkNight } from '../biomes/themePark/nightSight'
import { nightSight as desertNight } from '../biomes/desert/nightSight'
import { nightSight as oceanNight } from '../biomes/ocean/nightSight'
import { nightSight as arcticNight } from '../biomes/arctic/nightSight'
import { nightSight as infernoNight } from '../biomes/volcanic/nightSight'
import { nightSight as gymNight } from '../biomes/gym/nightSight'
import { nightSight as jungleNight } from '../biomes/jungle/nightSight'
import { nightSight as skyNight } from '../biomes/sky/nightSight'
import { rareSight as parkRare } from '../biomes/themePark/rareSight'
import { rareSight as desertRare } from '../biomes/desert/rareSight'
import { rareSight as oceanRare } from '../biomes/ocean/rareSight'
import { rareSight as arcticRare } from '../biomes/arctic/rareSight'
import { rareSight as infernoRare } from '../biomes/volcanic/rareSight'
import { rareSight as gymRare } from '../biomes/gym/rareSight'
import { rareSight as jungleRare } from '../biomes/jungle/rareSight'
import { rareSight as cityRare } from '../biomes/city/rareSight'
import { rareSight as skyRare } from '../biomes/sky/rareSight'
import { rareSight as mineRare } from '../biomes/mine/rareSight'
import { trackFrameAt } from './trackClearance'
import { championPath, championWindow, createFight, type Champion } from './champion'
import { CHAMPION_ENTER, CHAMPION_EXIT, pathAt } from './champion.hot'

/** `beginner`: falls to one hit a second, on a stranger's first ride (#3270). `retimed`: the visits moved out of the champion's way, by their sight and seconds. A run's slow-mo has the car up to ~0.8 s behind the full-speed ride by then. */
const CHAMPIONS = [
  { level: 'level1', champion: park, beginner: true, sights: [parkNight, parkRare], retimed: [{ sight: parkNight, froms: [16.8, 17.4] }] },
  { level: 'level2', champion: desert, beginner: true, sights: [desertNight, desertRare], retimed: [{ sight: desertNight, froms: [19.1, 29.5] }] },
  { level: 'level3', champion: ocean, beginner: true, sights: [oceanNight, oceanRare], retimed: [{ sight: oceanNight, froms: [24.8] }, { sight: oceanRare, froms: [24.8] }] },
  { level: 'level4', champion: arctic, beginner: true, sights: [arcticNight, arcticRare], retimed: [{ sight: arcticRare, froms: [24.8] }] },
  { level: 'level5', champion: inferno, beginner: true, sights: [infernoNight, infernoRare], retimed: [{ sight: infernoRare, froms: [32] }] },
  { level: 'level6', champion: gym, beginner: true, sights: [gymNight, gymRare] },
  { level: 'level7', champion: city, beginner: true, sights: [cityRare], retimed: [{ sight: cityRare, froms: [24] }] },
  { level: 'level8', champion: jungle, beginner: true, sights: [jungleNight, jungleRare], retimed: [{ sight: jungleNight, froms: [] as number[] }] }, // none had to move
  { level: 'level9', champion: sky, beginner: true, sights: [skyNight, skyRare], retimed: [{ sight: skyNight, froms: [28.3] }] },
  { level: 'level10', champion: mine, beginner: true, sights: [mineRare], retimed: [{ sight: mineRare, froms: [30.3] }] },
]

/** A level's ride: its rails (tunnels on them), the rider's frame at level second `t`, and how far he has ridden. */
function rideOf(level: string) {
  const { track } = shippedLevels().find((l) => l.id === level)!
  const { trackScale } = getTrackDimensions(track)
  const table = withTunnels(buildArcTable(createTrackCurve(track)), track.tunnels, trackScale)
  const profile = rideProfile(table, rideModel(track, table), RUN_SECONDS)
  const riddenBy = (t: number) => riddenAt(profile, t) % table.length
  return { table, profile, trackScale, riddenBy, frameAt: (t: number) => riderFrame(table, indexAhead(table, 0, riddenBy(t)), trackScale) }
}

/** A player landing `rate` hits a second on whatever is open: when it falls, or null. */
function play(champion: Champion, rate: number): number | null {
  const fight = createFight(champion)
  let next = 1 / rate
  for (let age = 0; age < champion.seconds + 0.5; age += 1 / 60) {
    fight.tick(age)
    const i = champion.targets.findIndex((_, k) => fight.takes(k))
    if (age < next || i < 0) continue
    fight.hit(i)
    next = age + 1 / rate
    if (fight.state.beaten) return age
  }
  return null
}

describe('champions (#2648)', () => {
  it('are on every level that says so, and no other', () => {
    expect(shippedLevels().filter((l) => l.champion).map((l) => l.id)).toEqual(CHAMPIONS.map((c) => c.level))
  })

  describe.each(CHAMPIONS)('$level', ({ level, champion, sights, retimed, beginner }) => {
    const { from, seconds } = champion

    it('comes between 18 and 30 s and stands 4 to 7 s', () => {
      expect(from).toBeGreaterThanOrEqual(18)
      expect(from).toBeLessThanOrEqual(30)
      expect(seconds).toBeGreaterThanOrEqual(4)
      expect(seconds).toBeLessThanOrEqual(7)
    })

    it.runIf(beginner)('falls to 1 hit a second, all on it, and still stands 1.5 s at 3', () => {
      expect(play(champion, 1)).not.toBeNull()
      expect(play(champion, 3)).toBeGreaterThan(1.5)
    })

    it.skipIf(beginner)('falls to 3 hits a second, all on it, with 0.6 to 2.3 s to spare for the shots the crowd takes, and makes 2 hits a second take its last second', () => {
      const at = play(champion, 3)
      expect(at).not.toBeNull()
      expect(seconds - at!).toBeGreaterThan(0.6)
      expect(seconds - at!).toBeLessThan(2.3)
      expect(play(champion, 2) ?? seconds).toBeGreaterThan(seconds - 1.1)
    })

    it("never fights while its world's night sight or rare visitor is out, nor as the ride passes the golden target", () => {
      // From its arrival to the end of its exit, not just while it is a target.
      const [start, end] = championWindow(champion)
      for (const sight of sights) for (const v of sight.visits) expect(v.from >= end || v.from + sight.seconds <= start, `sight at ${v.from}`).toBe(true)
      const { goldenTarget } = shippedLevels().find((l) => l.id === level)!
      for (const spot of [goldenTarget!, goldenTarget!.fast]) if (spot) expect(spot.at).toBeLessThanOrEqual(start)
    })

    it("keeps its middle on the narrowest screen, from its first second as a target to its last", () => {
      const { table, profile, trackScale, frameAt } = rideOf(level)
      const path = championPath(champion, table, profile, trackScale, () => -Infinity)
      const p = new THREE.Vector3()
      for (let age = 0; age <= seconds; age += 0.25) {
        expect(inRiderFrame(frameAt(from + age), pathAt(path, age, p), 700), `${age} s in`).toBe(true)
      }
    })

    it.runIf(retimed).each([0, 0.8])('moved its sight only to where the rider sees it for most of the visit, on the narrowest screen, %f s behind the full-speed ride', (behind) => {
      const { table, profile, riddenBy, frameAt } = rideOf(level)
      for (const { sight, froms } of retimed!) {
        const visits = sight.visits.filter((v) => froms.includes(v.from))
        expect(visits).toHaveLength(froms.length)
        for (const visit of visits) {
          const { tx, tz } = trackFrameAt(table, riddenBy(visit.at))
          const place = new THREE.Group()
          goldenTargetPosition(table, profile, visit, place.position)
          place.rotation.y = Math.atan2(-tx, -tz)
          const mesh = new THREE.Object3D()
          place.add(mesh)
          let seen = 0 // of 50 looks
          for (let n = 0; n < 50; n++) {
            const t = visit.from + (n / 50) * sight.seconds
            sight.pose(mesh, n / 50)
            if (tunnelAt(table.tunnels, riddenBy(t - behind)) < 0 && inRiderFrame(frameAt(t - behind), mesh.getWorldPosition(new THREE.Vector3()), 800)) seen++
          }
          expect(seen, `visit at ${visit.from}`).toBeGreaterThanOrEqual(42)
        }
      }
    })

    it('quickens with each hit without a jump: its phase gains a frame of time at the tempo its hits have set', () => {
      const fight = createFight(champion)
      fight.tick(0)
      let last = fight.state.phase
      for (let n = 0; n < 4; n++) {
        fight.hit(n % champion.targets.length)
        fight.tick(0.1 * (n + 1))
        expect(fight.state.phase - last).toBeCloseTo(0.1 * (1 + champion.tempo * (1 - fight.state.left)), 6)
        last = fight.state.phase
      }
    })

    it('has normals for the light to fall on, and glows, if at all, with a mesh it has', () => {
      const meshes = champion.build()
      for (const g of meshes) expect(g.attributes.normal?.count).toBe(g.attributes.position.count)
      if (champion.glow !== undefined) expect(meshes[champion.glow]).toBeDefined()
    })

    it('poses every state to finite numbers, and stands as tall in the view as 200 units at 290 ahead', () => {
      const body = new THREE.Group()
      for (const g of champion.build()) body.add(new THREE.Mesh(g))
      const fight = createFight(champion)
      fight.tick(0)
      champion.pose(body, fight.state)
      expect(new THREE.Box3().setFromObject(body).getSize(new THREE.Vector3()).y / champion.ahead).toBeGreaterThan(200 / 290)
      for (let age = -CHAMPION_ENTER; age < seconds + (champion.exit ?? CHAMPION_EXIT); age += 0.1) {
        fight.tick(age)
        champion.pose(body, fight.state)
        body.traverse((o) => expect([...o.position.toArray(), o.rotation.z, o.scale.x].every(Number.isFinite)).toBe(true))
      }
      expect(fight.state.beaten).toBe(false)
    })
  })

  it("has the chalk bag rat's face to the rider from its arrival to the fire alarm, though he climbs straight up at it (#2901)", () => {
    const { table, profile, trackScale, frameAt } = rideOf('level6')
    const path = championPath(gym, table, profile, trackScale, () => -Infinity)
    const anchor = new THREE.Group()
    const body = new THREE.Group()
    anchor.add(body)
    for (const g of gym.build()) body.add(new THREE.Mesh(g))
    const fight = createFight(gym)
    const eye = new THREE.Vector3()
    const face = new THREE.Vector3()
    for (let age = -0.4; age <= 3; age += 0.1) {
      fight.tick(age)
      pathAt(path, age, anchor.position)
      const { x, y, z } = frameAt(gym.from + age).eye
      eye.set(x, y, z)
      anchor.rotation.y = Math.atan2(x - anchor.position.x, z - anchor.position.z)
      gym.pose(body, fight.state)
      anchor.updateMatrixWorld(true)
      face.set(0, 0, 1).transformDirection(body.matrixWorld)
      expect(THREE.MathUtils.radToDeg(face.angleTo(eye.sub(body.getWorldPosition(new THREE.Vector3())))), `${age.toFixed(1)} s in`).toBeLessThan(40)
    }
  })

  it('has the stone frog dangle in front of a fast player, and hauls him straight off a slow one (#3370)', () => {
    const heightAfter = (fellAt: number, seconds: number) => {
      const body = new THREE.Group()
      for (const g of jungle.build()) body.add(new THREE.Mesh(g))
      const fight = createFight(jungle)
      fight.tick(fellAt)
      for (let n = 0; n < jungle.targets[0].hits; n++) fight.hit(0)
      fight.tick(fellAt + seconds)
      jungle.pose(body, fight.state)
      return body.position.y
    }
    expect(heightAfter(1.7, 1.5)).toBeLessThan(0)
    expect(heightAfter(1.7, jungle.exit!)).toBeGreaterThan(200)
    expect(heightAfter(4.7, 1)).toBeGreaterThan(200)
  })

  it('is no target before it arrives, a shield while shut, and none once a target is out', () => {
    const fight = createFight(mine)
    expect(fight.takes(0)).toBeUndefined()
    fight.tick(0.1)
    expect(fight.takes(0)).toBe(true)
    fight.tick(1.2)
    expect(fight.takes(0)).toBe(false)
    const king = createFight(inferno)
    king.tick(0)
    king.hit(0)
    expect(king.takes(0)).toBeUndefined()
    expect(king.takes(1)).toBe(true)
    expect(king.state.left).toBeCloseTo(4 / 5)
    king.tick(inferno.seconds)
    expect(king.takes(1)).toBeUndefined()
    expect(king.state).toMatchObject({ beaten: false, end: 0 })
  })
})
