// node go.mjs <level> <name> [--tweak f] [--hits 4] [--seconds 44] [--rides d99,d1337,p99,p1337] [--jobs 4] [--waves]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
const S = new URL('.', import.meta.url).pathname
const [level, name] = process.argv.slice(2)
const a = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const hits = a('hits', '4'), secs = a('seconds', '44'), rides = a('rides', 'd99,d1337,p99,p1337').split(',')
const out = (r) => `${S}r/${level}-${name}-h${hits}-${r}`
const one = (r) => new Promise((ok) => {
  const args = [S + 'fast.mjs', '--dist', S + a('dist', 'dist'), '--out', out(r), '--level', level, '--hits', hits, '--seed', r.slice(1), '--seconds', secs, '--every', '100']
  if (r[0] === 'p') args.push('--phone')
  if (a('tweak')) args.push('--tweak', a('tweak'))
  fs.rmSync(out(r), { recursive: true, force: true })
  const p = spawn('node', args, { stdio: ['ignore', 'pipe', 'pipe'] }); let t = ''
  p.stdout.on('data', (d) => (t += d)); p.stderr.on('data', (d) => (t += d))
  p.on('exit', () => { fs.existsSync(out(r) + '/review.json') || console.log(r, 'FAILED', t.slice(-600)); ok() })
})
const q = [...rides], t0 = Date.now()
if (!process.argv.includes('--read')) await Promise.all(Array.from({ length: +a('jobs', 4) }, async () => { while (q.length) await one(q.shift()) }))
const per = {}
let W
for (const r of rides) {
  let j; try { j = JSON.parse(fs.readFileSync(out(r) + '/review.json')) } catch { continue }
  W = j.waves
  const f = (l) => l.map((s) => `${s.start}-${s.end}`).join(', ') || 'none'
  const T = j.timeline, last = T.at(-1)
  const beat = T.find((s) => ['defeated', 'done'].includes(s.bossStage))
  console.log(`${r}: empty ${f(j.thin.empty)} | thin ${f(j.thin.thin)} | share ${(j.thin.shareBeforeBoss * 100).toFixed(0)}% | score ${last.score} kills ${last.kills} | lost ${j.chainLosses.length}${j.chainLosses.length ? JSON.stringify(j.chainLosses).slice(0, 200) : ''} | champ ${j.champion?.beatenAfter?.toFixed(1)} | boss ${beat?.t ?? '-'}`)

  let line = ''
  for (let t = 1; t < +secs; t++) { const q = T.filter((s) => s.t >= t && s.t < t + 1); line += `${t}:${q.filter((s) => s.targets <= 1).length}/${q.length ? Math.max(...q.map((s) => s.targets)) : '-'} ` }
  if (process.argv.includes('--lines')) console.log('   thin tenths/max by second  ' + line)
  // per wave
  const seen = {}, lastSeen = {}
  for (const s of T) for (const id of s.ids) { seen[id] ??= s.t; lastSeen[id] = s.t }
  let n = 0
  j.waves?.forEach((w, i) => { const p = (per[i] ??= { seen: 0, unseen: 0, rides: 0, first: [], last: [] }); p.rides++; for (let k = 0; k < w.count; k++) { const id = `enemy-${n++}`; if (seen[id] != null) { p.seen++; p.first.push(seen[id]); p.last.push(lastSeen[id]) } else p.unseen++ } })
}
if (process.argv.includes('--waves')) W?.forEach((w, i) => { const p = per[i], m = (x) => x.length ? `${Math.min(...x).toFixed(1)}..${Math.max(...x).toFixed(1)}` : '-'; console.log(`#${i} ${w.spawnDelay}s ${w.type}x${w.count} ${w.waveLabel ?? ''} seen ${(p.seen / p.rides).toFixed(1)}/${w.count} first ${m(p.first)} last ${m(p.last)}`) })
if (!W) process.exit()
const pre = [34, 38, 40].map((b) => b + ':' + W?.filter((w) => w.spawnDelay < b).reduce((n, w) => n + w.count, 0)).join(' ')
console.log(`${Math.round((Date.now() - t0) / 1000)} s; enemies before: ${pre}; total ${W?.reduce((n, w) => n + w.count, 0)}`)
