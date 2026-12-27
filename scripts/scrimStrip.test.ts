import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { compile } from '../src/audio/scrim/score'
import { NIGHT_RULES, nightScore } from '../src/audio/scores/night'
import { stripScrim } from './scrimStrip.mjs'

const SCORES = path.resolve(__dirname, '../src/audio/scores')
const files = [
  ...fs.readdirSync(SCORES).filter((f) => f.endsWith('.scrim')),
  // themes/ holds only a listening round's options, and git drops it when it is empty
  ...(fs.existsSync(path.join(SCORES, 'themes')) ? fs.readdirSync(path.join(SCORES, 'themes')).map((f) => `themes/${f}`) : []),
]
// Line numbers only label errors, the title only a render's event
const comparable = (text: string) => JSON.stringify(compile(text), (key, value) => (key === 'ln' || key === 'title' ? undefined : value))

/** The melodic bars of `text` with two tokens run together (`D5E5`); a run of rests (`....`) is one token. */
const joinedTokens = (text: string) =>
  text.split('\n').map((raw) => raw.replace(/(^|\s)#.*$/, '')).filter((line) => /^\s*\w+\s*\|/.test(line))
    .flatMap((line) => line.split('|').slice(1))
    .filter((bar) => !/^[xXo. -]*$/.test(bar) && /[-\d](?=[A-G~[.])|\.(?=[A-G~[])/.test(bar))

describe('stripScrim', () => {
  it('drops comments, the title, about and composer lines and empty lines, keeping a sharp note', () => {
    expect(stripScrim('title T\ncomposer Me\nby Me\nabout prose # here\n\n# a note\nlead | C#4 D # trailing\n  bass | C2')).toBe('lead|C#4D\nbass|C2')
  })

  it('collapses spacing and keeps a voice named about', () => {
    expect(stripScrim('voice lead   square  vol=0.6 # loud\nabout | C4 |\n')).toBe('voice lead square vol=.6\nabout|C4')
  })

  it("joins a voice's bars written over several lines in a row, not across another voice", () => {
    expect(stripScrim('lead | C4 | D4 |\nlead | E4 |\nbass | C2 |\nlead2 | C4 |\nlead | F4 |')).toBe('lead|C4|D4|E4\nbass|C2\nlead2|C4\nlead|F4')
  })

  it('drops the spaces the parser puts back, keeping one after a mark', () => {
    expect(stripScrim("lead | C#4--- . [Am7]' .-- ~D4 E4+G4 |\nhat | x.x. X.o. |")).toBe("lead|C#4---.[Am7]' .--~D4E4+G4\nhat|x.x.X.o.")
  })

  it('finds tokens run together', () => {
    const text = 'lead | D5E5 F5 | C4--.. D4 | ...~D4 | C4+E4 [Am7]--- .... |\nhat | x.x.X.o. | # D5E5'
    expect(joinedTokens(text)).toEqual([' D5E5 F5 ', ' C4--.. D4 ', ' ...~D4 '])
  })

  // The parser also reads `D5E5` as two notes, so that a stripped bar works: only this catches a missing space in a source
  it.each(files)('%s spaces every token of its melodic bars', (file) => {
    expect(joinedTokens(fs.readFileSync(path.join(SCORES, file), 'utf8'))).toEqual([])
  })

  it.each(files)('%s compiles to the same song stripped', (file) => {
    const text = fs.readFileSync(path.join(SCORES, file), 'utf8')
    const stripped = stripScrim(text)
    expect(stripped.length).toBeLessThan(text.length)
    expect(comparable(stripped)).toBe(comparable(text))
  })

  it.each(Object.entries(NIGHT_RULES))('%s makes the same night take stripped (#2471)', (level, rule) => {
    const text = fs.readFileSync(path.join(SCORES, `${level}.scrim`), 'utf8')
    expect(comparable(nightScore(stripScrim(text), rule))).toBe(comparable(nightScore(text, rule)))
  })
})
