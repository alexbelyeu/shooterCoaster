import { describe, expect, it } from 'vitest'
import { DESKTOP, NIGHT_LEVELS, PHONE, PHONE_BROWSER, PHONE_BROWSER_SIDE, PHONE_SIDE, REVIEW_DEFAULTS, TABLET, dailyRide, deviceFlag, mouseNote, reviewFolder, reviewHits, reviewSeed, reviewShape, reviewVariant, rideFlags, sameSettings, sheetColumns, tableRuns, tableSeeds, wasStopped, wrapLabel } from './reviewRun.mjs'
import { NIGHT_CHECK, turnedRideName } from '../e2e/shards.mjs'
import { getAllLevels } from '@/levels/LevelRegistry'
import { dailySeed } from '@/levels/daily'
import { turnedRide } from '@/levels/environments/nightPreset'

describe('the ride review size and folder (#2288)', () => {
  it('rides on the desktop unless told, on a touch phone with --phone, on a touch tablet with --tablet', () => {
    expect(reviewShape({})).toEqual({ size: '960x540', touch: false })
    expect(reviewShape({ device: 'phone' })).toEqual({ size: '390x844', touch: true })
    expect(reviewShape({ device: 'tablet' })).toEqual({ size: '820x1180', touch: true })
  })

  it('rides any --size as a mouse player, but the phone\'s', () => {
    expect(reviewShape({ size: '1280x720' })).toEqual({ size: '1280x720', touch: false })
    expect(reviewShape({ size: '820x1180' })).toEqual({ size: '820x1180', touch: false })
    expect(reviewShape({ size: '390x844' })).toEqual(PHONE)
  })

  it('rides the phone held sideways with --phone-side; its bare --size as a mouse player, and says so (#3304)', () => {
    expect(deviceFlag(['--level', 'level8', '--phone-side', '--night'])).toBe('phone-side')
    expect(deviceFlag(['--level', 'level8'])).toBeUndefined()
    expect(reviewShape({ device: 'phone-side' })).toEqual({ size: '844x390', touch: true })
    expect(reviewShape({ size: '844x390' })).toEqual({ size: '844x390', touch: false })
    expect(mouseNote(reviewShape({ size: '844x390' }))).toBe('riding 844x390 as a mouse player; --phone-side rides it as a touch one')
    for (const shape of [DESKTOP, PHONE, PHONE_SIDE, TABLET]) expect(mouseNote(shape)).toBeNull()
    expect(reviewFolder('level8', PHONE_SIDE)).toBe('level8-phone-side')
    expect(reviewFolder('level8', reviewShape({ size: '844x390' }))).toBe('level8-844x390')
    expect(reviewFolder('level8', PHONE_SIDE, 'night', 1, 42)).toBe('level8-night-phone-side-hits1-seed42')
  })

  it('rides the phone in Safari, upright and sideways, into folders of its own (#3326)', () => {
    expect(deviceFlag(['--level', 'level1', '--phone-browser'])).toBe('phone-browser')
    expect(deviceFlag(['--level', 'level1', '--phone-browser-side'])).toBe('phone-browser-side')
    expect(reviewShape({ device: 'phone-browser' })).toEqual({ size: '390x664', touch: true })
    expect(reviewShape({ device: 'phone-browser-side' })).toEqual({ size: '750x342', touch: true })
    expect(mouseNote(reviewShape({ size: '390x664' }))).toBe('riding 390x664 as a mouse player; --phone-browser rides it as a touch one')
    expect(reviewFolder('level1', PHONE_BROWSER)).toBe('level1-phone-browser')
    expect(reviewFolder('level1', PHONE_BROWSER_SIDE)).toBe('level1-phone-browser-side')
    expect(reviewFolder('level1', PHONE_BROWSER, 'night', 1, 42)).toBe('level1-night-phone-browser-hits1-seed42')
    expect(reviewFolder('daily-2027-01-11', PHONE_BROWSER_SIDE)).toBe('daily-2027-01-11-phone-browser-side')
  })

  it('refuses flags that disagree', () => {
    expect(() => reviewShape({ size: '1280x720', device: 'phone' })).toThrow('--phone rides at 390x844')
    expect(() => reviewShape({ size: '1280x720', device: 'tablet' })).toThrow('--tablet rides at 820x1180')
    expect(() => deviceFlag(['--phone', '--tablet'])).toThrow('--phone and --tablet: want one of them')
    expect(() => reviewShape({ size: 'true' })).toThrow('<width>x<height>')
  })

  it('gives every size its own folder, the desktop review keeping the plain level id', () => {
    expect(reviewFolder('level1', DESKTOP)).toBe('level1')
    expect(reviewFolder('level1', PHONE)).toBe('level1-phone')
    expect(reviewFolder('level1', TABLET)).toBe('level1-tablet')
    expect(reviewFolder('level1', reviewShape({ size: TABLET.size }))).toBe('level1-820x1180')
    expect(reviewFolder('level1', reviewShape({ size: '1280x720' }))).toBe('level1-1280x720')
  })

  it('gives the Night Ride folders of its own (#2329)', () => {
    expect(reviewFolder('level4', DESKTOP, 'night')).toBe('level4-night')
    expect(reviewFolder('level4', PHONE, 'night')).toBe('level4-night-phone')
    expect(reviewFolder('level4', TABLET, 'night')).toBe('level4-night-tablet')
    expect(reviewFolder('level4', reviewShape({ size: '1280x720' }), 'night')).toBe('level4-night-1280x720')
    expect(reviewFolder('level4', DESKTOP, 'day')).toBe('level4')
  })

  it('gives a weaker player folders of their own, the default rate keeping the plain ones (#3055)', () => {
    expect(reviewFolder('level5', PHONE, 'day', 1)).toBe('level5-phone-hits1')
    expect(reviewFolder('level5', DESKTOP, 'day', 1.5)).toBe('level5-hits1.5')
    expect(reviewFolder('level5', PHONE, 'night', 1)).toBe('level5-night-phone-hits1')
    expect(reviewFolder('level5', PHONE, 'day', reviewHits(undefined))).toBe('level5-phone')
    expect(reviewFolder('level5', DESKTOP, 'day', reviewHits('3'))).toBe('level5')
  })

  it("gives another seed folders of its own, the default seed keeping the plain ones (#3153)", () => {
    expect(reviewFolder('level3', PHONE, 'day', 3, 42)).toBe('level3-phone-seed42')
    expect(reviewFolder('level3', DESKTOP, 'day', 3, 0)).toBe('level3-seed0')
    expect(reviewFolder('level3', TABLET, 'night', 1, 42)).toBe('level3-night-tablet-hits1-seed42')
    expect(reviewFolder('level3', PHONE, 'day', 3, reviewSeed(undefined))).toBe('level3-phone')
    expect(reviewFolder('level3', PHONE, 'day', 3, reviewSeed('1337'))).toBe('level3-phone')
  })

  it('wants a seed the game takes', () => {
    expect(reviewSeed('42')).toBe(42)
    for (const seed of ['true', '', '-1', '1.5', '4294967296']) expect(() => reviewSeed(seed)).toThrow('--seed')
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
    const settings = { ...REVIEW_DEFAULTS, ...PHONE, variant: 'day', build: { entry: '/assets/a.js', preloads: ['/assets/b.js'] } }
    const report = { ...JSON.parse(JSON.stringify(settings)), level: 'level1' }
    expect(sameSettings(report, settings)).toBe(true)
    expect(sameSettings({ ...report, variant: 'night' }, settings)).toBe(false)
    expect(sameSettings({ ...report, playerHits: 1.5 }, settings)).toBe(false)
    expect(sameSettings({ ...report, seed: 42 }, settings)).toBe(false)
    expect(sameSettings({ ...report, build: { entry: '/assets/c.js', preloads: [] } }, settings)).toBe(false)
    expect(sameSettings({ level: 'level1' }, settings)).toBe(false)
  })
})

describe('the review table (#3100)', () => {
  const folders = (flags: Parameters<typeof tableRuns>[0]) => tableRuns(flags).runs.map((run) => reviewFolder('level1', run, run.variant))

  it('sets desktop against phone, and day against night on the desktop, as it did before', () => {
    expect(folders({})).toEqual(['level1', 'level1-phone'])
    expect(tableRuns({}).heading).toBe('desktop 960x540 / phone 390x844')
    expect(folders({ night: true })).toEqual(['level1', 'level1-night'])
    expect(tableRuns({ night: true }).heading).toBe('day / night, at 960x540')
  })

  it('sets day against night on the phone or the tablet named', () => {
    expect(folders({ night: true, device: 'phone' })).toEqual(['level1-phone', 'level1-night-phone'])
    expect(tableRuns({ night: true, device: 'phone' }).heading).toBe('day / night, at 390x844 (phone)')
    expect(folders({ night: true, device: 'tablet' })).toEqual(['level1-tablet', 'level1-night-tablet'])
  })

  it('sets the tablet against the phone', () => {
    expect(folders({ device: 'tablet' })).toEqual(['level1-phone', 'level1-tablet'])
    expect(tableRuns({ device: 'tablet' }).heading).toBe('phone 390x844 / tablet 820x1180')
  })

  it('sets the phone held sideways against the upright one (#3304)', () => {
    expect(folders({ device: 'phone-side' })).toEqual(['level1-phone', 'level1-phone-side'])
    expect(tableRuns({ device: 'phone-side' }).heading).toBe('phone 390x844 / phone-side 844x390')
    expect(folders({ night: true, device: 'phone-side' })).toEqual(['level1-phone-side', 'level1-night-phone-side'])
  })

  it('sets the phone in Safari against the same phone full screen, held the same way (#3326)', () => {
    expect(folders({ device: 'phone-browser' })).toEqual(['level1-phone', 'level1-phone-browser'])
    expect(tableRuns({ device: 'phone-browser' }).heading).toBe('phone 390x844 / phone-browser 390x664')
    expect(folders({ device: 'phone-browser-side' })).toEqual(['level1-phone-side', 'level1-phone-browser-side'])
    expect(tableRuns({ device: 'phone-browser-side' }).heading).toBe('phone-side 844x390 / phone-browser-side 750x342')
    expect(folders({ night: true, device: 'phone-browser' })).toEqual(['level1-phone-browser', 'level1-night-phone-browser'])
  })

  it('asks the ride review for each run', () => {
    const asked = (flags: Parameters<typeof tableRuns>[0]) => tableRuns(flags).runs.map((run) => rideFlags({ ...run, seed: 42 }).join(' '))
    expect(asked({})).toEqual(['--seed 42 --size 960x540', '--seed 42 --phone'])
    expect(asked({ night: true, device: 'phone' })).toEqual(['--seed 42 --phone', '--seed 42 --phone --night'])
    expect(asked({ device: 'phone-side' })).toEqual(['--seed 42 --phone', '--seed 42 --phone-side'])
    expect(asked({ device: 'phone-browser-side' })).toEqual(['--seed 42 --phone-side', '--seed 42 --phone-browser-side'])
    expect(asked({ device: 'tablet' })).toEqual(['--seed 42 --phone', '--seed 42 --tablet'])
  })

  it('rides the default seed, the one named, or a row for each of several (#3153)', () => {
    expect(tableSeeds({})).toEqual([1337])
    expect(tableSeeds({ seed: '42' })).toEqual([42])
    expect(tableSeeds({ seeds: '1337, 1,7,42,7' })).toEqual([1337, 1, 7, 42])
    expect(() => tableSeeds({ seed: '42', seeds: '1,7' })).toThrow('want one of them')
    for (const seeds of ['true', '1,,7', '1,x']) expect(() => tableSeeds({ seeds })).toThrow('--seeds')
  })

  it('tells a ride the clock stopped from one that failed', () => {
    expect(wasStopped(124, null)).toBe(true)
    expect(wasStopped(143, null)).toBe(true)
    expect(wasStopped(null, 'SIGTERM')).toBe(true)
    expect(wasStopped(1, null)).toBe(false)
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
