import { describe, expect, it } from 'vitest'
import { KILLCAM, killCamSize, playbackFrame, ringCapacity } from '@/canvas/killCam'
import { clipFile, clipSeconds, clipType } from './bossClip'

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
