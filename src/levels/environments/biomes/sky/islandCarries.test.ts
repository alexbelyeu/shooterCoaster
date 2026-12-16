import { describe, expect, it } from 'vitest'
import { carriedIsland, carriesVersion, islandTaken, putIslandsBack, setCarriedIslands, takeIsland } from './islandCarries'

const isle = (x: number) => ({ x, z: 0, top: 50, radius: 100, yaw: 0 })

describe("the islands the Kite Fortress carries off (#1531)", () => {
  it('takes each carry its own island once, keeps it gone, and puts them all back for a new run', () => {
    setCarriedIslands([isle(1), isle(2)])
    expect([carriedIsland(0)?.x, carriedIsland(1)?.x, carriedIsland(2)]).toEqual([1, 2, undefined])
    const v = carriesVersion()
    takeIsland(0)
    takeIsland(0)
    takeIsland(5)
    expect([islandTaken(0), islandTaken(1), carriesVersion()]).toEqual([true, false, v + 1])
    putIslandsBack()
    expect([islandTaken(0), islandTaken(1)]).toEqual([false, false])
    setCarriedIslands([])
    expect(carriedIsland(0)).toBeUndefined()
  })
})
