// node scan.mjs <level> <type> <from> <to> : unfired rides with every candidate out, for sim.mjs
import { spawn } from 'node:child_process'
import fs from 'node:fs'
const S = new URL('.', import.meta.url).pathname
const [level, type, from, to] = process.argv.slice(2)
const kinds = JSON.parse(fs.readFileSync(S + `kinds-${level}.json`))
const cands = []
for (let s = +from; s <= +to; s++) kinds.forEach((k, i) => cands.push({ s, k: i }))
fs.writeFileSync(S + `scan-${level}.js`, `for (const [s,k,a,d,u] of ${JSON.stringify(cands.map((c) => [c.s, ...kinds[c.k]]))}) h.at(s, h[k](${JSON.stringify(type)}, k === 'rail' ? 'column' : 'line', 1, 1, a, d, u))`)
const q = (process.argv[6] ?? 'd99,d1337,p99,p1337,d7,p7,d42,p42').split(',')
const t0 = Date.now()
await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) { const r = q.shift(); await new Promise((ok) => {
  const o = `${S}r/scan-${level}-${r}`; fs.rmSync(o, { recursive: true, force: true })
  const p = spawn('node', [S + 'fast.mjs', '--near', '--dist', S + 'dist', '--out', o, '--level', level, '--no-fire', '--seed', r.slice(1), '--seconds', '41', '--every', '100', '--tweak', S + `scan-${level}.js`, ...(r[0] === 'p' ? ['--phone'] : [])], { stdio: ['ignore', 'pipe', 'pipe'] })
  let t = ''; p.stdout.on('data', (d) => (t += d)); p.stderr.on('data', (d) => (t += d))
  p.on('exit', () => { if (!fs.existsSync(o + '/review.json')) console.log(r, 'FAILED', t.slice(-500)); ok() })
}) } }))
fs.writeFileSync(S + `scan-${level}.json`, JSON.stringify({ kinds, cands }))
console.log('scanned', (Date.now() - t0) / 1000, 's', cands.length, 'candidates')
