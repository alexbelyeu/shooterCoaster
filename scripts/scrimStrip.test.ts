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
    expect(stripScrim("lead | C#4--- . [Am7]' .-- ~D4 E4+G4 |\nhat | x.x. X.o. |")).toBe("short\nlead|C#4---.[Am7]' .--~D4E4+G4\nhat|x.x.X.o")
  })

  it('leaves out what a bar ends on, which the parser fills again', () => {
    const text = 'steps 2\nvoice lead saw\nvoice hat hat\npattern A\nlead | C4------- | -------- | E4---.--- | .------- |\nhat | x.x..... | ........ | % | ...x...x |\nloop A'
    const stripped = stripScrim(text)
    expect(stripped).toContain('lead|C4|-|E4---.|.\nhat|x.x|.|%|...x...x')
    expect(compile(stripped).errors).toEqual([])
    expect(comparable(stripped)).toBe(comparable(text))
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
