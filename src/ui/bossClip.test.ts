import { describe, expect, it } from 'vitest'
import { KILLCAM, killCamSize, playbackFrame, ringCapacity } from '@/canvas/killCam'
import { clipFile, clipSeconds, clipType, inTail, recordStep, wholeClip } from './bossClip'

const stampsFor = (lean: boolean) => {
  const size = killCamSize(lean)
  return Array.from({ length: ringCapacity(size) - 2 }, (_, i) => i / size.fps)
}

describe('the boss clip (#2692)', () => {
  it('runs 4 to 8 s, from a whole kill-cam to a single frame', () => {
    for (const stamps of [stampsFor(false), stampsFor(true), [0, 0.03, 0.06], [0]]) {
      expect(clipSeconds(stamps)).toBeGreaterThanOrEqual(4.5)
      expect(clipSeconds(stamps)).toBeLessThanOrEqual(7.5)
    }
  })

  it('plays every frame in order to the last and holds it, never looping', () => {
    const stamps = stampsFor(false)
    const seconds = clipSeconds(stamps)
    const hold = seconds - stamps[stamps.length - 1] / KILLCAM.speed
    const shown = Array.from({ length: Math.floor(seconds * 60) }, (_, i) => playbackFrame(stamps, i / 60, KILLCAM.speed, hold))
    expect(new Set(shown).size).toBe(stamps.length)
    expect(shown).toEqual([...shown].sort((a, b) => a - b))
    expect(shown[shown.length - 1]).toBe(stamps.length - 1)
  })

  /** Runs a recording at 60 a second with the page stalled for `stall` seconds from `at`; the file ends at its last picture but one, as a lone picture after a gap is dropped. */
  const record = (seconds: number, at: number, stall: number) => {
    let tailAt = Infinity
    let drawnAt = 0
    let before = 0
    for (let t = at === 0 ? stall : 0; ; t += t < at && t + 1 / 60 >= at ? stall : 1 / 60) {
      const step = recordStep(t, 0, tailAt, drawnAt, seconds)
      if (step === 'draw') {
        before = drawnAt
        drawnAt = t
        if (inTail(t, seconds)) tailAt = Math.min(tailAt, t)
      }
      if (step === 'stop') return before
      if (step === 'again') return null
    }
  }

  it('sends no file under 4 s or over 8 s, whatever was drawn (#3069)', () => {
    expect([0, 0.29, 3.9, 9.23, NaN, Infinity].filter(wholeClip)).toEqual([])
    expect([4, 5.14, 7.9].every(wholeClip)).toBe(true)
  })

  it('is 4 to 8 s long wherever the page stalls, or recorded again (#2827)', () => {
    for (const seconds of [clipSeconds(stampsFor(false)), clipSeconds(stampsFor(true)), clipSeconds([0])]) {
      expect(record(seconds, 0, 5.2)).not.toBeNull()
      expect(record(seconds, 2, 20)).toBeNull()
      expect(record(seconds, 4.7, 20)).toBeGreaterThan(4.4)
      for (let at = 0; at < seconds; at += 0.25)
        for (const stall of [0.02, 0.9, 1.6, 5.2, 12]) {
          const length = record(seconds, at, stall)
          if (length === null) expect(at + stall).toBeGreaterThan(7.9)
          else {
            expect(length).toBeGreaterThanOrEqual(4.4)
            expect(length).toBeLessThanOrEqual(8)
          }
        }
    }
  })

  it('is recorded again when the recorder was slow to start, as its file may have begun long before', () => {
    expect(recordStep(0, 0.7, Infinity, 0, 5.2)).toBe('draw')
    expect(recordStep(0, 5.2, Infinity, 0, 5.2)).toBe('again')
    expect(recordStep(7, 0.7, Infinity, 1, 5.2)).toBe('draw')
    expect(recordStep(7, 1.2, Infinity, 1, 5.2)).toBe('again')
  })

  it('names the file for what is in it and drops the codecs from its type', () => {
    const run = { levelId: 'level3', score: 12345 }
    const mp4 = clipFile([], 'video/mp4;codecs=avc1.42E01F', run)
    expect([mp4.name, mp4.type]).toEqual(['shootercoaster-level3-12345.mp4', 'video/mp4'])
    const webm = clipFile([], 'video/webm', run)
    expect([webm.name, webm.type]).toEqual(['shootercoaster-level3-12345.webm', 'video/webm'])
  })

  it('offers nothing where the browser has no recorder', () => {
    expect(clipType()).toBeUndefined()
  })
})
