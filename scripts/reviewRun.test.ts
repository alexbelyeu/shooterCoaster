import { describe, expect, it } from 'vitest'
import { DESKTOP_SIZE, NIGHT_LEVELS, REVIEW_DEFAULTS, dailyRide, reviewFolder, reviewHits, reviewSize, reviewVariant, sameSettings, sheetColumns, wrapLabel } from './reviewRun.mjs'
import { PHONE_SIZE } from '../e2e/rideFigures.mjs'
import { NIGHT_CHECK, turnedRideName } from '../e2e/shards.mjs'
import { getAllLevels } from '@/levels/LevelRegistry'
import { dailySeed } from '@/levels/daily'
import { turnedRide } from '@/levels/environments/nightPreset'

describe('the ride review size and folder (#2288)', () => {
  it('rides at the desktop size unless told, at the phone size with --phone', () => {
    expect(reviewSize(undefined, false)).toBe(DESKTOP_SIZE)
    expect(reviewSize(undefined, true)).toBe('390x844')
    expect(reviewSize('1280x720', false)).toBe('1280x720')
    expect(() => reviewSize('1280x720', true)).toThrow('--phone')
    expect(() => reviewSize('true', false)).toThrow('<width>x<height>')
  })

  it('gives every size its own folder, the desktop review keeping the plain level id', () => {
    expect(reviewFolder('level1', DESKTOP_SIZE)).toBe('level1')
    expect(reviewFolder('level1', PHONE_SIZE)).toBe('level1-phone')
    expect(reviewFolder('level1', '1280x720')).toBe('level1-1280x720')
  })

  it('gives the Night Ride folders of its own (#2329)', () => {
    expect(reviewFolder('level4', DESKTOP_SIZE, 'night')).toBe('level4-night')
    expect(reviewFolder('level4', PHONE_SIZE, 'night')).toBe('level4-night-phone')
    expect(reviewFolder('level4', '1280x720', 'night')).toBe('level4-night-1280x720')
    expect(reviewFolder('level4', DESKTOP_SIZE, 'day')).toBe('level4')
  })

  it('gives a weaker player folders of their own, the default rate keeping the plain ones (#3055)', () => {
    expect(reviewFolder('level5', PHONE_SIZE, 'day', 1)).toBe('level5-phone-hits1')
    expect(reviewFolder('level5', DESKTOP_SIZE, 'day', 1.5)).toBe('level5-hits1.5')
    expect(reviewFolder('level5', PHONE_SIZE, 'night', 1)).toBe('level5-night-phone-hits1')
    expect(reviewFolder('level5', PHONE_SIZE, 'day', reviewHits(undefined))).toBe('level5-phone')
    expect(reviewFolder('level5', DESKTOP_SIZE, 'day', reviewHits('3'))).toBe('level5')
  })

  it('wants a rate of hits', () => {
    expect(reviewHits('1')).toBe(1)
    for (const hits of ['true', '0', '-1', '']) expect(() => reviewHits(hits)).toThrow('--hits')
  })

  it('rides the turned-over ride only where the game has one (#2329, #2769)', () => {
    expect(reviewVariant('level4', true)).toBe('night')
    expect(reviewVariant('level7', false)).toBe('day')
    expect(reviewVariant('level7', true)).toBe('night')
    expect(() => reviewVariant('level99', true)).toThrow('level99 has no turned-over ride')
    expect(NIGHT_LEVELS).toEqual(getAllLevels().filter((l) => turnedRide(l.biome)).map((l) => l.id))
  })

  it("calls it what the game does, and checks for a bright sky at level 7's sunrise alone (#2769)", () => {
    const rides = getAllLevels().map((l) => ({ id: l.id, ride: turnedRide(l.biome)! }))
    expect(rides.map((r) => turnedRideName(r.id))).toEqual(rides.map((r) => r.ride.name))
    expect(rides.filter((r) => r.ride.atmosphere.sunlit).map((r) => r.id)).toEqual([NIGHT_CHECK.sunrise])
  })

  it('reuses only a review of the same build at the same settings', () => {
    const settings = { ...REVIEW_DEFAULTS, size: PHONE_SIZE, variant: 'day', build: { entry: '/assets/a.js', preloads: ['/assets/b.js'] } }
    const report = { ...JSON.parse(JSON.stringify(settings)), level: 'level1' }
    expect(sameSettings(report, settings)).toBe(true)
    expect(sameSettings({ ...report, variant: 'night' }, settings)).toBe(false)
    expect(sameSettings({ ...report, playerHits: 1.5 }, settings)).toBe(false)
    expect(sameSettings({ ...report, build: { entry: '/assets/c.js', preloads: [] } }, settings)).toBe(false)
    expect(sameSettings({ level: 'level1' }, settings)).toBe(false)
  })
})

describe('the ride of a day (#2618)', () => {
  it("is the day's world, seed and house rule, from the game's own modules", async () => {
    const rides = await Promise.all(['2027-01-01', '2027-01-04', '2027-01-10'].map(dailyRide))
    expect(rides.map((r) => [r.level, r.rule?.id])).toEqual([['level1', 'night'], ['level4', 'rapid'], ['level10', 'spread']])
    for (const r of rides) expect(r.seed).toBe(dailySeed(r.dateKey))
  })

  it('has no rule before the rules start', async () => {
    expect(await dailyRide('2026-12-31')).toMatchObject({ dateKey: '2026-12-31', rule: null })
  })

  it('wants a real UTC day', async () => {
    for (const day of ['true', '2027-1-4', '2027-02-30', '']) await expect(dailyRide(day)).rejects.toThrow('YYYY-MM-DD')
  })
})

describe('the ride review labels (#2288)', () => {
  const fits = (max: number) => (line: string) => line.length <= max
  const parts = ['12.0 s', 'track 0.214', 'shootable 3 (hidden 2, specks 1, live 14)', 'boss OUT OF SIGHT, CUT OFF at the top']

  it('stay on one line where they fit', () => {
    expect(wrapLabel(parts, fits(200))).toEqual([parts.join(' · ')])
  })

  it('break between parts, every line fitting and nothing lost', () => {
    const lines = wrapLabel(parts, fits(45))
    expect(lines).toEqual(['12.0 s · track 0.214', parts[2], parts[3]])
  })

  it('break a part too wide for a line of its own between words', () => {
    const lines = wrapLabel(parts, fits(24))
    expect(lines.every(fits(24))).toBe(true)
    expect(lines.join(' ').replaceAll(' · ', ' ')).toBe(parts.join(' '))
  })

  it('run in the page from their source alone', () => {
    const fromSource = new Function(`return ${wrapLabel}`)() as typeof wrapLabel
    expect(fromSource(parts, fits(45))).toEqual(wrapLabel(parts, fits(45)))
  })
})

describe('the contact sheet (#2288)', () => {
  it('has five columns of landscape frames, and more of upright ones', () => {
    expect(sheetColumns(30, 960, 540)).toBe(5)
    expect(sheetColumns(30, 390, 844)).toBe(9)
  })
})
