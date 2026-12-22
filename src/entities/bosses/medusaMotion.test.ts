import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { applyHit, bossMaxScore, createBossState, currentPhase, exposedWeakPoints, maxHp } from './bossModel'
import { MEDUSA } from './bossSpecs'
import {
  MEDUSA_ARM, MEDUSA_BODY, MEDUSA_BUST, MEDUSA_DEFEAT, MEDUSA_GAZE, MEDUSA_MAX_YAW, MEDUSA_REST_BACK, MEDUSA_RISE, SNAKE, SNAKE_LEAN, type RootPose,
} from './medusaMotion'
import { SNAKE_SLOTS } from './bossBodies'
import {
  armPlant, bendSnake, bodyPlacement, defeatSink, gazeBreak, gazeEdge, gazeEyes, gazeReach, handBasis, hubToRoot, laughShake, laySnake, leanIntoView, riseAmount, snakeLength, snakeShut, solveArm,
  strikeLandsBetween, strikePose,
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

describe('her rise, lean, duck and defeat', () => {
  it('rises out of the hub small and lands out in front of the star at full size', () => {
    const p = { y: 0, z: 0, scale: 0, pitch: 0 }
    bodyPlacement(0, 0, 0, -1, p)
    expect(p).toMatchObject({ y: MEDUSA_RISE.from[1], z: MEDUSA_RISE.from[2], scale: MEDUSA_RISE.fromScale })
    bodyPlacement(MEDUSA_RISE.riseS, 0, 0, -1, p)
    expect(p).toMatchObject({ y: 0, z: MEDUSA_BODY.out, scale: 1, pitch: 0 })
    bodyPlacement(10, 1, 0, -1, p)
    expect(p.z).toBe(MEDUSA_BODY.out + MEDUSA_RISE.leanOut)
    expect(p.pitch).toBeCloseTo(MEDUSA_RISE.leanPitch)
    expect(p.y).toBe(0)
    bodyPlacement(10, 0, 1, -1, p)
    expect(p).toMatchObject({ y: -MEDUSA_RISE.duck, z: MEDUSA_BODY.out, pitch: 0 })
    expect(riseAmount(MEDUSA_RISE.riseS / 2)).toBeCloseTo(0.5)
  })

  it('laughs (head back, shaking), then sinks back into the hub', () => {
    const p = { y: 0, z: 0, scale: 0, pitch: 0 }
    bodyPlacement(10, 0, 1, 0.5, p)
    expect(p.pitch).toBeLessThan(0)
    expect(Math.abs(laughShake(0.05))).toBeGreaterThan(0)
    expect(laughShake(MEDUSA_DEFEAT.laughS + 0.1)).toBe(0)
    expect(laughShake(-1)).toBe(0)
    expect(defeatSink(MEDUSA_DEFEAT.laughS)).toBe(0)
    bodyPlacement(10, 0, 1, MEDUSA_DEFEAT.laughS + MEDUSA_DEFEAT.sinkS, p)
    expect(p).toMatchObject({ y: MEDUSA_RISE.from[1], z: MEDUSA_RISE.from[2], scale: MEDUSA_RISE.fromScale })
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

  it('bends from the root to the head', () => {
    const s = SNAKE_SLOTS[5]
    laySnake(s, 0, 1, true, FORWARD, pts)
    const before = head()
    bendSnake(pts, new THREE.Vector3(100, 0, 40))
    expect([pts[0], pts[1], pts[2]]).toEqual([...s.root])
    expect(dist(head(), [before[0] + 100, before[1], before[2] + 40])).toBeLessThan(1e-3)
  })
})

describe('her arms (#952)', () => {
  const place = { y: 0, z: 0, scale: 1, pitch: 0 }
  const grip = [0, 0, 0]
  const elbow = [0, 0, 0]
  const wrist = [0, 0, 0]
  const wall = [0, 0, 0]
  /** Her arm on `side` solved to its grip on the wall, risen, leant out or ducked, turned `yaw`; `wall` the wall's normal. */
  const solve = (side: number, lean: number, duck: number, yaw: number) => {
    bodyPlacement(5, lean, duck, -1, place)
    const pose: RootPose = { ...place, yaw, roll: 0 }
    hubToRoot(0, 0, 1, pose, wall, false)
    hubToRoot(side * MEDUSA_ARM.grip[0], MEDUSA_ARM.grip[1], MEDUSA_ARM.grip[2], pose, grip)
    const shoulder = [side * MEDUSA_ARM.shoulder[0], MEDUSA_ARM.shoulder[1], MEDUSA_ARM.shoulder[2]]
    solveArm(shoulder, grip, [side * MEDUSA_ARM.pole[0], MEDUSA_ARM.pole[1], MEDUSA_ARM.pole[2]], MEDUSA_ARM.upper, MEDUSA_ARM.fore, elbow, wrist)
    return shoulder
  }
  const poses = [[0, 0], [1, 0], [0, 1]].flatMap(([lean, duck]) =>
    [-1, 1].flatMap((side) => [-1, -0.5, 0, 0.5, 1].map((k) => [side, lean, duck, k * MEDUSA_MAX_YAW] as const)))

  it('takes a point from the hub into her root the way three places her (YXZ turn, pitch, roll, offset, scale)', () => {
    const pose: RootPose = { y: -30, z: 50, scale: 0.7, pitch: 0.2, yaw: -0.3, roll: 0.05 }
    const root = new THREE.Object3D()
    root.rotation.order = 'YXZ'
    root.rotation.set(pose.pitch, pose.yaw, pose.roll)
    root.position.set(0, pose.y, pose.z)
    root.scale.setScalar(pose.scale)
    root.updateMatrixWorld()
    const out = [0, 0, 0]
    hubToRoot(120, -40, -20, pose, out)
    const want = root.worldToLocal(new THREE.Vector3(120, -40, -20))
    expect(dist(out, want.toArray())).toBeLessThan(1e-9)
    hubToRoot(0, 0, 1, pose, out, false)
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion.clone().invert())
    expect(dist(out, dir.toArray())).toBeLessThan(1e-9)
  })

  it('keeps her bones their length, and stops short on the line to a target out of reach', () => {
    const shoulder = [0, 0, 0]
    solveArm(shoulder, [400, 0, 0], [0, -1, 0], 98, 88, elbow, wrist)
    expect(wrist[0]).toBeCloseTo(186, 1)
    expect(wrist[1]).toBeCloseTo(0, 6)
    solveArm(shoulder, [80, 60, -40], [0, -1, 0], 98, 88, elbow, wrist)
    expect(dist(shoulder, elbow)).toBeCloseTo(98, 6)
    expect(dist(elbow, wrist)).toBeCloseTo(88, 6)
    expect(dist(wrist, [80, 60, -40])).toBeLessThan(1e-6)
    expect(elbow[1]).toBeLessThan(0)
  })

  it('pins each hand to its grip on the wall however far she turns, leant out or ducked, elbows out and back, behind her bust', () => {
    const shouldersFront = MEDUSA_BUST.shoulders.at[2] + MEDUSA_BUST.shoulders.radii[2]
    const misses: string[] = []
    for (const [side, lean, duck, yaw] of poses) {
      const shoulder = solve(side, lean, duck, yaw)
      const pose = `side ${side} lean ${lean} duck ${duck} yaw ${yaw.toFixed(2)}`
      if (dist(wrist, grip) > 0.01) misses.push(`${pose}: short of the wall by ${dist(wrist, grip).toFixed(1)}`)
      if (elbow[0] * side < shoulder[0] * side) misses.push(`${pose}: elbow inside her shoulder`)
      if (elbow[2] > shoulder[2]) misses.push(`${pose}: elbow in front of her shoulder`)
      if (Math.max(elbow[2], wrist[2]) > shouldersFront) misses.push(`${pose}: arm in front of her bust`)
    }
    expect(misses).toEqual([])
  })

  it('turns each hand from the rider to the wall as it plants, an orthonormal right-handed basis with its fingers along the forearm', () => {
    const x = [0, 0, 0]
    const y = [0, 0, 0]
    const z = [0, 0, 0]
    const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    let worst = 0
    const misses: string[] = []
    for (const [side, lean, duck, yaw] of poses) {
      solve(side, lean, duck, yaw)
      const fore = [wrist[0] - elbow[0], wrist[1] - elbow[1], wrist[2] - elbow[2]]
      for (const plant of [0, 0.25, 0.5, 0.75, 1]) {
        handBasis(wall, elbow, wrist, plant, x, y, z)
        const cross = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]]
        worst = Math.max(worst, ...[dot(x, x) - 1, dot(y, y) - 1, dot(z, z) - 1, dot(x, y), dot(y, z), dot(z, x), dist(x, cross)].map(Math.abs))
        const pose = `side ${side} lean ${lean} duck ${duck} yaw ${yaw.toFixed(2)} plant ${plant}`
        if (dot(z, fore) <= 0) misses.push(`${pose}: fingers back up the forearm`)
        if (plant === 0 && dist(y, MEDUSA_REST_BACK) > 1e-9) misses.push(`${pose}: back not at rest`)
        if (plant === 1 && dist(y, wall) > 1e-9) misses.push(`${pose}: back not out of the wall`)
      }
    }
    expect(misses).toEqual([])
    expect(worst).toBeLessThan(1e-9)
  })

  it('plants her hands late in her rise and lets go once she has laughed, as she sinks', () => {
    expect(armPlant(0, -1)).toBe(0)
    expect(armPlant(MEDUSA_ARM.plantAt, -1)).toBe(0)
    expect(armPlant(MEDUSA_RISE.riseS, -1)).toBeGreaterThan(0.5)
    expect(armPlant(MEDUSA_ARM.plantAt + MEDUSA_ARM.plantS, -1)).toBe(1)
    expect(armPlant(20, MEDUSA_DEFEAT.laughS)).toBe(1)
    expect(armPlant(20, MEDUSA_DEFEAT.laughS + MEDUSA_ARM.letGoS)).toBe(0)
  })
})
