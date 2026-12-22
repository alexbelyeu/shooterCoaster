import { describe, expect, it } from 'vitest'
import { DESKTOP_SIZE, REVIEW_DEFAULTS, reviewFolder, reviewSize, sameSettings, sheetColumns, wrapLabel } from './reviewRun.mjs'
import { PHONE_SIZE } from '../e2e/rideFigures.mjs'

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

  it('reuses only a review of the same build at the same settings', () => {
    const settings = { ...REVIEW_DEFAULTS, size: PHONE_SIZE, build: { entry: '/assets/a.js', preloads: ['/assets/b.js'] } }
    const report = { ...JSON.parse(JSON.stringify(settings)), level: 'level1' }
    expect(sameSettings(report, settings)).toBe(true)
    expect(sameSettings({ ...report, playerHits: 1.5 }, settings)).toBe(false)
    expect(sameSettings({ ...report, build: { entry: '/assets/c.js', preloads: [] } }, settings)).toBe(false)
    expect(sameSettings({ level: 'level1' }, settings)).toBe(false)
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
