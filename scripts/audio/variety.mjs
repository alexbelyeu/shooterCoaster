// npm run audio:variety [-- --top N] [-- --json]: the score variety matrix (#1434). Every level score, its night take, the title and the
// theme options under src/audio/scores/themes/, fingerprinted by src/audio/scrim/variety.ts: the distance table, the
// closest pairs and why. The test that fails a new twin is src/audio/scores/variety.test.ts.
import { build } from 'esbuild'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const args = process.argv.slice(2)
const top = Number(args[args.indexOf('--top') + 1]) || 5

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-variety-'))
const bundle = path.join(tmp, 'variety.mjs')
await build({
  stdin: {
    contents: `export { compile } from '@/audio/scrim/score'
export { fingerprint, formatMatrix } from '@/audio/scrim/variety'
export { nightScores } from '@/audio/scores/night'
export { varietyIds } from '@/audio/scores/varietyIds'`,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  alias: { '@': path.join(root, 'src') },
  outfile: bundle,
  logLevel: 'error',
})
const v = await import(pathToFileURL(bundle).href)
fs.rmSync(tmp, { recursive: true, force: true })

const dir = path.join(root, 'src/audio/scores')
const scrims = (d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.scrim')).map((f) => path.join(d, f)) : [])
// themes/ holds only a listening round's options, and git drops it when it is empty
const files = [...scrims(dir), ...scrims(path.join(dir, 'themes'))]
const texts = Object.fromEntries(files.map((f) => [path.basename(f, '.scrim'), fs.readFileSync(f, 'utf8')]))
Object.assign(texts, v.nightScores(texts))
const prints = Object.fromEntries(v.varietyIds(Object.keys(texts)).map((id) => [id, v.fingerprint(v.compile(texts[id]))]))
if (args.includes('--json')) console.log(JSON.stringify(prints, (k, x) => (k === 'grid' ? undefined : x), 1))
else console.log(v.formatMatrix(prints, top))
