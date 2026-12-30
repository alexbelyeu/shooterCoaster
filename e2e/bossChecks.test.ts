import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { RUN_SECONDS } from '@/levels/pacing'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { towOf } from '@/track/mechanics'
import { GUARDIAN_DIVE } from '@/entities/bosses/guardianMotion.hot'
import { guardianThroat } from '@/entities/bosses/guardianThroat'
import { HOLES } from '@/entities/bosses/scorpionSinkhole'
import { BOSS_CHECKS } from './bossChecks.mjs'
import { BOSS_FIGHT_SECONDS } from './pacingMetric.mjs'

/** Seconds after the boss's arrival the step may ride to: the face-off her level's track keeps her in view for (gymTrack.test.ts). */
const FACE_OFF_SECONDS = 4

/** The lap fraction (arc length, as `rideTo` takes it) the ride reaches at each 0.1 s from GO. */
function lapFractions(levelId: string): number[] {
  const track = shippedLevel(levelId).track
  const table = buildArcTable(createTrackCurve(track))
  return rideProfile(table, rideModel(track, table), RUN_SECONDS + 5).map((s) => s / table.length)
}

/** The ride's time at the first 0.1 s step that reaches `fraction` of the lap. */
const secondsAt = (fractions: number[], fraction: number) => fractions.findIndex((f) => f >= fraction) / 10

describe('the boss step rides to its boss (#769)', () => {
  const riding = BOSS_CHECKS.filter((c) => c.rideTo !== undefined)

  it('has a check that rides', () => {
    expect(riding.map((c) => c.level)).toContain('level6')
  })

  for (const check of riding) {
    const at = shippedLevel(check.level).boss!.at
    const faceOff = check.faceOffS ?? FACE_OFF_SECONDS

    it(`${check.level}: rideTo is in the boss's first ${faceOff} s`, () => {
      const t = secondsAt(lapFractions(check.level), check.rideTo!)
      expect(t, `rideTo ${check.rideTo} is ridden at ${t} s; the boss arrives at ${at} s`).toBeGreaterThanOrEqual(at)
      expect(t, `rideTo ${check.rideTo} is ridden at ${t} s; the boss arrives at ${at} s`).toBeLessThanOrEqual(at + faceOff)
    })

    it(`${check.level}: summonAt is past rideTo, in the boss's first ${FACE_OFF_SECONDS} s`, () => {
      if (check.summonAt === undefined) return
      expect(check.summonAt).toBeGreaterThan(check.rideTo!)
      expect(secondsAt(lapFractions(check.level), check.summonAt), `summonAt ${check.summonAt}`).toBeLessThanOrEqual(at + FACE_OFF_SECONDS)
    })

    it(`${check.level}: towShots come before rideTo, in order`, () => {
      const at = (check.towShots ?? []).map((s) => s.at)
      at.forEach((f, i) => expect(f).toBeGreaterThan(i ? at[i - 1] : 0))
      if (at.length) expect(at[at.length - 1]).toBeLessThan(check.rideTo!)
    })

    it(`${check.level}: the hand-off is ridden on the line, then just past its tow's end (#1890)`, () => {
      if (!check.handoff) return
      const tow = towOf(shippedLevel(check.level).track.mechanics)!
      expect(check.handoff.settleAt).toBeGreaterThan(tow.from)
      expect(check.handoff.settleAt).toBeLessThan(tow.to)
      expect(check.handoff.at).toBeGreaterThan(tow.to)
      expect(check.handoff.at).toBeLessThan(tow.to + 0.005)
    })

    it(`${check.level}: passShots come after rideTo, in order, before the run ends`, () => {
      const fractions = lapFractions(check.level)
      const shots = check.passShots ?? []
      expect([...shots].sort((a, b) => a - b)).toEqual(shots)
      for (const f of shots) {
        expect(f).toBeGreaterThan(check.rideTo!)
        expect(secondsAt(fractions, f), `passShot ${f}`).toBeLessThanOrEqual(RUN_SECONDS)
      }
    })
  }

  it("level8: lastShot rides into the Guardian's throat, short of where it pulls its head back off a car that reaches its heart", () => {
    const check = BOSS_CHECKS.find((c) => c.level === 'level8')!
    const table = buildArcTable(createTrackCurve(shippedLevel('level8').track))
    const throat = guardianThroat(table)!
    const s = check.lastShot!.at * table.length
    expect(s).toBeGreaterThan(throat.mouthS)
    expect(s).toBeLessThan(throat.heartS - GUARDIAN_DIVE.recoilAhead)
  })

  it("level2: lastRideTo reaches the Giant Scorpion's dive, before the run ends", () => {
    const check = BOSS_CHECKS.find((c) => c.level === 'level2')!
    expect(check.lastRideTo).toBeGreaterThanOrEqual(HOLES[0].fromT[0])
    expect(check.lastRideTo, 'in the first hole').toBeLessThan(HOLES[1].fromT[0])
    expect(secondsAt(lapFractions('level2'), check.lastRideTo!)).toBeLessThanOrEqual(RUN_SECONDS)
  })
})

describe("the boss step's fight window (#2082)", () => {
  it.each(BOSS_CHECKS.map((c) => [c.level, (c as { fightSeconds?: number }).fightSeconds ?? BOSS_FIGHT_SECONDS] as const))(
    '%s: a fight of %d s fits between its boss arriving and the run ending',
    (level, seconds) => {
      const boss = shippedLevel(level).boss
      expect(boss).toBeDefined()
      expect(seconds).toBeLessThanOrEqual(RUN_SECONDS - boss!.at)
    },
  )
})
