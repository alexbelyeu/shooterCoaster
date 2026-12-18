import { describe, expect, it } from 'vitest'
import { inStone } from './stoneGaze'

describe('inStone', () => {
  it('is nothing with no gaze', () => {
    expect(inStone(0, 0, 0)).toBe(false)
  })
  it('holds a pest inside her reach, not one past it', () => {
    expect(inStone(300, 500, 0)).toBe(true)
    expect(inStone(600, 500, 0)).toBe(false)
  })
  it('frees a pest once the stone has cracked off out to it', () => {
    expect(inStone(300, 500, 200)).toBe(true)
    expect(inStone(300, 500, 400)).toBe(false)
  })
})
