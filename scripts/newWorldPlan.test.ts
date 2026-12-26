import { describe, expect, it } from 'vitest'
import { TRICKS_PER_RUN, TRICK_POINTS } from '@/combat/trickShots'
import fs from 'node:fs'
import path from 'node:path'
import {
  EDITED_FILES,
  LEVEL_CONFIG_DIR,
  GOLDEN_TARGET_PLACEHOLDER,
  NewWorldError,
  NEW_WORLD_CHUNK_KB,
  PLACEHOLDER,
  STARTER_HIDDEN_GOLD_LINE,
  STARTER_MEDALS,
  STARTER_ROSTER,
  TEMPLATE_ROOT,
  parseNewWorldArgs,
  planNewWorld,
  templatePaths,
} from './newWorldPlan.mjs'
import { SCORE_VALUES } from '@/levels/scoring'
import { getAllLevels } from '@/levels/LevelRegistry'
import { COMBO_TIERS, TOP_TIER } from '@/combat/comboTiers'
import type { Feat } from '@/levels/medals'

const root = path.resolve(__dirname, '..')
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8')

function repo(kind: 'outdoor' | 'interior', scoreFrom = 'level1') {
  const files: Record<string, string> = {}
  for (const rel of [...Object.values(EDITED_FILES), `src/audio/scores/${scoreFrom}.scrim`]) files[rel] = read(rel)
  for (const f of fs.readdirSync(path.join(root, LEVEL_CONFIG_DIR))) files[`${LEVEL_CONFIG_DIR}/${f}`] = read(`${LEVEL_CONFIG_DIR}/${f}`)
  const templates = Object.fromEntries(templatePaths(kind).map((t) => [t, read(`${TEMPLATE_ROOT}/${t}`)]))
  return { files, templates, biomeDirs: fs.readdirSync(path.join(root, 'src/levels/environments/biomes')) }
}

const levels = getAllLevels()
const last = levels[levels.length - 1]
const id = `level${levels.length + 1}`
// Not the scratch world's `probeWorld`, so this passes with one scaffolded (the #460 acceptance run).
const args = [id, '--name', 'Probe World', '--biome', 'probeWorld']

describe('npm run new-world (#460)', () => {
  const plan = planNewWorld(parseNewWorldArgs(args), repo('outdoor'))
  const edit = (p: string) => plan.edits.find((e: { path: string }) => e.path === p)!.content as string

  it('creates the biome folder from the template and a score slot', () => {
    expect(plan.creates.map((c: { path: string }) => c.path)).toEqual([
      'src/levels/environments/biomes/probeWorld/config.ts',
      'src/levels/environments/biomes/probeWorld/Decorations.tsx',
      'src/levels/environments/biomes/probeWorld/Features.tsx',
      'src/levels/environments/biomes/probeWorld/index.ts',
      'src/levels/environments/biomes/probeWorld/world.ts',
      'src/levels/environments/biomes/probeWorld/ambience.ts',
      'src/levels/environments/biomes/probeWorld/cues.ts',
      'src/levels/environments/biomes/probeWorld/scores.ts',
      `src/levels/configs/${id}.ts`,
      `src/audio/scores/${id}.scrim`,
    ])
    for (const c of plan.creates) expect(c.content).not.toMatch(/__[A-Za-z]+__/)
    expect(plan.creates[3].content).toContain('export const probeWorld: BiomeDefinition')
    expect(plan.creates[1].content).toContain('export default function ProbeWorldDecorations')
  })

  it('edits every registration, and only those', () => {
    expect(plan.edits.map((e: { path: string }) => e.path).sort()).toEqual([...Object.values(EDITED_FILES).filter((p) => p !== EDITED_FILES.scoring), `${LEVEL_CONFIG_DIR}/${last.id}.ts`].sort())
    expect(plan.commands).toEqual(['node scripts/gen-level-limits.mjs'])
  })

  it('chains the level after the last one, with a maxScore that is the roster’s', () => {
    const registry = edit(EDITED_FILES.registry)
    expect(registry).toContain(`import { ${id} } from './configs/${id}'\n`)
    expect(registry).toContain(`, ${last.id}, ${id}]\n`)
    const previous = edit(`${LEVEL_CONFIG_DIR}/${last.id}.ts`)
    expect(previous).toContain(`nextLevel: '${id}'`)
    expect(previous).not.toContain('nextLevel: null')
    const config = plan.creates.find((c: { path: string }) => c.path === `${LEVEL_CONFIG_DIR}/${id}.ts`)!.content as string
    expect(config).toContain(`export const ${id}: LevelConfig = {\n  id: '${id}',\n`)
    expect(config).toContain('nextLevel: null')
    expect(config).toContain(`order: ${last.order + 1}`)
    expect(config).toContain(`goldenTarget: ${GOLDEN_TARGET_PLACEHOLDER},`)
    const total = [...STARTER_ROSTER.waves, STARTER_ROSTER.finale].reduce(
      (s, w) => s + w.count * SCORE_VALUES[w.type as keyof typeof SCORE_VALUES],
      TRICKS_PER_RUN * TRICK_POINTS,
    )
    expect(config).toContain(`// ${total}:`)
    expect(edit(EDITED_FILES.registryTest)).toContain(`['${id}', '${STARTER_ROSTER.finale.type}', ${total}],`)
    expect(edit(EDITED_FILES.lapsTest)).toMatch(new RegExp(`const LAPS[^\\n]*\\blevel1: 147\\b.*, ${id}: 147 \\}\\n`))
  })

  it('keys the biome in every biome table', () => {
    expect(edit(EDITED_FILES.biomeType)).toMatch(/export const BIOME_TYPES = \[.*, 'probeWorld'\] as const\n/)
    expect(edit(EDITED_FILES.biomeRegistry)).toContain("import { probeWorld } from './biomes/probeWorld'")
    expect(edit(EDITED_FILES.biomeRegistry)).toMatch(/\n {2}probeWorld,\n\}/)
    expect(edit(EDITED_FILES.worlds)).toMatch(/\n {2}probeWorld: \(\) => import\('\.\/biomes\/probeWorld\/world'\),\n\}/)
    for (const f of [EDITED_FILES.atmosphere, EDITED_FILES.terrain, EDITED_FILES.theme, EDITED_FILES.postcard, EDITED_FILES.sfx]) {
      expect(edit(f)).toMatch(/\n {2}probeWorld: /)
    }
  })

  it('gives the level a score slot in the template score’s key', () => {
    const scores = plan.creates.find((c: { path: string }) => c.path.endsWith('/scores.ts'))!.content
    expect(scores).toContain(`import ${id} from '@/audio/scores/${id}.scrim?raw'\n\nexport const scores = { ${id} }`)
    expect(edit(EDITED_FILES.sfx)).toContain(`  ${id}: { tonic: 65, minor: false }, // level1's score`)
  })

  it('adds the gates: a shard, its CI job, the smoke budget and placeholder ceilings', () => {
    const budgets = JSON.parse(edit(EDITED_FILES.budgets))
    expect(budgets.smokeSeconds[id]).toBe(budgets.smokeSeconds[last.id])
    expect(Object.keys(budgets.smokeSeconds).indexOf(id)).toBe(Object.keys(budgets.smokeSeconds).indexOf(last.id) + 1)
    expect(budgets.smokeRideMsPerFrame[id]).toBe(budgets.smokeRideMsPerFrame[last.id])
    expect(budgets.scene[id]).toEqual(PLACEHOLDER)
    expect(budgets.pacing[id]).toEqual(PLACEHOLDER)
    const before = JSON.parse(read(EDITED_FILES.budgets))
    expect(budgets.worldChunkGzipKB.probeWorld).toBe(NEW_WORLD_CHUNK_KB)
    expect(budgets.jsTotalGzipKB).toBe(before.jsTotalGzipKB + NEW_WORLD_CHUNK_KB)
    expect(edit(EDITED_FILES.shards)).toContain(`\n  ${id}: { levels: ['${id}'], steps: ['ride'] },`)
    expect(edit(EDITED_FILES.ci)).toMatch(new RegExp(`const ALL_SHARDS = \\[[^\\]]*'${last.id}', '${id}', `))
  })

  it('gives the level three starter medals its starter roster can win and its Hidden Gold, and asks for them renamed', () => {
    const medals = edit(EDITED_FILES.medals)
    expect(medals).toMatch(
      new RegExp(`\\n {2}${id}: \\[\\n(    medal\\('\\w+', '[^']+', '[^']+', \\{[^}]+\\}\\),\\n){3}    hiddenGold\\('${STARTER_HIDDEN_GOLD_LINE}'\\),\\n {2}\\],\\n\\}`),
    )
    for (const m of STARTER_MEDALS) expect(medals).toContain(`medal('${m.id}', '${m.name}', '${m.line}', `)
    const enemies = [...STARTER_ROSTER.waves, STARTER_ROSTER.finale].reduce((n, w) => n + w.count, 0)
    const needs = (f: Feat) =>
      f.kind === 'combo' ? f.count : f.kind === 'accuracy' ? Math.ceil((f.minShots * f.percent) / 100) : f.kind === 'frenzyClean' ? COMBO_TIERS[TOP_TIER].minCount + 1 : Infinity
    for (const m of STARTER_MEDALS) expect(needs(m.feat as Feat)).toBeLessThanOrEqual(enemies)
    expect(plan.checklist.some((c: string) => c.startsWith(`Medals: rename LEVEL_MEDALS.${id}`))).toBe(true)
    expect(plan.checklist.some((c: string) => c.startsWith('Golden target:') && c.includes(`npm run review -- --level ${id}`))).toBe(true)
  })

  it('names the world in #about and counts it', () => {
    const html = edit(EDITED_FILES.indexHtml)
    const count = (h: string) => h.match(/<h2>(\w+) worlds<\/h2>/)![1]
    expect(html).toContain('<li>Probe World: balloons and crows.</li>\n      </ul>')
    const words = ['Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen']
    expect(count(read(EDITED_FILES.indexHtml))).toBe(words[levels.length - 5])
    expect(count(html)).toBe(words[levels.length - 4])
    expect(html).not.toMatch(new RegExp(`\\b${count(read(EDITED_FILES.indexHtml))} (themed\\s+)?worlds`, 'i'))
  })

  // #1972: what `tsc -b` and the unit tests need of a new biome, so a fresh scaffold leaves them green.
  it('registers the biome everywhere a Record<BiomeType> or a biome table needs it', () => {
    expect(edit(EDITED_FILES.sfxColour)).toMatch(/\n {2}probeWorld: SFX_COLOUR_PLACEHOLDER, \/\/[^\n]*\n\}/)
    const vision = edit(EDITED_FILES.colourVisionTest)
    expect(vision).toContain("import { COLOR_RAMP as PROBE_WORLD_RAMP } from '@/levels/environments/biomes/probeWorld/config'")
    expect(vision).toMatch(/const RAMPS[^]*?\n {2}probeWorld: PROBE_WORLD_RAMP,\n\}/)
    expect(edit(EDITED_FILES.ci)).toMatch(new RegExp(`const BIOME_LEVEL = \\{[^\\n]*, probeWorld: '${id}' \\}\\n`))
    for (const kind of ['outdoor', 'interior'] as const) {
      const sfx = planNewWorld(parseNewWorldArgs(kind === 'interior' ? [...args, '--interior'] : args), repo(kind)).edits.find((e: { path: string }) => e.path === EDITED_FILES.sfx)!.content as string
      const reverb = sfx.slice(sfx.indexOf('export const BIOME_REVERB'), sfx.indexOf('\n}', sfx.indexOf('export const BIOME_REVERB')))
      const preDelays = [...reverb.matchAll(/preDelayMs: (\d+)/g)].map((m) => Number(m[1]))
      expect(reverb, kind).toMatch(/\n {2}probeWorld: \{/)
      expect(new Set(preDelays).size, kind).toBe(preDelays.length)
    }
    for (const step of ['scores/variety.test.ts', 'SFX_COLOUR.probeWorld', 'indexHtml.test.ts', 'levelVariety.test.ts']) {
      expect(plan.checklist.some((c: string) => c.includes(step)), step).toBe(true)
    }
  })

  it('an interior world gets the hall template, a floor and bounds', () => {
    const interior = planNewWorld(parseNewWorldArgs([...args, '--interior']), repo('interior'))
    const index = interior.creates.find((c: { path: string }) => c.path.endsWith('/index.ts'))!.content
    expect(index).toContain('floor: hallFloor')
    expect(index).toContain('bounds: HALL_BOUNDS')
    expect(interior.edits.find((e: { path: string }) => e.path === EDITED_FILES.terrain)!.content).toMatch(/probeWorld: \{\n\s*meshSize: 6000,\n\s*authoredFloor: true,\n\s*\}/)
  })

  it('refuses an existing level, biome or score, so a second run changes nothing', () => {
    const r = repo('outdoor')
    expect(() => planNewWorld(parseNewWorldArgs([last.id, '--name', 'X', '--biome', 'probeWorld']), r)).toThrow(/already exists/)
    expect(() => planNewWorld(parseNewWorldArgs([id, '--name', 'X', '--biome', 'gym']), r)).toThrow(/already exists/)
    const scored = { ...r, files: { ...r.files, [`src/audio/scores/${id}.scrim`]: '' } }
    expect(() => planNewWorld(parseNewWorldArgs(args), scored)).toThrow(/already exists/)
  })

  it('parses its flags and rejects bad ones', () => {
    expect(parseNewWorldArgs([...args, '--dry-run', '--score-from', 'level3'])).toMatchObject({
      id,
      name: 'Probe World',
      biome: 'probeWorld',
      kind: 'outdoor',
      scoreFrom: 'level3',
      dryRun: true,
    })
    expect(() => parseNewWorldArgs([id, '--name', 'X'])).toThrow(NewWorldError)
    expect(() => parseNewWorldArgs([id, '--name', 'X', '--biome', 'sky-harbour'])).toThrow(/camelCase/)
    expect(() => parseNewWorldArgs([...args, '--fast'])).toThrow(/unknown flag/)
  })
})
