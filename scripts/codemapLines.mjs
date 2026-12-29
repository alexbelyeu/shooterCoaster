// The code map's shape (#3022), pure: one fact a line under its area's heading, each opening with the file it is
// about, none longer than MAX_LINE. `scripts/codemap.mjs` reads and folds the map with these.

export const MAX_LINE = 600
/** What one lookup may print, in bytes: every byte is paid for again on each later turn. */
export const MAX_ANSWER = 14_000

const FACT = /^- ((?:`[^`]+`(?:, )?)+): (.+)$/
const LAST_RESORT = 5
const FILE = /\/[^/]+\.\w+$/

/** `- \`src/a.ts\`, \`src/b.ts\`: text` → its paths and text, or null when the line isn't a fact. */
export function parseFact(line) {
  const m = FACT.exec(line)
  return m && { label: m[1], paths: [...m[1].matchAll(/`([^`]+)`/g)].map((p) => p[1]), text: m[2] }
}

/** Where `text` may be cut, by rank: 0 a sentence's end, 1 a `;`, 2 a `,`, 3 to 4 a `;` or `,` in brackets, 5 any space. Never inside backticks. */
function cuts(text) {
  const out = []
  let code = false
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '`') code = !code
    if (code) continue
    if (c === '(') depth++
    else if (c === ')') depth = Math.max(0, depth - 1)
    if (text[i + 1] !== ' ') continue
    const sentence = c === '.' && !/(?:\be\.g|\bi\.e|\bvs|\betc|\bca)\.$/.test(text.slice(0, i + 1))
    const rank = sentence && !depth ? 0 : c === ';' ? (depth ? 3 : 1) : c === ',' ? (depth ? 4 : 2) : LAST_RESORT
    out.push({ at: i + 1, rank })
  }
  return out
}

/** `text`'s sentences; a full stop inside brackets or backticks ends none. */
export function sentences(text) {
  const out = []
  let from = 0
  for (const { at, rank } of cuts(text)) {
    if (rank !== 0) continue
    out.push(text.slice(from, at).trim())
    from = at
  }
  return [...out, text.slice(from).trim()].filter(Boolean)
}

/** `text` in pieces of at most `room` characters, each cut at the best place in its second half (else anywhere before the limit). */
export function pieces(text, room) {
  if (text.length <= room) return [text]
  const fits = cuts(text).filter((c) => c.at <= room)
  const late = fits.filter((c) => c.at > room / 2)
  const from = late.length ? late : fits
  if (!from.length) return [text]
  const rank = Math.min(...from.map((c) => c.rank))
  const { at } = from.filter((c) => c.rank === rank).at(-1)
  return [text.slice(0, at), ...pieces(text.slice(at).trim(), room)]
}

/** One fact as lines within MAX_LINE: whole when it fits, else cut, each later piece opening with `…`. */
export function factLines(label, text) {
  const room = MAX_LINE - `- ${label}: … `.length
  return pieces(text, room).map((p, i) => `- ${label}: ${i ? '… ' : ''}${p}`)
}

/** The map as its preamble and its areas, in order. */
export function parseMap(md) {
  const [preamble, ...rest] = md.split(/^## /m)
  return {
    preamble: preamble.trim(),
    areas: rest.map((part) => {
      const [heading, ...lines] = part.trim().split('\n')
      return { heading, paths: [...heading.matchAll(/`([^`]+)`/g)].map((p) => p[1]), lines: lines.filter(Boolean) }
    }),
  }
}

export const formatMap = ({ preamble, areas }) =>
  `${[preamble, ...areas.map((a) => `## ${a.heading}\n\n${a.lines.join('\n')}`)].join('\n\n')}\n`

/** How much of `area`'s path a fact's path shares: the area's length when it holds the path, else 0. */
const holds = (area, path) => {
  const stem = area.replace(/\*.*$/, '')
  return path === area || ((stem.endsWith('/') || stem !== area) && path.startsWith(stem)) ? stem.length : 0
}

/** The area a path belongs to: the longest one that holds it, else the one sharing most of its folders. */
export function areaFor(areas, path) {
  const score = (area) => Math.max(...area.paths.map((p) => holds(p, path)))
  const best = areas.reduce((a, b) => (score(b) > score(a) ? b : a))
  if (score(best) > 0) return best
  const shared = (a) => {
    const parts = path.split('/')
    return Math.max(...a.paths.map((p) => { const q = p.split('/'); let n = 0; while (n < q.length - 1 && q[n] === parts[n]) n++; return n }))
  }
  const near = areas.reduce((a, b) => (shared(b) > shared(a) ? b : a))
  return shared(near) > 0 ? near : null
}

/** The map with an inbox file's facts in it, each after the last line about the same path, else at its area's end. Throws on a line that isn't a fact. */
export function foldFacts(map, inboxText) {
  const areas = map.areas.map((a) => ({ ...a, lines: [...a.lines] }))
  for (const raw of inboxText.split('\n').filter((l) => l.trim())) {
    const fact = parseFact(raw.trim().replace(/^(?!- )/, '- '))
    if (!fact) throw new Error(`not a fact (\`- \`path\`: text\`): ${raw.slice(0, 100)}`)
    const area = areaFor(areas, fact.paths[0])
    if (!area) throw new Error(`no area holds ${fact.paths[0]}`)
    const last = area.lines.findLastIndex((l) => parseFact(l)?.paths[0] === fact.paths[0])
    area.lines.splice(last < 0 ? area.lines.length : last + 1, 0, ...factLines(fact.label, fact.text))
  }
  return { ...map, areas }
}

const bytes = (lines) => Buffer.byteLength(lines.join('\n'))

/** `path`'s first `depth` segments, a folder ending in `/`. */
const group = (path, depth) => {
  const parts = path.split('/')
  return parts.length > depth ? `${parts.slice(0, depth).join('/')}/` : path
}

/** Whether a fact names `word`: the text itself or, for a file's path, its bare name in backticks (facts often say `echo.ts`). */
function names(line, word) {
  const w = word.replace(/^\.\//, '').toLowerCase()
  const low = line.toLowerCase()
  return low.includes(w) || (FILE.test(w) && low.includes(`\`${w.slice(w.lastIndexOf('/') + 1)}\``))
}

/** What a lookup prints: every fact that names all `words`, or, past `limit` bytes, how many facts each file (else folder) has. */
export function answer(facts, words, limit = MAX_ANSWER) {
  const asked = words.join(' ')
  const hits = facts.filter((l) => words.every((w) => names(l, w)))
  if (!hits.length) return [`no fact names ${asked}`]
  if (bytes(hits) <= limit) return hits
  // A file's facts can't be narrowed by path: its own first, as many as fit.
  if (FILE.test(words[0])) {
    const own = (l) => (parseFact(l)?.paths.some((p) => p.endsWith(words[0].replace(/^\.\//, ''))) ? 0 : 1)
    const ranked = [...hits].sort((a, b) => own(a) - own(b))
    while (bytes(ranked) > limit - 200) ranked.pop()
    return [...ranked, `${hits.length - ranked.length} more facts name ${asked}: add a word to see them (\`${asked} medusa\`)`]
  }
  const head = `${hits.length} facts name ${asked} (${Math.round(bytes(hits) / 1024)} KB), too many to print. How many each path has; ask for one of them, or add a word (\`${asked} medusa\`):`
  const count = (depth) => {
    const n = new Map()
    for (const h of hits) {
      const k = group(parseFact(h)?.paths[0] ?? '?', depth)
      n.set(k, (n.get(k) ?? 0) + 1)
    }
    return [head, ...[...n].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, c]) => `${c}\t${k}`)]
  }
  for (let depth = 9; depth > 1; depth--) {
    const lines = count(depth)
    if (bytes(lines) <= limit / 2) return lines
  }
  return count(1)
}
