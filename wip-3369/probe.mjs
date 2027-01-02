// node probe.mjs <level> <type> <secs,> [--grid file.json] : where a lone <type> put out at each second is shootable, unfired, desktop and phone
import { spawn } from 'node:child_process'
import fs from 'node:fs'
const S = new URL('.', import.meta.url).pathname
const [level, type, secs] = process.argv.slice(2)
const g = process.argv.indexOf('--grid')
// [kind, ahead, side, up]
const grid = g > 0 ? JSON.parse(process.argv[g + 1]) : [
  ...[-80, 0, 80].flatMap((s) => [0, 60].map((u) => ['look', 250, s, u])),
  ...[-200, 0, 200].flatMap((s) => [0, 150].map((u) => ['look', 700, s, u])),
  ['rail', 170, 0, 28], ['rail', 240, 0, 28], ['rail', 400, 0, 40]]
const ss = secs.split(',').map(Number)
const cands = ss.flatMap((s) => grid.map((c) => [s, ...c]))
fs.writeFileSync(S + `probe-${level}.js`, `for (const [s,k,a,d,u] of ${JSON.stringify(cands)}) h.at(s, h[k](${JSON.stringify(type)}, k === 'rail' ? 'column' : 'line', 1, 1, a, d, u))`)
const end = Math.max(...ss) + 6
const res = {}
await Promise.all(['d', 'p'].map((r) => new Promise((ok) => {
  const o = `${S}r/probe-${level}-${r}`
  const args = [S + 'fast.mjs', '--dist', S + 'dist', '--out', o, '--level', level, '--no-fire', '--seed', '99', '--seconds', String(end), '--every', '100', '--tweak', S + `probe-${level}.js`, ...(r === 'p' ? ['--phone'] : [])]
  fs.rmSync(o, { recursive: true, force: true })
  const p = spawn('node', args, { stdio: ['ignore', 'pipe', 'pipe'] }); let t = ''; p.stdout.on('data', (d) => (t += d)); p.stderr.on('data', (d) => (t += d))
  p.on('exit', () => { if (!fs.existsSync(o + '/review.json')) console.log('FAILED', t.slice(-800)); else res[r] = JSON.parse(fs.readFileSync(o + '/review.json')); ok() })
})))
const n0 = res.d.waves.slice(0, -cands.length).reduce((n, w) => n + w.count, 0)
const win = (j, id) => { const out = []; let on = null, last; for (const s of j.timeline) { const v = s.ids.includes(id); if (v) { on ??= s.t; last = s.t } else if (on != null) { out.push([on, last]); on = null } } if (on != null) out.push([on, last]); return out.filter(([a, b]) => b - a >= 0.15).map(([a, b]) => `${a.toFixed(1)}-${b.toFixed(1)}`).join(' ') || '-' }
cands.forEach((c, i) => console.log(`${c[0]}s ${c[1]} ${c.slice(2).join(',')}`.padEnd(24), 'd', win(res.d, `enemy-${n0 + i}`).padEnd(28), 'p', win(res.p, `enemy-${n0 + i}`)))
