const packBar = (bar) => (/^[xXo. -]+$/.test(bar) ? bar.replace(/ /g, '') : bar.replace(/([-.\d]) (?=[A-G~[.])/g, '$1'))

/**
 * Build-time strip of a `.scrim` score's notes (`vite.config.ts`, `?raw` imports): the `#` comments and the `title`, `about`
 * and `composer` (or `by`) lines, prose the game never reads (`src/audio/scrim/score.ts` parses them but nothing shows them).
 * Comments follow the parser's own rule: a `#` at the start of a line or after whitespace runs to its end.
 * Indentation and runs of spaces collapse, the spaces beside a bar line `|` go (the parser trims each cell), `=0.5` is `=.5`, and lines left
 * empty go too; the parser skips them. A voice's bars written over several lines in a row become one line. The `about` line goes, a voice
 * named `about` (`about | C4 |`) stays, and the same for the others. In a bar, the spaces between drum hits go, and so does one the
 * parser puts back: after a digit, rest or hold, before the next note, chord or rest. Only error messages' line numbers change, and the shipped scores have none.
 */
export function stripScrim(text) {
  return text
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
    .join('\n')
}
