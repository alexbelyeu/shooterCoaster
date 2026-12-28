const packBar = (bar) => (/^[xXo. -]+$/.test(bar) ? bar.replace(/ /g, '') : bar.replace(/([-.\d]) (?=[A-G~[.])/g, '$1'))

/**
 * A bar without what it ends on: the last note's hold (`E5-------` → `E5`), all but the first step of a last rest (`E2---.---` →
 * `E2---.`), a drum bar's steps after its last hit. A bar is never left empty.
 */
const shortBar = (bar) =>
  /^[xXo.-]+$/.test(bar) ? bar.replace(/(?<=.)[-.]+$/, '') : bar.replace(/\.[-.]*$/, '.').replace(/(?<=[^-.])-+$/, '')

/**
 * Build-time strip of a `.scrim` score's notes (`vite.config.ts`, `?raw` imports): the `#` comments and the `title`, `about`
 * and `composer` (or `by`) lines, prose the game never reads (`src/audio/scrim/score.ts` parses them but nothing shows them).
 * Comments follow the parser's own rule: a `#` at the start of a line or after whitespace runs to its end.
 * Indentation and runs of spaces collapse, the spaces beside a bar line `|` go (the parser trims each cell), `=0.5` is `=.5`, and lines left
 * empty go too; the parser skips them. A voice's bars written over several lines in a row become one line. The `about` line goes, a voice
 * named `about` (`about | C4 |`) stays, and the same for the others. In a bar, the spaces between drum hits go, and so does one the
 * parser puts back: after a digit, rest or hold, before the next note, chord or rest. Bars lose their ends (`shortBar`), under
 * a first line `short` that has the parser fill them again (#2943). Only error messages' line numbers change, and the shipped scores have none.
 */
export function stripScrim(text) {
  const lines = text
    .split('\n')
    .map((raw) => raw.replace(/(^|\s)#.*$/, '').trim().replace(/[ \t]+/g, ' ').replace(/ ?\| ?/g, '|').replace(/=0\./g, '=.'))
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
  const short = lines.map((line) => line.split('|').map((part, i) => (i ? shortBar(part) : part)).join('|'))
  return (short.some((line, i) => line !== lines[i]) ? ['short', ...short] : lines).join('\n')
}
