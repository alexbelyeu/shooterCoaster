import { describe, expect, it, vi } from 'vitest'
import { disposeAll } from './disposeAll'

describe('disposeAll', () => {
  it('disposes a thing, and every thing in nested arrays and records', () => {
    const [a, b, c] = [0, 1, 2].map(() => ({ dispose: vi.fn() }))
    disposeAll(a)
    disposeAll({ b, stalls: [{ neutral: c }], width: 4, label: 'x', none: null })
    for (const thing of [a, b, c]) expect(thing.dispose).toHaveBeenCalledTimes(1)
  })

  it('does not walk into a class instance without a dispose', () => {
    class Mesh {
      geometry = { dispose: vi.fn() }
    }
    const mesh = new Mesh()
    disposeAll([mesh])
    expect(mesh.geometry.dispose).not.toHaveBeenCalled()
  })
})
