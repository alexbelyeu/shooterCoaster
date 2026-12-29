import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { compile } from '../src/audio/scrim/score'
import { NIGHT_RULES, nightScore, nightVoices } from '../src/audio/scores/night'
import { stripScrim } from './scrimStrip.mjs'

const SCORES = path.resolve(__dirname, '../src/audio/scores')
const files = [
  ...fs.readdirSync(SCORES).filter((f) => f.endsWith('.scrim')),
  // themes/ holds only a listening round's options, and git drops it when it is empty
  ...(fs.existsSync(path.join(SCORES, 'themes')) ? fs.readdirSync(path.join(SCORES, 'themes')).map((f) => `themes/${f}`) : []),
]
// Line numbers and voice names only label errors, the title only a render's event
const comparable = (text: string) =>
  JSON.stringify(compile(text), (key, value) => {
    if (key === 'voices') return value.map((voice: object) => ({ ...voice, name: '' }))
    return key === 'ln' || key === 'title' ? undefined : value
  })

/** The melodic bars of `text` with two tokens run together (`D5E5`); a run of rests (`....`) is one token. */
const joinedTokens = (text: string) =>
  text.split('\n').map((raw) => raw.replace(/(^|\s)#.*$/, '')).filter((line) => /^\s*\w+\s*\|/.test(line))
    .flatMap((line) => line.split('|').slice(1))
    .filter((bar) => !/^[xXo. -]*$/.test(bar) && /[-\d](?=[A-G~[.])|\.(?=[A-G~[])/.test(bar))

describe('stripScrim', () => {
  it('drops comments, the title, about and composer lines and empty lines, keeping a sharp note', () => {
    expect(stripScrim('title T\ncomposer Me\nby Me\nabout prose # here\n\n# a note\nlead | C#4 D # trailing\n  bass | C2')).toBe('short\nlead|H4D\nbass|C2')
  })

  it('collapses spacing and keeps a voice named about', () => {
    expect(stripScrim('voice lead   square  vol=0.60 # loud\nabout | C4 |\n')).toBe('voice a square vol=.6\nabout|C4')
  })

  it("joins a voice's bars written over several lines in a row, not across another voice", () => {
    expect(stripScrim('lead | C4 | D4 |\nlead | E4 |\nbass | C2 |\nlead2 | C4 |\nlead | F4 |')).toBe('lead|C4|D4|E4\nbass|C2\nlead2|C4\nlead|F4')
  })

  it('drops the spaces the parser puts back', () => {
    expect(stripScrim("lead | C#4--- . [Am7]' .-- ~D4 E4+G4 |\nhat | x.x. X.o. |")).toBe("short\nlead|H4---.[Am7]'.--~DE+G\nhat|x.x.X.o")
  })

  it('leaves out what a bar ends on, which the parser fills again', () => {
    const text = 'steps 2\nvoice lead saw\nvoice hat hat\npattern A\nlead | C4------- | -------- | E4---.--- | .------- |\nhat | x.x..... | ........ | % | ...x...x |\nloop A'
    const stripped = stripScrim(text)
    expect(stripped).toContain('a|C4|-|E4---.|.\nb|x.x|.|%|...x...x')
    expect(compile(stripped).errors).toEqual([])
    expect(comparable(stripped)).toBe(comparable(text))
  })

  it('spells a black key in one letter, and drops the octave of the note nearest the one before', () => {
    const text = 'steps 4\nvoice lead saw\npattern A\nlead | D5 F5 A5 D6 Bb4 E5 E4 C#5 . F##5 Cb5 C5+Eb5+G5! F#3? ~Gb4 [C#m/E] C4 |\nloop A'
    const stripped = stripScrim(text)
    expect(stripped).toContain('a|D5FADL4EE4H5.F##Cb5C+I+G!J3?~J4[C#m/E]C4')
    expect(compile(stripped).errors).toEqual([])
    expect(comparable(stripped)).toBe(comparable(text))
  })

  it("names a voice in one letter, but for a night rule's", () => {
    expect(stripScrim('voice b saw\nvoice bass sub\nvoice hat hat\npattern bass\nbass | C2 |\nhat | x |\nloop bass', ['hat'])).toBe(
      'voice b saw\nvoice a sub\nvoice hat hat\npattern bass\na|C2\nhat|x\nloop bass',
    )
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
    expect(comparable(nightScore(stripScrim(text, nightVoices(level)), rule))).toBe(comparable(nightScore(text, rule)))
  })
})
