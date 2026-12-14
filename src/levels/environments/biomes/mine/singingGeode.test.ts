import { describe, expect, it } from 'vitest'
import { ECHO } from '@/combat/echo'
import { GEODE_SINGS } from '@/levels/scoring'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { CAVERN, SPIRE } from './config'
import { mineLayout } from './mineLayout'
import { STORYBOARD } from './mineTrack'
import { GEODE_ECHO, GEODE_SONG, geodeHitPoint, geodeHum, geodeSong, geodeWindow, type GeodeSong } from './singingGeode'

const ride = shippedLevel('level10')
const track = createTrackCurve(ride.track)
const table = buildArcTable(track)
const layout = mineLayout(table)
const crystal = layout.crystals[layout.singing]

describe('the Singing Geode (#1413)', () => {
  it("is level 10's, a target on the geode straight: from the storyboard's geode beat to its helix", () => {
    expect(ride.singingGeode).toBe(true)
    expect(GEODE_SONG.fromSecond).toBe(STORYBOARD.geode)
    expect(GEODE_SONG.toSecond).toBe(STORYBOARD.helix)
    const { from, to } = geodeWindow(ride.track.rideV2!.beats ?? [])
    expect(to).toBeGreaterThan(from)
    expect(() => geodeWindow([])).toThrow()
    expect(GEODE_SINGS.label).toBe('The Geode Sings!')
  })

  it('stands ahead of the car down the straight, the shot point on the crystal near the spire', () => {
    const p = geodeHitPoint(crystal)
    expect(Math.hypot(p.x - SPIRE.x, p.z - SPIRE.z)).toBeLessThan(150)
    const { from, to } = geodeWindow(ride.track.rideV2!.beats ?? [])
    for (const t of [from, (from + to) / 2]) {
      const at = track.getPointAt(t)
      const ahead = track.getTangentAt(t)
      const dx = p.x - at.x
      const dz = p.z - at.z
      // In front of the car, within ~25° of its heading.
      expect((dx * ahead.x + dz * ahead.z) / Math.hypot(dx, dz) / Math.hypot(ahead.x, ahead.z), `t ${t}`).toBeGreaterThan(Math.cos((25 * Math.PI) / 180))
    }
  })

  it("echoes across the whole cavern, wider, longer and with a longer stall than a shot's", () => {
    const p = geodeHitPoint(crystal)
    const far = Math.max(...[CAVERN.minX, CAVERN.maxX].flatMap((x) => [CAVERN.minZ, CAVERN.maxZ].map((z) => Math.hypot(x - p.x, z - p.z))))
    expect(GEODE_ECHO.maxRadius).toBeGreaterThan(far)
    expect(GEODE_ECHO.wide).toBe(true)
    expect(GEODE_ECHO.revealSeconds).toBeGreaterThanOrEqual(2 * ECHO.revealSeconds)
    expect(GEODE_ECHO.flinchSeconds).toBeGreaterThan(ECHO.flinchSeconds)
  })

  it('sings a wave outward with the ring, its glow fading to nothing; unsung there is none', () => {
    const s: GeodeSong = { front: 0, glow: 0 }
    expect(geodeSong(-1, s)).toEqual({ front: -1, glow: 0 })
    const fronts = [0.2, 0.6, 1.2, GEODE_ECHO.ringSeconds].map((a) => geodeSong(a, s).front)
    expect(fronts.every((f, i) => f > (i ? fronts[i - 1] : 0))).toBe(true)
    expect(geodeSong(0, s).glow).toBe(1)
    expect(geodeSong(GEODE_SONG.glowSeconds + 0.1, s).glow).toBe(0)
  })

  it('hums louder as the car nears it, and not at all out of reach', () => {
    expect(geodeHum(GEODE_SONG.humReach + 1, 0.2)).toBe(0)
    let quiet = 0
    let near = 0
    for (let t = 0; t < 2; t += 0.05) {
      quiet = Math.max(quiet, geodeHum(GEODE_SONG.humReach * 0.8, t))
      near = Math.max(near, geodeHum(100, t))
    }
    expect(near).toBeGreaterThan(quiet * 2)
    expect(near).toBeLessThanOrEqual(1)
  })
})
