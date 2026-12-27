import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DANCE, stepDance } from './chainLight'

const test = vi.hoisted(() => ({ stepped: false }))
vi.mock('@/testing/e2eState', () => ({ levelStepped: () => test.stepped }))
vi.mock('@/ui/reducedMotion', () => ({ prefersReducedMotion: () => false }))
vi.mock('@/audio/AudioEngine', () => ({ isAudioReady: () => true, audioNow: () => 0.2 }))
vi.mock('@/audio/musicEngine', () => ({ scrimPlayer: () => ({ musicGrid: () => ({ origin: 0, beatS: 0.4 }) }) }))

describe('stepDance', () => {
  beforeEach(() => {
    DANCE.value = 0
  })

  it("is drawn onto the score's beat in play", () => {
    test.stepped = false
    stepDance(0.1)
    // A quarter beat on, then 0.3 of the way to the audio clock's half beat
    expect(DANCE.value).toBeCloseTo(0.25 + 0.25 * 0.3)
  })

  it('leaves the audio clock alone while a test steps the level, and holds on a held frame', () => {
    test.stepped = true
    stepDance(0.1)
    stepDance(0)
    expect(DANCE.value).toBeCloseTo(0.2)
  })
})
