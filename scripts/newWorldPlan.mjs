/** `npm run new-world` (#460), pure: from the repo's file texts, the files a new world creates and the edits that register it; `new-world.mjs` does the I/O. */

export const USAGE =
  'npm run new-world -- <levelId> --name "<Name>" --biome <biome> [--interior] [--score-from <levelId>] [--dry-run]'

export const TEMPLATE_FILES = ['config.ts', 'Decorations.tsx', 'Features.tsx', 'index.ts', 'world.ts', 'ambience.ts', 'cues.ts']

/** Every file the scaffold edits (`scoring.ts` is only read). */
export const EDITED_FILES = {
  registry: 'src/levels/LevelRegistry.ts',
  registryTest: 'src/levels/LevelRegistry.test.ts',
  lapsTest: 'src/track/ridePhysics.test.ts',
  scoring: 'src/levels/scoring.ts',
  biomeType: 'src/types/level.ts',
  biomeRegistry: 'src/levels/environments/biomeRegistry.ts',
  worlds: 'src/levels/environments/worlds.ts',
  atmosphere: 'src/levels/environments/atmosphere.ts',
  terrain: 'src/utils/terrainNoise.ts',
  theme: 'src/ui/theme.ts',
  postcard: 'src/ui/screens/LevelPostcard.tsx',
  sfx: 'src/audio/sfxDesign.ts',
  sfxColour: 'src/audio/sfxColour.ts',
  colourVisionTest: 'src/entities/enemies/enemyColourVision.test.ts',
  scores: 'src/audio/scores/index.ts',
  medals: 'src/levels/medals.ts',
  budgets: 'budgets.json',
  shards: 'e2e/shards.mjs',
  ci: 'scripts/ciPlan.cjs',
  indexHtml: 'index.html',
}

/** One file per level (#2654): the scaffold adds the new level's and edits the last one's `nextLevel`. */
export const LEVEL_CONFIG_DIR = 'src/levels/configs'
const levelConfigPath = (id) => `${LEVEL_CONFIG_DIR}/${id}.ts`

/** What `budgets.json` holds for a level's `scene` and `pacing` until two clean local smokes have measured them. */
export const PLACEHOLDER = { placeholder: 'npm run new-world: set by two clean local smokes of this level (scene: the ride; pacing: --steps pacing), e2e/placeholderBudget.mjs' }
/** A new world's chunk budget (`check:bundle`, #1509) until the Director sets it from what the world weighs; the total grows with it. */
export const NEW_WORLD_CHUNK_KB = 10

export class NewWorldError extends Error {}

const ID = /^[a-z][a-zA-Z0-9]*$/

export function parseNewWorldArgs(argv) {
  const opts = { id: null, name: null, biome: null, kind: 'outdoor', scoreFrom: 'level1', dryRun: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const value = () => {
      const v = argv[++i]
      if (v === undefined || v.startsWith('--')) throw new NewWorldError(`${a} needs a value\n${USAGE}`)
      return v
    }
    if (a === '--name') opts.name = value()
    else if (a === '--biome') opts.biome = value()
    else if (a === '--score-from') opts.scoreFrom = value()
    else if (a === '--interior') opts.kind = 'interior'
    else if (a === '--dry-run') opts.dryRun = true
    else if (a.startsWith('--')) throw new NewWorldError(`unknown flag ${a}\n${USAGE}`)
    else if (opts.id === null) opts.id = a
    else throw new NewWorldError(`unexpected argument ${a}\n${USAGE}`)
  }
  if (!opts.id || !opts.name || !opts.biome) throw new NewWorldError(USAGE)
  for (const [flag, v] of [['level id', opts.id], ['--biome', opts.biome]]) {
    if (!ID.test(v)) throw new NewWorldError(`${flag} "${v}" must be camelCase letters and digits`)
  }
  if (!/^[\w -]+$/.test(opts.name)) throw new NewWorldError(`--name "${opts.name}": letters, digits, spaces and - only`)
  return opts
}

/** Where the templates live: real .ts/.tsx that `tsc -b . scripts/new-world` and lint check (`env.d.ts` declares `__SEED__`). */
export const TEMPLATE_ROOT = 'scripts/new-world'

/** Every template `planNewWorld` reads for `kind`, relative to `TEMPLATE_ROOT`: the biome folder's files, then the entries the world adds to the game's per-biome records. */
export function templatePaths(kind) {
  return [...TEMPLATE_FILES.map((f) => `${kind}/${f}`), `${kind}/registrations.ts`, 'postcard.tsx']
}

function biomeDir(biome) {
  return `src/levels/environments/biomes/${biome}`
}

const pascal = (s) => s[0].toUpperCase() + s.slice(1)

/** FNV-1a: the scaffold's seed and accent hue. */
function hash(s) {
  let h = 0x811c9dc5
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0
  return h
}

function hslHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))))
  return '#' + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')
}

/** Air enemies any world can host, ending on a finale wave (no boss fits every world). */
/** The level's starter medals (#879): feats any starter roster reaches (no boss, set piece or junction); renamed for the world by hand, the chain swapped for its set piece (#2463). */
export const STARTER_MEDALS = [
  { id: 'hotHand', name: 'Hot Hand', line: 'Chain 75 hits in a row', feat: { kind: 'combo', count: 75 } },
  { id: 'sharpEye', name: 'Sharp Eye', line: 'Hit 7 shots in 10, firing 30 or more', feat: { kind: 'accuracy', percent: 70, minShots: 30 } },
  { id: 'steadyNerve', name: 'Steady Nerve', line: 'Miss nothing through a Frenzy', feat: { kind: 'frenzyClean' } },
]

/** Every world's fourth medal (#1304, `hiddenGold` in medals.ts): its line names the world once it has a name, never the spot. */
export const STARTER_HIDDEN_GOLD_LINE = 'Spot the hidden gold bullseye'
/** Where the scaffold hides the golden target (`LevelRide.goldenTarget`): 20 s in, up and to the left; checked by hand with npm run review. */
export const GOLDEN_TARGET_PLACEHOLDER = '{ at: 20, side: -90, up: 30 }'

function medalsEntry(id) {
  const feat = (f) => `{ ${Object.entries(f).map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : v}`).join(', ')} }`
  const rows = STARTER_MEDALS.map((m) => `    medal('${m.id}', '${m.name}', '${m.line}', ${feat(m.feat)}),\n`)
  rows.push(`    hiddenGold('${STARTER_HIDDEN_GOLD_LINE}'),\n`)
  return `  ${id}: [\n${rows.join('')}  ],\n`
}

export const STARTER_ROSTER = {
  waves: [
    { type: 'balloon', count: 30, waveLabel: 'Here They Come!', weight: 2 },
    { type: 'crow', count: 14, waveLabel: 'Crows!', formation: 'v', weight: 2 },
    { type: 'balloon', count: 30, waveLabel: 'More Balloons!', weight: 2 },
    { type: 'crow', count: 14, waveLabel: 'The Flock!', formation: 'spiral', weight: 3 },
  ],
  finale: { type: 'crow', count: 16, waveLabel: 'Final Wave!' },
}

function parseScoreValues(scoringText) {
  const block = scoringText.match(/export const SCORE_VALUES[^{]*\{([^}]*)\}/)
  if (!block) throw new NewWorldError('SCORE_VALUES not found in src/levels/scoring.ts')
  return Object.fromEntries([...block[1].matchAll(/(\w+):\s*(\d+)/g)].map(([, k, v]) => [k, Number(v)]))
}

function rosterMaxScore(roster, values) {
  const waves = [...roster.waves, roster.finale]
  for (const w of waves) if (!(w.type in values)) throw new NewWorldError(`no SCORE_VALUES entry for ${w.type}`)
  const counts = new Map()
  for (const w of waves) counts.set(w.type, (counts.get(w.type) ?? 0) + w.count)
  const terms = [...counts].map(([type, n]) => ({ text: `${n} * ${values[type]}`, total: n * values[type] }))
  // A run's worth of trick shots (`TRICKS_PER_RUN` * `TRICK_POINTS`), which every level's maxScore counts.
  terms.push({ text: '16 * 35', total: 16 * 35 })
  return { expr: terms.map((t) => t.text).join(' + '), total: terms.reduce((s, t) => s + t.total, 0) }
}

function waveLiteral(w) {
  const parts = [`type: '${w.type}'`, `count: ${w.count}`, `waveLabel: '${w.waveLabel}'`]
  if (w.formation) parts.push(`formation: '${w.formation}'`)
  if (w.weight) parts.push(`weight: ${w.weight}`)
  return `{ ${parts.join(', ')} }`
}

/** Insert `entry` before the `}` that closes the top-level object literal opened on the line matching `opener`. */
function insertInObject(text, opener, entry, file) {
  const start = text.search(opener)
  if (start < 0) throw new NewWorldError(`${file}: ${opener} not found`)
  const close = text.indexOf('\n}', start)
  if (close < 0) throw new NewWorldError(`${file}: no closing } after ${opener}`)
  return text.slice(0, close + 1) + entry + text.slice(close + 1)
}

function replaceOnce(text, pattern, replacement, file) {
  const matches = text.match(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g'))
  if (!matches || matches.length !== 1) throw new NewWorldError(`${file}: expected one match of ${pattern}, found ${matches?.length ?? 0}`)
  return text.replace(pattern, replacement)
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen']

/** "Six worlds" / "six themed worlds" → "Seven …" in the page copy. */
function bumpWorldCount(html, from) {
  const [a, b] = [NUMBER_WORDS[from], NUMBER_WORDS[from + 1]]
  if (!b) throw new NewWorldError(`index.html: no number word for ${from + 1} worlds`)
  return html.replace(new RegExp(`\\b(${a})(?=( themed)?\\s+worlds)`, 'gi'), (w) => (w[0] === w[0].toUpperCase() ? pascal(b) : b))
}

/**
 * The one entry of the record `name` in a registrations template (`<kind>/registrations.ts`, `postcard.tsx`): its lines
 * between `= {` and the closing `}`, ready for `insertInObject` into the game's record of the same name.
 */
function entryOf(templates, rel, name) {
  const text = templates[rel]
  if (text === undefined) throw new NewWorldError(`missing template ${TEMPLATE_ROOT}/${rel}`)
  const start = text.search(new RegExp(`export const ${name}\\b`))
  const open = text.indexOf('= {\n', start)
  const close = text.indexOf('\n}', open)
  if (start < 0 || open < 0 || close < 0) throw new NewWorldError(`${TEMPLATE_ROOT}/${rel}: no record ${name}`)
  return text.slice(open + 4, close + 1)
}

function fill(text, v) {
  return text
    .replaceAll('__BIOME__', v.biome)
    .replaceAll('__Biome__', pascal(v.biome))
    .replaceAll('__NAME__', v.name)
    .replaceAll('__ID__', v.id)
    .replaceAll('__SEED__', String(v.seed))
}

/**
 * The scaffold for `opts` (from `parseNewWorldArgs`). `files`: the text of every `EDITED_FILES` path plus the
 * `--score-from` score (`src/audio/scores/<id>.scrim`) and every level's config (`LEVEL_CONFIG_DIR`); `templates`: each of `templatePaths(opts.kind)` → its text;
 * `biomeDirs`: the folders under `biomes/`. Throws `NewWorldError` on an id, biome or score that already exists.
 */
export function planNewWorld(opts, { files, templates, biomeDirs }) {
  const { id, name, biome, kind, scoreFrom } = opts
  const F = EDITED_FILES
  const text = (path) => {
    if (files[path] === undefined) throw new NewWorldError(`missing ${path}`)
    return files[path]
  }
  const registry = text(F.registry)
  const configPath = levelConfigPath(id)
  if (files[configPath] !== undefined) throw new NewWorldError(`level "${id}" already exists (${configPath})`)
  if (new RegExp(`'${biome}'`).test(text(F.biomeType)) || biomeDirs.includes(biome)) {
    throw new NewWorldError(`biome "${biome}" already exists (${F.biomeType} / ${biomeDir(biome)}/)`)
  }
  const scorePath = `src/audio/scores/${id}.scrim`
  if (files[scorePath] !== undefined) throw new NewWorldError(`${scorePath} already exists`)
  const templateScore = text(`src/audio/scores/${scoreFrom}.scrim`)

  const v = { id, name, biome, seed: hash(biome) % 9973 }
  const registrations = `${kind}/registrations.ts`
  const configs = [...registry.matchAll(/^import \{ (\w+) \} from '\.\/configs\/\1'$/gm)].map(([, level]) => ({ level, config: text(levelConfigPath(level)) }))
  const orders = configs.map(({ level, config }) => {
    const m = config.match(/^ {2}order: (\d+),/m)
    if (!m) throw new NewWorldError(`${levelConfigPath(level)}: no order`)
    return Number(m[1])
  })
  const order = Math.max(...orders) + 1
  const last = configs.find(({ config }) => /^ {2}nextLevel: null,/m.test(config))
  if (!last) throw new NewWorldError(`${LEVEL_CONFIG_DIR}: no level with nextLevel: null to chain from`)
  const previous = last.level
  const roster = STARTER_ROSTER
  const score = rosterMaxScore(roster, parseScoreValues(text(F.scoring)))

  const config = `import type { LevelConfig } from '@/types/level'
import { paceLevel } from '../pacing'

export const ${id}: LevelConfig = {
  id: '${id}',
  name: '${name}',
  description: 'Ride through ${name}',
  order: ${order},
  biome: '${biome}',
  maxScore: ${score.expr}, // ${score.total}: no boss, a finale wave ends the run
  message: 'You cleared ${name}!',
  nextLevel: null,
  // Scaffolded by npm run new-world: level1's curve family; tune it inside the track extent formula (level-design skill).
  // A kit ride goes in this world's rides.ts instead (World.rides, docs/LEVEL-KIT.md), out of the startup JS.
  ride: {
    track: {
      varA: 3,
      varB: 17,
      varC: 4,
      scalar: 20,
      rollerSpeed: 0.00001,
      minRollerSpeed: 0.00008,
      curve: 'curve1',
      color1: 0xffffff,
      color2: ${kind === 'interior' ? '0xff3355' : '0x44aaff'},
    },
    // A placeholder spot for the hidden golden target (#1304): move it with npm run review until it is shootable for a moment.
    goldenTarget: ${GOLDEN_TARGET_PLACEHOLDER},
  },
  ...paceLevel({
    waves: [
${roster.waves.map((w) => `      ${waveLiteral(w)},`).join('\n')}
    ],
    finale: ${waveLiteral(roster.finale)},
  }),
  starThresholds: [0.25, 0.55, 0.85],
  environment: ${kind === 'interior' ? '{}' : '{ treeCount: 60 }'},
}
`
  const previousOut = replaceOnce(last.config, /^ {2}nextLevel: null,/m, `  nextLevel: '${id}',`, levelConfigPath(previous))
  let registryOut = replaceOnce(registry, new RegExp(`^import \\{ ${previous} \\} from [^\\n]*\\n`, 'm'), `$&import { ${id} } from './configs/${id}'\n`, F.registry)
  registryOut = replaceOnce(registryOut, /(const LEVELS: LevelConfig\[\] = \[[^\]]*)\]/, `$1, ${id}]`, F.registry)

  const registryTest = text(F.registryTest)
  const finales = registryTest.indexOf('expect(finales).toEqual([')
  const finalesEnd = registryTest.indexOf('\n    ])', finales)
  if (finales < 0 || finalesEnd < 0) throw new NewWorldError(`${F.registryTest}: the finales table not found`)
  const registryTestOut =
    registryTest.slice(0, finalesEnd) + `\n      ['${id}', '${roster.finale.type}', ${score.total}],` + registryTest.slice(finalesEnd)

  // The track is level1's, so its pinned lap is too.
  const laps = text(F.lapsTest)
  const lap = laps.match(/const LAPS[^\n]*\blevel1: ([\d.]+)/)
  if (!lap) throw new NewWorldError(`${F.lapsTest}: no LAPS.level1`)
  const lapsOut = replaceOnce(laps, /(const LAPS[^\n]*?) \}\n/, `$1, ${id}: ${lap[1]} }\n`, F.lapsTest)

  const biomeType = replaceOnce(text(F.biomeType), /(export const BIOME_TYPES = \[[^\]\n]*)\]/, `$1, '${biome}']`, F.biomeType)

  let biomeRegistry = text(F.biomeRegistry)
  const imports = [...biomeRegistry.matchAll(/^import \{ \w+ \} from '\.\/biomes\/\w+'$/gm)]
  if (!imports.length) throw new NewWorldError(`${F.biomeRegistry}: no biome imports`)
  const afterImports = imports.at(-1).index + imports.at(-1)[0].length
  biomeRegistry = biomeRegistry.slice(0, afterImports) + `\nimport { ${biome} } from './biomes/${biome}'` + biomeRegistry.slice(afterImports)
  biomeRegistry = insertInObject(biomeRegistry, /export const BIOMES\b/, `  ${biome},\n`, F.biomeRegistry)

  const hue = hash(biome) % 360
  const themeEntry = `  ${biome}: theme({
    accent: '${hslHex(hue, 0.8, 0.6)}', // scaffolded: pick the world's accent
    accent2: '${hslHex((hue + 150) % 360, 0.85, 0.6)}',
    sky: [['${hslHex(hue, 0.5, 0.2)}', 0], ['${hslHex(hue, 0.45, 0.45)}', 0.6], ['${hslHex(hue, 0.6, 0.85)}', 1]],
  }),
`

  // sfxDesign.test.ts wants every room its own shape: the template's pre-delay, moved up to the first one no world has.
  const sfxDesign = text(F.sfx)
  const reverbAt = sfxDesign.search(/export const BIOME_REVERB\b/)
  const reverbs = sfxDesign.slice(reverbAt, sfxDesign.indexOf('\n}', reverbAt))
  const preDelays = new Set([...reverbs.matchAll(/preDelayMs: (\d+)/g)].map((m) => Number(m[1])))
  let reverb = fill(entryOf(templates, registrations, 'BIOME_REVERB'), v)
  let preDelay = Number(reverb.match(/preDelayMs: (\d+)/)[1])
  while (preDelays.has(preDelay)) preDelay++
  reverb = reverb.replace(/preDelayMs: \d+/, `preDelayMs: ${preDelay}`)
  let sfx = insertInObject(sfxDesign, /export const BIOME_REVERB\b/, reverb, F.sfx)
  const keysAt = sfx.indexOf('export const SCORE_KEYS')
  const keysEnd = sfx.indexOf('\n}', keysAt)
  if (keysAt < 0 || keysEnd < 0) throw new NewWorldError(`${F.sfx}: SCORE_KEYS not found`)
  let keys = sfx.slice(keysAt, keysEnd)
  const key = keys.match(new RegExp(`^  ${scoreFrom}: ([^\\n]+?),(?: *//[^\\n]*)?$`, 'm'))
  if (!key) throw new NewWorldError(`${F.sfx}: no SCORE_KEYS entry for ${scoreFrom}`)
  keys = replaceOnce(keys, /^( {2}'results-win': [^\n]*\n)/m, `  ${id}: ${key[1]}, // ${scoreFrom}'s score, copied until ${name}'s theme round\n$1`, F.sfx)
  sfx = sfx.slice(0, keysAt) + keys + sfx.slice(keysEnd)

  let scores = text(F.scores)
  const scoreImports = [...scores.matchAll(/^import \w+ from '\.\/\w+\.scrim\?raw'$/gm)]
  const lastLevelImport = scoreImports.filter((m) => !/^import (title|results\w*) /.test(m[0])).at(-1)
  if (!lastLevelImport) throw new NewWorldError(`${F.scores}: no level score imports`)
  const at = lastLevelImport.index + lastLevelImport[0].length
  scores = scores.slice(0, at) + `\nimport ${id} from './${id}.scrim?raw'` + scores.slice(at)
  scores = replaceOnce(scores, /(Object\.assign\(SCORES, \{[^\n]*?)( 'results-win':)/, `$1 ${id},$2`, F.scores)

  const scrim = templateScore
    .replace(/^title\s+.*$/m, `title    ${name} (placeholder)`)
    .replace(/^about\s+.*$/m, `about    ${name}'s score slot: a copy of ${scoreFrom}'s until its theme round (docs/audio/SOUND-BIBLE.md).`)

  const budgets = JSON.parse(text(F.budgets))
  const shardSeconds = budgets.smokeSeconds[previous]
  if (shardSeconds === undefined) throw new NewWorldError(`budgets.json: no smokeSeconds.${previous} to start ${id} from`)
  budgets.smokeSeconds = insertKeyAfter(budgets.smokeSeconds, previous, id, shardSeconds)
  const rideMs = budgets.smokeRideMsPerFrame[previous]
  if (rideMs === undefined) throw new NewWorldError(`budgets.json: no smokeRideMsPerFrame.${previous} to start ${id} from`)
  budgets.smokeRideMsPerFrame = insertKeyAfter(budgets.smokeRideMsPerFrame, previous, id, rideMs)
  budgets.scene[id] = { ...PLACEHOLDER }
  budgets.pacing[id] = { ...PLACEHOLDER }
  budgets.worldChunkGzipKB[biome] = NEW_WORLD_CHUNK_KB
  budgets.jsTotalGzipKB += NEW_WORLD_CHUNK_KB

  const shards = replaceOnce(
    text(F.shards),
    new RegExp(`(\\n {2}${previous}: \\{[^\\n]*\\},)`),
    `$1\n  ${id}: { levels: ['${id}'], steps: ['ride'] },`,
    F.shards,
  )
  let ci = replaceOnce(text(F.ci), new RegExp(`(const ALL_SHARDS = \\[[^\\]]*'${previous}'), `), `$1, '${id}', `, F.ci)
  ci = replaceOnce(ci, /(const BIOME_LEVEL = \{[^\n]*?) \}\n/, `$1, ${biome}: '${id}' }\n`, F.ci)

  const ramp = `${biome.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}_RAMP`
  let vision = text(F.colourVisionTest)
  const rampImports = [...vision.matchAll(/^import \{[^}\n]*\bCOLOR_RAMP as \w+[^}\n]*\} from '@\/levels\/environments\/biomes\/\w+\/config'$/gm)]
  if (!rampImports.length) throw new NewWorldError(`${F.colourVisionTest}: no COLOR_RAMP imports`)
  const afterRamps = rampImports.at(-1).index + rampImports.at(-1)[0].length
  vision = vision.slice(0, afterRamps) + `\nimport { COLOR_RAMP as ${ramp} } from '@/levels/environments/biomes/${biome}/config'` + vision.slice(afterRamps)
  vision = insertInObject(vision, /const RAMPS\b/, `  ${biome}: ${ramp},\n`, F.colourVisionTest)

  const worlds = orders.length
  const enemies = [...new Set([...roster.waves, roster.finale].map((w) => `${w.type}s`))]
  let html = text(F.indexHtml)
  const listEnd = html.indexOf('</ul>', html.search(/<h2>\w+ worlds<\/h2>/))
  if (listEnd < 0 || html.search(/<h2>\w+ worlds<\/h2>/) < 0) throw new NewWorldError(`${F.indexHtml}: the #about worlds list not found`)
  html = html.slice(0, listEnd) + `  <li>${name}: ${enemies.join(' and ')}.</li>\n      ` + html.slice(listEnd)
  html = bumpWorldCount(html, worlds)

  const dir = biomeDir(biome)
  const creates = [
    ...TEMPLATE_FILES.map((f) => {
      if (templates[`${kind}/${f}`] === undefined) throw new NewWorldError(`missing template ${TEMPLATE_ROOT}/${kind}/${f}`)
      return { path: `${dir}/${f}`, content: fill(templates[`${kind}/${f}`], v) }
    }),
    { path: configPath, content: config },
    { path: scorePath, content: scrim },
  ]
  const edits = [
    { path: F.registry, content: registryOut, what: `LEVELS + ${id} (order ${order}, after ${previous}): the starter roster, maxScore ${score.total}` },
    { path: levelConfigPath(previous), content: previousOut, what: `nextLevel: '${id}'` },
    { path: F.registryTest, content: registryTestOut, what: `the finales table: ${id} ends on ${roster.finale.type}, ${score.total}` },
    { path: F.lapsTest, content: lapsOut, what: `LAPS.${id} = ${lap[1]} s (level1's track)` },
    { path: F.biomeType, content: biomeType, what: `BIOME_TYPES + '${biome}'` },
    { path: F.biomeRegistry, content: biomeRegistry, what: `BIOMES.${biome}` },
    { path: F.worlds, content: insertInObject(text(F.worlds), /export const WORLD_CHUNKS\b/, `  ${biome}: () => import('./biomes/${biome}/world'),\n`, F.worlds), what: `WORLD_CHUNKS.${biome}: the world's own chunk` },
    { path: F.atmosphere, content: insertInObject(text(F.atmosphere), /export const ATMOSPHERES\b/, fill(entryOf(templates, registrations, 'ATMOSPHERES'), v), F.atmosphere), what: `ATMOSPHERES.${biome} (${kind} preset)` },
    { path: F.terrain, content: insertInObject(text(F.terrain), /export const BIOME_TERRAIN_CONFIGS\b/, fill(entryOf(templates, registrations, 'BIOME_TERRAIN_CONFIGS'), v), F.terrain), what: `BIOME_TERRAIN_CONFIGS.${biome}` },
    { path: F.theme, content: insertInObject(text(F.theme), /export const BIOME_UI\b/, themeEntry, F.theme), what: `BIOME_UI.${biome} accent + postcard sky` },
    { path: F.postcard, content: insertInObject(text(F.postcard), /const SCENES\b/, fill(entryOf(templates, 'postcard.tsx', 'SCENES'), v), F.postcard), what: `the level-select postcard stub` },
    { path: F.sfx, content: sfx, what: `BIOME_REVERB.${biome} (pre-delay ${preDelay} ms, no other world's), SCORE_KEYS.${id} (${scoreFrom}'s key)` },
    { path: F.sfxColour, content: insertInObject(text(F.sfxColour), /export const SFX_COLOUR\b/, `  ${biome}: SFX_COLOUR_PLACEHOLDER, // npm run new-world: themePark's until ${name}'s sound brief\n`, F.sfxColour), what: `SFX_COLOUR.${biome}: the placeholder (themePark's guns, hits and kills)` },
    { path: F.colourVisionTest, content: vision, what: `RAMPS.${biome}: the world's ground ramp` },
    { path: F.scores, content: scores, what: `SCORES.${id}` },
    { path: F.medals, content: insertInObject(text(F.medals), /export const LEVEL_MEDALS\b/, medalsEntry(id), F.medals), what: `LEVEL_MEDALS.${id}: starter medals (${STARTER_MEDALS.map((m) => m.name).join(', ')}, Hidden Gold)` },
    { path: F.budgets, content: JSON.stringify(budgets, null, 2) + '\n', what: `smokeSeconds.${id} = ${shardSeconds} and smokeRideMsPerFrame.${id} = ${rideMs} (${previous}'s), scene.${id} + pacing.${id} placeholders, worldChunkGzipKB.${biome} = ${NEW_WORLD_CHUNK_KB} (jsTotalGzipKB with it)` },
    { path: F.shards, content: shards, what: `the ${id} shard (ride)` },
    { path: F.ci, content: ci, what: `the smoke shards (ALL_SHARDS) + ${id}, BIOME_LEVEL.${biome}` },
    { path: F.indexHtml, content: html, what: `#about: ${name}, ${NUMBER_WORDS[worlds + 1]} worlds` },
  ]
  return {
    creates,
    edits,
    commands: ['node scripts/gen-level-limits.mjs'],
    checklist: checklist(opts, previous),
  }
}

/** A copy of `obj` with `key: value` right after `after`. */
function insertKeyAfter(obj, after, key, value) {
  const out = {}
  for (const [k, val] of Object.entries(obj)) {
    out[k] = val
    if (k === after) out[key] = value
  }
  return out
}

function checklist({ id, biome, kind }, previous) {
  const dir = biomeDir(biome)
  return [
    'Read .claude/skills/shooter-coaster-level-design and docs/art/ENEMIES.md.',
    `Track: tune ${id}'s curve in ${levelConfigPath(id)} inside the extent formula (or author a ride from the ride kit: a scripts/gen-ride-levels.mjs row, its generated ride in a ${dir}/rides.ts that world.ts hands on as \`rides\`, and no \`ride\` in its config, docs/LEVEL-KIT.md)${kind === 'interior' ? `, and size HALL in ${dir}/config.ts around it (terrainNoise.test.ts "track corridor for ${id}" fails until the ride clears the hall floor)` : ''}.`,
    `Look: ${dir}/config.ts palette, ATMOSPHERES.${biome} (atmosphere.ts), the hero landmark in Features.tsx and its hero shot in index.ts, props in Decorations.tsx (seeded, off the track), contact shadows.`,
    `Level select: draw the landmark in LevelPostcard.tsx SCENES.${biome}, pick the BIOME_UI.${biome} accent (theme.ts), draw what peeks between its planks (ui/screens/peeks, global.css --peek).`,
    `Roster: swap the starter waves for the world's own enemies; a boss goes in LevelConfig.boss. maxScore and the finales row in LevelRegistry.test.ts follow, then node scripts/gen-level-limits.mjs.`,
    `New enemies: their geometry and materials in an asset module only this world imports (\`src/entities/enemies/<world>EnemyAssets.ts\`, a boss's \`src/entities/bosses/<boss>Assets.ts\`; SharedEnemyAssets.ts is the core's, for what every world shares), ${dir}/world.ts (its chunk: the components, a boss too, and their \`*_WARMUP\` lists in \`warmup\`, #1188), enemyComponents.ts (the turntable's), ENEMY_PLACEMENT, SCORE_VALUES, deathStyles.ts, sfxDesign.ts, the turntable subjects.ts, a brief in docs/art/ENEMIES.md.`,
    `Music: src/audio/scores/${id}.scrim is a copy, so scores/variety.test.ts "no new twins" fails until a theme round for Alex (Listen: issue) replaces it, with its SCORE_KEYS row.`,
    `Sound: ${dir}/ambience.ts (a wind), ${dir}/cues.ts (level 1's FANFARE) and SFX_COLOUR.${biome} (sfxColour.ts: SFX_COLOUR_PLACEHOLDER, themePark's) are placeholders; draw all three from the world's brief in docs/audio/SOUND-BIBLE.md "World briefs": the cues in the score's instruments with no other world's voicing (cues.test.ts), a gun, hit, kill accent, tier instrument and thump no other world has (arcade.test.ts "world colours"), and BIOME_REVERB.${biome}'s room (sfxDesign.ts).`,
    `Medals: rename LEVEL_MEDALS.${id}'s starter three (medals.ts) for the world: its boss in a time, a set piece no other level has (a \`setPiece\` feat) and one of skill (medals.test.ts fails until it has all three), and give Hidden Gold's line the world's name; medals.test.ts checks the roster can win each.`,
    `Golden target: the scaffold hides it at ${GOLDEN_TARGET_PLACEHOLDER} (the ride's goldenTarget; a kit ride's in its rides.ts); place it with npm run review -- --level ${id} until \`golden target: shootable\` is at least 0.8 s, after 5 s and before any boss's tell.`,
    `Variety: ${id}'s rows in docs/LEVEL-KIT.md's Variety table and its Planned table (none until a brief plans one; levelVariety.test.ts fails without them), with no boss mechanic, special mechanic or mid-run event another level has.`,
    `#about: rewrite ${id}'s line in index.html once the world has its enemies and landmark, and trim the section back under indexHtml.test.ts's 250 words.`,
    `docs/agents/STATE.md: a row for ${id}.`,
    `Prove it: node e2e/smoke.mjs --shard ${id}, twice (two clean runs set scene.${id} in budgets.json), then --steps pacing --levels ${id}, twice (sets pacing.${id}); look at the ride, enemy and combat shots. ${previous} now unlocks ${id}.`,
  ]
}

export function formatPlan(plan, { dryRun }) {
  const lines = [dryRun ? 'npm run new-world --dry-run: nothing written' : 'npm run new-world: written', '', 'Creates:']
  for (const c of plan.creates) lines.push(`  + ${c.path}`)
  lines.push('', 'Edits:')
  for (const e of plan.edits) lines.push(`  ~ ${e.path}: ${e.what}`)
  lines.push('', 'Runs:')
  for (const c of plan.commands) lines.push(`  $ ${c}`)
  lines.push('', 'Left by hand (docs/LEVEL-KIT.md):')
  plan.checklist.forEach((c, i) => lines.push(`  ${i + 1}. ${c}`))
  return lines.join('\n')
}
