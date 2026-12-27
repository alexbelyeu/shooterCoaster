// node scripts/gen-ride-levels.mjs [levelId…]: each ride in `RIDES` (all of them, or the levels named) as plain numbers, a
// `<name>Level.ts` beside its track module, packed by `src/levels/rideData.ts`, which also unpacks it. Its `<NAME>_LEVEL_RIDE`
// goes in its world's `rides` (`biomes/<biome>/world.ts`), so the ride is in that lazy chunk, never the startup JS; level 1's
// alone is in the level registry (#960). The ride elements and blockouts that build the rides are in neither (#589, #863, #890).
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import os from 'node:os'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
/** Whole world units (the eye is 6–8 over the rails), a rail's up to 2 decimals: ~2 KB gz less startup JS a ride. */
const KIT = { position: 0, up: 2 }
/**
 * Each ride: its level, biome folder, track module and export, the generated module and its export, the decimals its control
 * points keep (`RidePrecision`), any climbable walls it ships and any other plain data its track module builds for the level
 * (`extra`: level 3's sea arch, which its `seaArch` mechanic stands; with `build`, worked out from the shipped ride by that
 * export of the track module: level 8's Guardian throat, so the boss's chunk needn't find it at load, #2151). Level 6's hall
 * is small, so it keeps 0.01 units (#866).
 * `yaw` names the track module's export of the angle its ride is laid out turned by: its points pack in that frame (#864).
 */
const RIDES = [
  { level: 'level1', biome: 'themePark', track: 'parkTrack', from: 'PARK_TRACK', file: 'parkLevel', to: 'PARK_LEVEL_TRACK', precision: KIT },
  {
    level: 'level2', biome: 'desert', track: 'desertTrack', from: 'DESERT_TRACK', file: 'desertLevel', to: 'DESERT_LEVEL_TRACK',
    precision: KIT, yaw: 'DESERT_RIDE_YAW',
  },
  {
    level: 'level3', biome: 'ocean', track: 'oceanTrack', from: 'OCEAN_TRACK', file: 'oceanLevel', to: 'OCEAN_LEVEL_TRACK', precision: KIT,
    extra: { from: 'OCEAN_SEA_ARCH', type: 'SeaArchSpec', typeFrom: './seaArch', doc: 'The sea arch the corkscrew threads (`oceanSeaArch`, the `seaArch` mechanic).' },
  },
  { level: 'level4', biome: 'arctic', track: 'arcticTrack', from: 'ARCTIC_TRACK', file: 'arcticLevel', to: 'ARCTIC_LEVEL_TRACK', precision: KIT },
  { level: 'level5', biome: 'volcanic', track: 'infernoTrack', from: 'INFERNO_TRACK', file: 'infernoLevel', to: 'INFERNO_LEVEL_TRACK', precision: KIT },
  {
    level: 'level6', biome: 'gym', track: 'gymTrack', from: 'GYM_TRACK', file: 'gymLevel', to: 'GYM_LEVEL_TRACK',
    precision: { position: 2, up: 2 }, walls: { module: 'walls', from: 'GYM_WALLS', to: 'GYM_LEVEL_WALLS' },
  },
  { level: 'level7', biome: 'city', track: 'cityTrack', from: 'CITY_TRACK', file: 'cityLevel', to: 'CITY_LEVEL_TRACK', precision: KIT },
  {
    level: 'level8', biome: 'jungle', track: 'jungleTrack', from: 'JUNGLE_TRACK', file: 'jungleLevel', to: 'JUNGLE_LEVEL_TRACK', precision: KIT,
    walls: { module: 'walls', from: 'JUNGLE_WALLS', to: 'JUNGLE_LEVEL_WALLS', digits: 4 },
    extra: {
      from: 'JUNGLE_GUARDIAN_THROAT', build: 'shippedGuardianThroat', type: 'GuardianThroat', typeFrom: '@/entities/bosses/guardianThroat', digits: 4,
      doc: "Where the Temple Guardian lays its head across this ride's rails (`guardianThroat`).",
    },
  },
  { level: 'level9', biome: 'sky', track: 'skyTrack', from: 'SKY_TRACK', file: 'skyLevel', to: 'SKY_LEVEL_TRACK', precision: KIT },
  { level: 'level10', biome: 'mine', track: 'mineTrack', from: 'MINE_TRACK', file: 'mineLevel', to: 'MINE_LEVEL_TRACK', precision: KIT },
]

/** `PARK_LEVEL_TRACK` → `PARK_LEVEL_RIDE`. */
const rideName = (ride) => ride.to.replace(/_TRACK$/, '_RIDE')

const wanted = process.argv.slice(2)
const unknown = wanted.filter((id) => !RIDES.some((r) => r.level === id))
if (unknown.length) {
  console.error(`no generated ride for ${unknown.join(', ')}; rides: ${RIDES.map((r) => r.level).join(', ')}`)
  process.exit(1)
}
const rides = wanted.length ? RIDES.filter((r) => wanted.includes(r.level)) : RIDES

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-rides-'))
const bundle = path.join(tmp, 'rides.mjs')
const biomes = '@/levels/environments/biomes'
await build({
  stdin: {
    contents: [
      "export { packPoints, packWall, roundNumbers, unpackPoints } from '@/levels/rideData'",
      ...rides.map((r) => `export { ${[r.from, r.yaw].filter(Boolean).join(', ')} } from '${biomes}/${r.biome}/${r.track}'`),
      ...rides.filter((r) => r.walls).map((r) => `export { ${r.walls.from} } from '${biomes}/${r.biome}/${r.walls.module}'`),
      ...rides.filter((r) => r.extra).map((r) => `export { ${r.extra.build ?? r.extra.from} } from '${biomes}/${r.biome}/${r.track}'`),
    ].join('\n'),
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  alias: { '@': path.join(root, 'src') },
  // .ts first: esbuild ignores case, and would take `ShelfBreak.tsx` for the arctic's `./shelfBreak`.
  resolveExtensions: ['.ts', '.tsx', '.mjs', '.js', '.json'],
  outfile: bundle,
  logLevel: 'error',
})
const mod = await import(pathToFileURL(bundle).href)
fs.rmSync(tmp, { recursive: true, force: true })
const { packPoints, packWall, roundNumbers, unpackPoints } = mod

/** The packed characters past ASCII as escapes, so the file stays readable. */
const ascii = (json) => json.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)

for (const ride of rides) {
  const track = mod[ride.from]
  const outFile = path.join(root, 'src/levels/environments/biomes', ride.biome, `${ride.file}.ts`)
  const rest = roundNumbers({ ...track, controlPoints: undefined })
  const packed = packPoints(track.controlPoints, ride.precision, ride.yaw ? mod[ride.yaw] : 0)
  // What the game rides: these very numbers, unpacked
  const shipped = { ...rest, curve: 'spline', controlPoints: unpackPoints(packed) }
  const sources = ride.walls ? `${ride.track}.ts and ${ride.walls.module}.ts` : `${ride.track}.ts`
  const walls = ride.walls
    ? `\nexport const ${ride.walls.to}: readonly WallSurface[] = unpackWalls(${JSON.stringify(roundNumbers(mod[ride.walls.from], ride.walls.digits).map(packWall))})\n`
    : ''
  const extra = ride.extra
    ? `\n/** ${ride.extra.doc} */\nexport const ${ride.extra.from}: ${ride.extra.type} = ${JSON.stringify(roundNumbers(ride.extra.build ? mod[ride.extra.build](shipped) : mod[ride.extra.from], ride.extra.digits))}\n`
    : ''
  const types = ['LevelRide', 'TrackParams', ...(ride.walls ? ['WallSurface'] : [])].sort()
  const extraType = ride.extra ? `\nimport type { ${ride.extra.type} } from '${ride.extra.typeFrom}'` : ''
  const fields = [`track: ${ride.to}`, ...(ride.walls ? [`walls: ${ride.walls.to}`] : [])]
  const body = `// Generated by scripts/gen-ride-levels.mjs from ${sources}: do not edit by hand.
// Level ${ride.level.slice(5)}'s ride as data (src/levels/rideData.ts has the format), so what builds it stays out of the startup JS.
import { unpackPoints${ride.walls ? ', unpackWalls' : ''} } from '@/levels/rideData'
import type { ${types.join(', ')} } from '@/types/level'${extraType}

export const ${ride.to}: TrackParams = {
  ...${JSON.stringify(rest)},
  curve: 'spline',
  controlPoints: unpackPoints(${ascii(JSON.stringify(packed))}),
} as TrackParams
${walls}${extra}
/** What ${ride.level} rides (\`LevelRide\`, #960). */
export const ${rideName(ride)}: LevelRide = { ${fields.join(', ')} }
`
  fs.writeFileSync(outFile, body)
  console.log(`wrote ${path.relative(root, outFile)}: ${track.controlPoints.length} control points${ride.walls ? `, ${mod[ride.walls.from].length} walls` : ''}`)
}
