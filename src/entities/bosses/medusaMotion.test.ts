import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { RUN_SECONDS } from '@/levels/pacing'
import { applyHit, bossMaxScore, createBossState, currentPhase, exposedWeakPoints, hitScore, isDefeated, maxHp, weakPointHp, wornHarm, type BossSpec } from './bossModel'
import { MEDUSA } from './bossSpecs'
import {
  bustClearance, createStatues, MEDUSA_BODY, MEDUSA_BUST, MEDUSA_CRANE, MEDUSA_DEFEAT, MEDUSA_GAZE, MEDUSA_LOOM, MEDUSA_NIGHT, MEDUSA_RISE, MEDUSA_TIRES, SNAKE, SNAKE_LEAN,
} from './medusaMotion'
import { MEDUSA_BODY_GEO } from './medusaAssets'
import { MEDUSA_SIZE, SNAKE_SLOTS } from './bossBodies'
import {
  bendSnake, bodyPlacement, craneAcross, gazeBreak, gazeEdge, gazeEyes, gazeReach, laySnake, leanIntoView, lungeOut, nightStrike, prowlSide, riseAmount, snakeHarm, snakeLength, snakeShut, stoneReach,
  strikeLandsBetween, strikePose, turnStatues,
} from './medusaMotion.hot'

const N = SNAKE.segments
const pts = new Float32Array((N + 1) * 3)
const FORWARD = [0, 0, 1] as const
const head = () => [pts[N * 3], pts[N * 3 + 1], pts[N * 3 + 2]]
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

describe('Medusa spec', () => {
  it('four snakes, four more, the two of her stare, then the crown snake, and nothing else; 900 points; 26 hp, over 11 s at 3 hits a second after her rise', () => {
    expect(MEDUSA.weakPoints.map((w) => w.phase)).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 3])
    expect(MEDUSA.weakPoints).toHaveLength(SNAKE_SLOTS.length)
    SNAKE_SLOTS.forEach((s, i) => expect(MEDUSA.weakPoints[i].phase).toBe(s.phase))
    expect(MEDUSA.weakPoints.slice(8).map((w) => w.id)).toEqual(['stare-l', 'stare-r', 'crown'])
    for (const w of MEDUSA.weakPoints) expect(w.offset).toEqual([0, 0, 0])
    expect(bossMaxScore(MEDUSA)).toBe(900)
    expect(maxHp(MEDUSA)).toBe(26)
    const seconds = maxHp(MEDUSA) / 3 + MEDUSA_RISE.riseS + 2 * SNAKE.emergeS
    expect(seconds).toBeGreaterThan(11)
    expect(seconds).toBeLessThan(15)
  })

  it('her stare comes after the eight snakes and before the crown snake: only its two snakes are open in it (#1752)', () => {
    let state = createBossState(MEDUSA)
    const shootPhase = () => {
      const phase = currentPhase(state)
      for (const w of exposedWeakPoints(state)) for (let k = 0; k < w.hp; k++) state = applyHit(state, w.id)
      return phase
    }
    expect([shootPhase(), shootPhase()]).toEqual([0, 1])
    expect(exposedWeakPoints(state).map((w) => w.id)).toEqual(['stare-l', 'stare-r'])
    expect(shootPhase()).toBe(2)
    expect(exposedWeakPoints(state).map((w) => w.id)).toEqual(['crown'])
  })
})

describe('her stare (#1395)', () => {
  const { openS, spreadS, breakS, reach } = MEDUSA_GAZE

  it('opens her eyes, then sends the stone out from her: none before, the far side of the hall once spread', () => {
    expect(gazeEyes(-1, -1)).toBe(0)
    expect(gazeEyes(openS, -1)).toBe(1)
    expect(gazeReach(-1)).toBe(0)
    expect(gazeReach(openS)).toBe(0)
    expect(gazeReach(openS + spreadS)).toBe(reach)
    expect(gazeReach(openS + spreadS * 3)).toBe(reach)
  })

  it('spreads without ever drawing back, fastest out of her eyes', () => {
    let last = 0
    let lastStep = Infinity
    for (let t = openS + 0.1; t <= openS + spreadS; t += 0.1) {
      const r = gazeReach(t)
      expect(r).toBeGreaterThan(last)
      expect(r - last).toBeLessThanOrEqual(lastStep + 1e-6)
      lastStep = r - last
      last = r
    }
  })

  it('reaches the car on the finale, 15 to 30 m out, in under 3 s of her stare', () => {
    expect(gazeReach(3)).toBeGreaterThan(30 * (reach / 60))
  })

  it('cracks off out from her once both snakes of her stare are shot, and her eyes shut', () => {
    expect(gazeBreak(-1)).toBe(0)
    expect(gazeBreak(breakS)).toBe(reach)
    expect(gazeEyes(openS + 2, openS)).toBe(0)
  })

  it('greys the edges of the screen only while the stone holds the rider, fading as the crack nears', () => {
    const d = reach / 3
    expect(gazeEdge(d - 1, 0, d)).toBe(0)
    expect(gazeEdge(reach, 0, d)).toBe(1)
    expect(gazeEdge(reach, d, d)).toBe(0)
    expect(gazeEdge(reach, d * 0.99, d)).toBeGreaterThan(0)
  })
})

describe('snakeShut', () => {
  const alive = MEDUSA.weakPoints.map((w) => w.hp)
  it('a snake is shut while it sways coiled and another of its phase strikes, open from rearing to recoil', () => {
    const s = SNAKE_SLOTS[0]
    expect(snakeShut(0, -s.offset + 0.1 * s.period, alive)).toBe(true)
    expect(snakeShut(0, -s.offset + 0.6 * s.period, alive)).toBe(false)
  })
  it('always leaves one of the first four open, alone or with the rest dead; the next four and the crown never shut', () => {
    for (let t = 0; t < 12; t += 0.05) {
      const ids = SNAKE_SLOTS.flatMap((s, i) => (s.phase === 0 ? [i] : []))
      expect(ids.some((i) => !snakeShut(i, t, alive))).toBe(true)
      const lastOne = alive.map((h, i) => (i === ids[0] ? h : 0))
      expect(snakeShut(ids[0], t, lastOne)).toBe(false)
      SNAKE_SLOTS.forEach((s, i) => { if (s.phase > 0) expect(snakeShut(i, t, alive)).toBe(false) })
    }
  })

  it('opens the two on her left (+x) before the two on her right, so none is left when the ride swings away from that side (#2260)', () => {
    const open = [0, 0, 0, 0]
    for (let t = SNAKE.emergeS; t < 2.2; t += 0.05) for (let i = 0; i < 4; i++) if (!snakeShut(i, t, alive)) open[i] += 0.05
    const side = (sign: number) => open.reduce((n, s, i) => n + (Math.sign(SNAKE_SLOTS[i].root[0]) === sign ? s : 0), 0)
    expect(side(1)).toBeGreaterThan(side(-1) * 1.5)
  })
})

describe('her living statues by night (#2948)', () => {
  const FULL = MEDUSA.weakPoints.map((w) => w.hp)
  const live = (s: { awake: number[] }) => s.awake.flatMap((t, i) => (t >= 0 ? [i] : []))
  const side = (i: number) => Math.sign(SNAKE_SLOTS[i].root[0])

  it('wakes two, one each side of her, from +x first; none while they uncoil', () => {
    const s = createStatues(SNAKE_SLOTS.length)
    turnStatues(s, 0, FULL, 0.1, false)
    expect(live(s)).toEqual([])
    turnStatues(s, 0, FULL, 0.1, true)
    expect(live(s)).toHaveLength(2)
    expect(live(s).map(side).sort()).toEqual([-1, 1])
  })

  it('a hit turns that snake to stone at once and wakes another across from it, even with two left', () => {
    for (const alone of [[0, 1, 2, 3], [0, 1], [0, 3]]) {
      const hp = FULL.map((h, i) => (alone.includes(i) ? h : 0))
      const s = createStatues(SNAKE_SLOTS.length)
      turnStatues(s, 0, hp, 0.1, true)
      const shot = live(s)[0]
      const before = live(s)
      hp[shot]--
      turnStatues(s, 0, hp, 0.1, true)
      expect(live(s)).not.toContain(shot)
      expect(live(s)).toHaveLength(before.length)
      const woken = live(s).filter((i) => !before.includes(i))
      expect(woken.map(side)).toEqual([-side(shot)])
    }
  })

  it('unhit, a live snake strikes once, then rests while the others take their turns', () => {
    const s = createStatues(SNAKE_SLOTS.length)
    const turns = [0, 0, 0, 0, 0, 0, 0, 0]
    let was: number[] = []
    for (let t = 0; t < 8; t += 1 / 60) {
      turnStatues(s, 1, FULL, 1 / 60, true)
      expect(live(s)).toHaveLength(MEDUSA_NIGHT.live)
      for (const i of live(s)) if (!was.includes(i)) turns[i]++
      was = live(s)
    }
    expect(turns.slice(0, 4)).toEqual([0, 0, 0, 0])
    for (const n of turns.slice(4)) expect(n).toBeGreaterThanOrEqual(2)
  })

  it('the last one is always live', () => {
    const s = createStatues(SNAKE_SLOTS.length)
    const hp = FULL.map((h, i) => (i === 2 ? h : 0))
    for (let t = 0; t < 4; t += 1 / 60) {
      if (t > 2) hp[2] = 1
      turnStatues(s, 0, hp, 1 / 60, true)
      expect(live(s)).toEqual([2])
    }
  })

  it('rears back for most of a second before it strikes', () => {
    expect(nightStrike(-1)).toBe(0)
    expect(nightStrike(MEDUSA_NIGHT.rearS)).toBeCloseTo(-SNAKE.windup)
    expect(nightStrike(MEDUSA_NIGHT.strikeS)).toBeCloseTo(1)
    expect(nightStrike(MEDUSA_NIGHT.strikeS + MEDUSA_NIGHT.holdS)).toBe(1)
  })
})

describe('her rise, lean, duck and defeat', () => {
  it('rises out of the hub small and lands out in front of the star at full size', () => {
    const p = { y: 0, z: 0, scale: 0, pitch: 0 }
    bodyPlacement(0, 0, 0, p)
    expect(p).toMatchObject({ y: MEDUSA_RISE.from[1], z: MEDUSA_RISE.from[2], scale: MEDUSA_RISE.fromScale })
    bodyPlacement(MEDUSA_RISE.riseS, 0, 0, p)
    expect(p).toMatchObject({ y: 0, z: MEDUSA_BODY.out, scale: 1, pitch: 0 })
    bodyPlacement(10, 1, 0, p)
    expect(p.z).toBe(MEDUSA_BODY.out + MEDUSA_RISE.leanOut)
    expect(p.pitch).toBeCloseTo(MEDUSA_RISE.leanPitch)
    expect(p.y).toBe(MEDUSA_RISE.leanUp)
    bodyPlacement(10, 0, 1, p)
    expect(p).toMatchObject({ y: -MEDUSA_RISE.duck, z: MEDUSA_BODY.out, pitch: 0 })
    expect(riseAmount(MEDUSA_RISE.riseS / 2)).toBeCloseTo(0.5)
  })

  it('keeps her carved shoulders and gown inside the shapes the rails are held clear of', () => {
    const { position } = MEDUSA_BODY_GEO.attributes
    let furthest = 0
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < -58) furthest = Math.max(furthest, bustClearance([position.getX(i), position.getY(i), position.getZ(i)], 3))
    }
    expect(furthest).toBeLessThanOrEqual(1)
  })

  it('turns to stone from the crown past her shoulders, cracks, and breaks with time to fall before the run ends', () => {
    const { stoneS, breakS, goneS, crown, reach } = MEDUSA_DEFEAT
    expect(stoneReach(-1)).toBe(0)
    expect(stoneReach(stoneS)).toBe(reach)
    // The stone's front fades in over its last 70 units (`petrifyShader`); her bust's far corners are her shoulders' ends.
    const { at, radii } = MEDUSA_BUST.shoulders
    for (const side of [-1, 1]) expect(MEDUSA_SIZE * Math.hypot(at[0] + side * radii[0] - crown[0], at[1] - radii[1] - crown[1], at[2] - crown[2]) + 70).toBeLessThan(reach)
    expect(stoneS).toBeLessThan(0.5)
    expect(stoneS).toBeLessThan(breakS)
    expect(breakS).toBeLessThan(1.5)
    expect(goneS).toBeGreaterThan(1.9)
  })
})

describe('snakes', () => {
  it('strike once a period, landing at full reach, rearing back first', () => {
    for (const s of SNAKE_SLOTS) {
      let lands = 0
      let min = 0
      for (let t = 0; t < 20; t += 0.01) {
        const pose = strikePose(s, t)
        min = Math.min(min, pose)
        expect(pose).toBeLessThanOrEqual(1)
        if (strikeLandsBetween(s, t, t + 0.01)) {
          lands++
          expect(strikePose(s, t + 0.01)).toBeGreaterThan(0.95)
        }
      }
      expect(lands).toBeGreaterThanOrEqual(Math.floor(20 / s.period))
      expect(lands).toBeLessThanOrEqual(Math.ceil(20 / s.period))
      expect(min).toBeCloseTo(-SNAKE.windup)
    }
  })

  it('take turns: no two snakes of a phase land within 0.3 s of each other', () => {
    for (const phase of [0, 1]) {
      const slots = SNAKE_SLOTS.filter((s) => s.phase === phase)
      const landsAt = slots.map((s) => (((SNAKE.holdAt * s.period - s.offset) % s.period) + s.period) % s.period).sort((a, b) => a - b)
      const gaps = landsAt.map((t, i) => (i === 0 ? landsAt[0] + slots[0].period - landsAt[landsAt.length - 1] : t - landsAt[i - 1]))
      expect(Math.min(...gaps)).toBeGreaterThan(0.3)
    }
  })

  it('grow from their root in the curls, coiled away until their phase, a stub once shot', () => {
    const s = SNAKE_SLOTS[0]
    expect(snakeLength(s, null, 5, true)).toBe(0)
    expect(snakeLength(s, 1, 1 + SNAKE.emergeS, true)).toBe(1)
    expect(snakeLength(s, 1, 9, false)).toBe(SNAKE.stub)
    laySnake(s, 0, 0, true, FORWARD, pts)
    for (let k = 0; k <= N; k++) expect(dist([pts[k * 3], pts[k * 3 + 1], pts[k * 3 + 2]], s.root)).toBeCloseTo(0)
    laySnake(s, 0, 1, true, FORWARD, pts)
    expect([pts[0], pts[1], pts[2]]).toEqual([...s.root])
    expect(dist(head(), s.root)).toBeGreaterThan(s.length * 0.6)
  })

  it('at rest every head is out beyond her curls and clear of her face', () => {
    for (const s of SNAKE_SLOTS) {
      for (let t = 0; t < s.period; t += 0.05) {
        if (strikePose(s, t) !== 0) continue
        laySnake(s, t, 1, true, FORWARD, pts)
        const h = head()
        expect(dist(h, MEDUSA_BODY.head)).toBeGreaterThan(110)
        const onFace = Math.abs(h[0]) < 50 && h[1] > -30 && h[1] < 90 && h[2] > 30
        expect(onFace).toBe(false)
      }
    }
  })

  it('strike along the way to the camera', () => {
    const s = SNAKE_SLOTS[2]
    const t = SNAKE.holdAt * s.period - s.offset + s.period
    laySnake(s, t - (SNAKE.holdAt - SNAKE.windupAt) * s.period + 0.01, 1, true, FORWARD, pts)
    const rest = head()
    laySnake(s, t, 1, true, FORWARD, pts)
    const struck = head()
    expect(struck[2] - rest[2]).toBeGreaterThan(s.length)
  })
})

describe('her crane across on an upright phone (#2950)', () => {
  const { within, most } = MEDUSA_CRANE

  it('leaves a face near the middle alone and brings one past it back to `within`, against the side it is on', () => {
    expect(craneAcross(within, 300, 0.5)).toBeCloseTo(0)
    expect(craneAcross(within + 0.2, 300, 0.5)).toBeCloseTo(-30)
    expect(craneAcross(-within - 0.2, 300, 0.5)).toBeCloseTo(30)
  })

  it('goes no further than she can', () => {
    expect(craneAcross(5, 300, 0.5)).toBe(-most)
  })
})

describe('her snakes on an upright phone (#2315)', () => {
  const camera = new THREE.PerspectiveCamera(100, 390 / 844, 1, 5000)
  camera.position.set(0, 60, 600)
  camera.updateMatrixWorld()
  const root = new THREE.Object3D()
  const lean = (at: THREE.Vector3, most = Infinity) => leanIntoView(at, camera.position, root, camera, most, new THREE.Vector3())
  const across = (p: THREE.Vector3) => p.clone().project(camera).x

  it('leaves a head inside the view alone, and one behind the camera', () => {
    expect(lean(new THREE.Vector3(100, 60, 0)).length()).toBe(0)
    expect(lean(new THREE.Vector3(900, 60, 900)).length()).toBe(0)
  })

  it('leans one outside it in to `within` of the middle, nearer the eye, no further than the snake can', () => {
    for (const x of [-450, 450]) {
      const at = new THREE.Vector3(x, 60, 0)
      const by = lean(at)
      expect(across(at.clone().add(by))).toBeCloseTo(Math.sign(x) * SNAKE_LEAN.within)
      expect(by.z).toBeGreaterThan(0)
      expect(lean(at, 50).length()).toBeCloseTo(50)
    }
  })

  it('never brings a head further than `forwardMost` of the way to the eye for it, however far off it is', () => {
    const at = new THREE.Vector3(2000, 60, 0)
    expect(lean(at).z / 600).toBeCloseTo(SNAKE_LEAN.forwardMost)
  })

  it('bends from the root to the head', () => {
    const s = SNAKE_SLOTS[5]
    laySnake(s, 0, 1, true, FORWARD, pts)
    const before = head()
    bendSnake(pts, new THREE.Vector3(100, 0, 40))
    expect([pts[0], pts[1], pts[2]]).toEqual([...s.root])
    expect(dist(head(), [before[0] + 100, before[1], before[2] + 40])).toBeLessThan(1e-3)
  })
})

describe('her lunges out of the star', () => {
  const during = ([from, to]: readonly number[]) => (from + to) / 2

  it('looms on a wide view over a rider still on her side snakes, never over one who has met her stare (#3075)', () => {
    const { at: [from, to], back, backUntil } = MEDUSA_LOOM
    expect(lungeOut(during(MEDUSA_LOOM.at), false, false)).toBe(MEDUSA_LOOM.out)
    expect(lungeOut(during(MEDUSA_LOOM.at), false, true)).toBe(0)
    expect(lungeOut(from - 0.1, false, false)).toBe(0)
    expect(lungeOut(to + 0.1, false, false), 'then draws back').toBe(-back)
    expect(lungeOut(to + 0.1, false, true)).toBe(0)
    expect(lungeOut(backUntil + 0.1, false, false)).toBe(0)
  })

  it("prowls to one side of a phone's night view and then the other, never further than she cranes (#3299)", () => {
    const [left, right, until] = MEDUSA_CRANE.prowlAt
    expect([left - 0.1, left, right, until].map(prowlSide)).toEqual([0, -1, 1, 0])
    expect(craneAcross(0, 100, 1, -1)).toBeCloseTo(-MEDUSA_CRANE.within * 100)
    expect(craneAcross(0, 100, 1, 1)).toBeCloseTo(MEDUSA_CRANE.within * 100)
    expect(craneAcross(0, 1000, 1, 1)).toBe(MEDUSA_CRANE.most)
  })

  it("keeps a phone's lunge to a phone and the loom to a wide view", () => {
    expect(lungeOut(during(MEDUSA_CRANE.lungeAt), true, false)).toBe(MEDUSA_CRANE.lunge)
    expect(lungeOut(during(MEDUSA_CRANE.lungeAt), false, false)).toBe(0)
    expect(lungeOut(during(MEDUSA_LOOM.at), true, false)).toBe(0)
  })
})

describe('her fight with a slow rider (#3366)', () => {
  /** Shoots every `every` s, all on her: whole hits on her open snakes, each stage's snakes uncoiling first. Level second she falls (null: she gets away) and what the fight paid. */
  const fight = (boss: BossSpec, rate: number, tires = snakeHarm) => {
    const at = shippedLevel('level6').boss!.at
    let state = createBossState(boss)
    let secondAt: number | null = null
    let openAt = SNAKE.emergeS
    let paid = 0
    for (let n = 1; at + n / rate < RUN_SECONDS; n++) {
      const age = n / rate
      if (age < openAt) continue
      const phase = currentPhase(state)
      // As the ride reviews' player spreads its shots: the snake of the stage with the most left.
      const w = exposedWeakPoints(state).reduce((a, b) => (weakPointHp(state, b.id) > weakPointHp(state, a.id) ? b : a))
      const worn = wornHarm(w.worn, RUN_SECONDS - at - age)
      const next = applyHit(state, w.id, tires(phase, secondAt) * worn)
      paid += hitScore(state, next, w.id, worn)
      state = next
      if (isDefeated(state)) return { fellAt: at + age, paid }
      if (currentPhase(state) !== phase) {
        openAt = age + SNAKE.emergeS
        secondAt ??= age
      }
    }
    return { fellAt: null, paid }
  }
  const asBefore: BossSpec = { ...MEDUSA, weakPoints: MEDUSA.weakPoints.map((w) => ({ ...w, worn: undefined })) }

  it('falls to one hit a second from 56 s, a second or more before the end, and got away before', () => {
    const { fellAt, paid } = fight(MEDUSA, 1)
    expect(fellAt).toBeGreaterThanOrEqual(56)
    expect(fellAt).toBeLessThanOrEqual(RUN_SECONDS - 1)
    expect(paid).toBeLessThanOrEqual(bossMaxScore(MEDUSA))
    expect(fight(asBefore, 1, () => 1).fellAt).toBeNull()
  })

  it('falls to every rate between one and three hits a second', () => {
    for (let rate = 1; rate <= 3; rate += 0.1) expect(fight(MEDUSA, rate).fellAt, `${rate.toFixed(1)} a second`).not.toBeNull()
  })

  it('is as it was with three hits a second', () => {
    expect(fight(MEDUSA, 3)).toEqual(fight(asBefore, 3, () => 1))
  })

  it("tires only her side and stare snakes, never the crown's", () => {
    expect([0, 1, 2, 3].map((phase) => snakeHarm(phase, MEDUSA_TIRES.afterS + 0.1))).toEqual([3, 3, 3, 1])
    expect([snakeHarm(0, null), snakeHarm(1, 6.8)]).toEqual([1, 1])
  })
})
