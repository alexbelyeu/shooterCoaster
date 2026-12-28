const DRUM_BAR = /^[xXo. -]+$/
const packBar = (bar) => (DRUM_BAR.test(bar) ? bar.replace(/ /g, '') : bar.replace(/ (?=[A-G~[.])/g, ''))

const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const ACCIDENTAL = { '#': 1, '##': 2, b: -1, bb: -2 }
/** The black keys in one letter each, sharp or flat. */
const BLACK = { 1: 'H', 3: 'I', 6: 'J', 8: 'K', 10: 'L' }

/**
 * A bar's notes in the parser's short spelling: a black key is one letter (`C#5` → `H5`), and a note loses its octave where it is the
 * one nearest the note before it, up to a tritone above (`D5F5A5D6` → `D5FAD`). Chords (`[Dm]`) and white keys
 * written with an accidental stay.
 */
function shortNotes(bar) {
  let near = NaN
  return bar.replace(/\[[^\]]*\]|([A-G])(##|bb|#|b)?([0-8])/g, (note, letter, accidental = '', octave) => {
    if (!letter) return note
    const pc = SEMITONE[letter] + (ACCIDENTAL[accidental] ?? 0)
    const midi = pc + 12 * octave
    const above = midi - near
    near = midi
    return (BLACK[pc] ?? letter + accidental) + (above > -6 && above <= 6 ? '' : octave)
  })
}

/**
 * A bar without what it ends on: the last note's hold (`E5-------` → `E5`), all but the first step of a last rest (`E2---.---` →
 * `E2---.`), a drum bar's steps after its last hit. A bar is never left empty.
 */
const shortBar = (bar) =>
  /^[xXo.-]+$/.test(bar) ? bar.replace(/(?<=.)[-.]+$/, '') : bar.replace(/\.[-.]*$/, '.').replace(/(?<=[^-.])-+$/, '')

/** The voices named `a`, `b`, … in the order they are declared, but for those in `kept`. */
function shortVoices(lines, kept) {
  const names = lines.flatMap((line) => /^voice (\w+) /.exec(line)?.[1] ?? [])
  const free = [...'abcdefghijklmnopqrstuvwxyz'].filter((letter) => !names.includes(letter))
  const short = new Map(names.filter((name) => !kept.includes(name) && name.length > 1).map((name, i) => [name, free[i] ?? name]))
  return lines.map((line) =>
    /^mute /.test(line) ? line.replace(/(?<= )\w+/g, (name) => short.get(name) ?? name) : line.replace(/(?<=^voice )\w+|^\w+(?=\|)/, (name) => short.get(name) ?? name),
  )
}

/**
 * Build-time strip of a `.scrim` score's notes (`vite.config.ts`, `?raw` imports): the `#` comments and the `title`, `about`
 * and `composer` (or `by`) lines, prose the game never reads (`src/audio/scrim/score.ts` parses them but nothing shows them).
 * Comments follow the parser's own rule: a `#` at the start of a line or after whitespace runs to its end.
 * Indentation and runs of spaces collapse, the spaces beside a bar line `|` go (the parser trims each cell), `=0.50` is `=.5`, and lines left
 * empty go too; the parser skips them. A voice's bars written over several lines in a row become one line. The `about` line goes, a voice
 * named `about` (`about | C4 |`) stays, and the same for the others. In a bar, the spaces between drum hits go, and so does one the
 * parser puts back: after a digit, rest or hold, before the next note, chord or rest. Bars lose their ends (`shortBar`), under
 * a first line `short` that has the parser fill them again (#2943). Only error messages' line numbers
 * and voice names change, and the shipped scores have none. `kept` lists the voices that keep their names: a night rule's.
 */
export function stripScrim(text, kept = []) {
  const lines = text
    .split('\n')
    .map((raw) => raw.replace(/(^|\s)#.*$/, '').trim().replace(/[ \t]+/g, ' ').replace(/ ?\| ?/g, '|').replace(/(=-?)0?(\.\d*[1-9])0*(?=\s|$)/g, '$1$2'))
    .filter((line) => line !== '' && !/^(title|about|composer|by)\b(?!\s*\|)/i.test(line))
    .reduce((lines, line) => {
      const voice = /^[^|]+\|/.exec(line)?.[0]
      const last = lines.length - 1
      if (voice && lines[last]?.startsWith(voice) && lines[last].endsWith('|')) lines[last] += line.slice(voice.length)
      else lines.push(line)
      return lines
    }, [])
    .map((line) => {
      const [voice, ...bars] = line.replace(/\|$/, '').split('|')
      return [voice, ...bars.map(packBar)].join('|')
    })
  const short = lines.map((line) => line.split('|').map((part, i) => (i ? shortNotes(shortBar(part)) : part)).join('|'))
  return shortVoices(short.some((line, i) => line !== lines[i]) ? ['short', ...short] : lines, kept).join('\n')
}
