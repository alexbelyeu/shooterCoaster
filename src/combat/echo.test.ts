import { describe, expect, it } from 'vitest'
import { ECHO, createEchoMark, createEchoPings, echoBonus, emitPing, flareLevel, resetEchoPings, ringRadius } from './echo'
import { ECHO_KILL } from '@/levels/scoring'
import { flinchPhase, revealLevel, sweepEcho, unseen } from './echo.hot'

describe('echo ring', () => {
  it('grows from 0, eased out, to maxRadius at ringSeconds and holds there', () => {
    expect(ringRadius(-0.1)).toBe(0)
    expect(ringRadius(0)).toBe(0)
    expect(ringRadius(ECHO.ringSeconds / 2)).toBeCloseTo(ECHO.maxRadius * 0.875)
    expect(ringRadius(ECHO.ringSeconds)).toBe(ECHO.maxRadius)
    expect(ringRadius(5)).toBe(ECHO.maxRadius)
    const steps = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((u) => ringRadius(u * ECHO.ringSeconds))
    const growth = steps.map((r, i) => r - (i ? steps[i - 1] : 0))
    expect(growth.every((g, i) => g > 0 && (i === 0 || g < growth[i - 1]))).toBe(true)
  })
})

describe('flareLevel', () => {
  it('eases up from 0 over flareRiseSeconds, then fades to 0 at flareSeconds, with no frame-to-frame jump', () => {
    expect(flareLevel(-0.01)).toBe(0)
    expect(flareLevel(0)).toBe(0)
    expect(flareLevel(ECHO.flareSeconds)).toBe(0)
    expect(flareLevel(ECHO.flareRiseSeconds)).toBeGreaterThan(0.7)
    for (let t = 0; t < ECHO.flareSeconds + 0.1; t += 1 / 60) {
      expect(Math.abs(flareLevel(t + 1 / 60) - flareLevel(t))).toBeLessThan(0.35)
    }
  })
})

describe('unseen', () => {
  it('is an echo wave\'s bat with nothing left of its outline', () => {
    expect([unseen(true, 0), unseen(true, 0.1), unseen(false, 0)]).toEqual([true, false, false])
  })
})

describe('emitPing', () => {
  it('sends at most one ping per minGapSeconds, into the oldest of its slots', () => {
    const p = createEchoPings()
    expect(emitPing(p, 0, 0, 0, 1)).toBe(true)
    expect(emitPing(p, 0, 0, 0, 1 + ECHO.minGapSeconds / 2)).toBe(false)
    for (let i = 1; i <= ECHO.pings; i++) expect(emitPing(p, i, 0, 0, 1 + i * ECHO.minGapSeconds)).toBe(true)
    expect(p.serial).toBe(ECHO.pings + 1)
    // The first ping's slot went to the last one sent.
    expect(p.list.map((ping) => ping.x).sort()).toEqual([1, 2, 3, 4])
    resetEchoPings(p)
    expect(p.list.every((ping) => ping.serial === 0)).toBe(true)
    expect(emitPing(p, 0, 0, 0, 0)).toBe(true)
  })

  it('flares under 3 times a second however fast a held trigger fires (WCAG 2.3.1)', () => {
    const p = createEchoPings()
    const sent: number[] = []
    for (let f = 0; f < 600; f++) if (emitPing(p, 0, 0, 0, 1 + f / 60)) sent.push(1 + f / 60)
    for (const at of sent) expect(sent.filter((t) => t >= at && t < at + 1).length).toBeLessThan(3.01)
  })

  it("treats a slot sent after now as a previous run's: a Retry restarts the clock, and the next drift still pings", () => {
    const p = createEchoPings()
    expect(emitPing(p, 0, 0, 0, 20)).toBe(true)
    expect(emitPing(p, 1, 0, 0, 1)).toBe(true)
    expect(p.list.filter((ping) => ping.at === 1)).toHaveLength(1)
    expect(emitPing(p, 2, 0, 0, 1 + ECHO.minGapSeconds / 2)).toBe(false)
  })
})

describe('sweepEcho', () => {
  it('outlines a bat once, as its ring reaches it, for revealSeconds, and starts its flinch', () => {
    const p = createEchoPings()
    const m = createEchoMark()
    emitPing(p, 0, 0, 0, 10)
    const d = ringRadius(0.5)
    let reachedAt = -1
    let reveals = 0
    for (let t = 10; t <= 10 + ECHO.ringSeconds + 0.5; t += 1 / 60) {
      if (sweepEcho(p, m, d - 1, 0, 0, t)) {
        reveals++
        if (reachedAt < 0) reachedAt = t
      }
    }
    expect(reveals).toBe(1)
    expect(reachedAt - 10).toBeGreaterThan(0.45)
    expect(reachedAt - 10).toBeLessThan(0.5 + 1 / 60)
    expect(m.revealedUntil).toBeCloseTo(reachedAt + ECHO.revealSeconds)
    expect(revealLevel(m, reachedAt)).toBe(1)
    expect(revealLevel(m, m.revealedUntil - ECHO.fadeSeconds / 2)).toBeCloseTo(0.5)
    expect(revealLevel(m, m.revealedUntil + 0.01)).toBe(0)
    expect(flinchPhase(m, reachedAt)).toBe(0)
    expect(flinchPhase(m, reachedAt + ECHO.flinchSeconds / 2)).toBeCloseTo(0.5)
    expect(flinchPhase(m, reachedAt + ECHO.flinchSeconds + 0.01)).toBe(0)
  })

  it('never reaches a bat past maxRadius, nor after the ring has gone', () => {
    const p = createEchoPings()
    const m = createEchoMark()
    emitPing(p, 0, 0, 0, 0)
    for (let t = 0; t <= 2; t += 0.05) expect(sweepEcho(p, m, 0, ECHO.maxRadius + 1, 0, t)).toBe(false)
    expect(sweepEcho(p, m, 0, 0, 0, ECHO.ringSeconds + 0.1)).toBe(false)
  })

  it('a second ping reveals the same bat again', () => {
    const p = createEchoPings()
    const m = createEchoMark()
    emitPing(p, 0, 0, 0, 0)
    expect(sweepEcho(p, m, 0, 0, 0, 0.1)).toBe(true)
    expect(sweepEcho(p, m, 0, 0, 0, 0.2)).toBe(false)
    emitPing(p, 0, 0, 0, 1)
    expect(sweepEcho(p, m, 0, 0, 0, 1.1)).toBe(true)
    expect(m.revealedUntil).toBeCloseTo(1.1 + ECHO.revealSeconds)
  })
})

describe('echoBonus', () => {
  it('pays its score on an outlined bat and nothing on one in the dark', () => {
    const p = createEchoPings()
    const m = createEchoMark()
    expect(echoBonus(m, 0)).toBeNull()
    emitPing(p, 0, 0, 0, 0)
    sweepEcho(p, m, 0, 0, 0, 0.05)
    expect(echoBonus(m, 0.05 + ECHO.revealSeconds - 0.01)).toBe(ECHO_KILL)
    expect(echoBonus(m, 0.05 + ECHO.revealSeconds + 0.01)).toBeNull()
  })
})
