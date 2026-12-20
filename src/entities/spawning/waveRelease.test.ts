import { describe, expect, it } from 'vitest'
import { ENTRY_SECONDS, ENTRY_STAGGER } from './spawnPlacement'
import { releasedEntry } from './waveRelease'

describe('releasedEntry', () => {
  const entry = { from: { x: 1, y: 2, z: 3 }, spin: 0.5, seconds: ENTRY_SECONDS + ENTRY_STAGGER }
  const at = { x: 10, y: 20, z: 30 }

  it('flies in from the release over the formation entry when the release names no time', () => {
    expect(releasedEntry(entry, { at })).toEqual({ from: at, spin: 0.5, seconds: ENTRY_SECONDS + ENTRY_STAGGER })
  })

  it("flies out the release's extra seconds longer, the member's stagger kept", () => {
    expect(releasedEntry(entry, { at, extra: 0.6 }).seconds).toBeCloseTo(ENTRY_SECONDS + 0.6 + ENTRY_STAGGER)
  })
})
