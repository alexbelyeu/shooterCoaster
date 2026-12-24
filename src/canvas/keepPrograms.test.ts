import { describe, expect, it } from 'vitest'
import type { WebGLRenderer } from 'three'
import { keepPrograms } from './keepPrograms'

describe('keepPrograms (#2558)', () => {
  it('holds each program once, however often the title is left', () => {
    const first = { usedTimes: 2 }
    const later = { usedTimes: 1 }
    const programs = [first]
    const gl = { info: { programs } } as unknown as WebGLRenderer
    keepPrograms(gl)
    programs.push(later)
    keepPrograms(gl)
    expect([first.usedTimes, later.usedTimes]).toEqual([3, 2])
  })
})
