import { describe, expect, it } from 'vitest'
import { ENTRY_SECONDS, ENTRY_STAGGER } from './spawnPlacement'
import { releasedEntry } from './waveRelease'

describe('releasedEntry', () => {
  const entry = { from: { x: 1, y: 2, z: 3 }, spin: 0.5, seconds: ENTRY_SECONDS + ENTRY_STAGGER }
  const at = { x: 10, y: 20, z: 30 }

  it('flies in from the release over the formation entry when the release names no time', () => {
    expect(releasedEntry(entry, { at })).toEqual({ from: at, spin: 0.5, seconds: ENTRY_SECONDS + ENTRY_STAGGER })
  })

  it("flies out over the release's seconds, the member's stagger kept on top", () => {
    expect(releasedEntry(entry, { at, seconds: 3 }).seconds).toBeCloseTo(3 + ENTRY_STAGGER)
  })
})
