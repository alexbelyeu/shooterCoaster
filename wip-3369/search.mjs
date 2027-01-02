// node search.mjs <level> <seconds budget> : hill climb on real rides from spec-<level>.json ({cut:{wave:n}, add:[[second,kind]]}); keeps the best there
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { halves } from './bun.mjs'
const S = new URL('.', import.meta.url).pathname, [level, budget] = process.argv.slice(2), t0 = Date.now()
const conf = { level8: { type: 'toucan', T: 34, secs: 41, max: { d99: 0.18, d1337: 0.17, p99: 0.21, p1337: 0.2 }, keep: [0, 1, 10, 11, 12, 13, 15, 18, 23, 24, 29, 30] },
  level10: { type: 'bat', T: 38, secs: 41, max: { d99: 0.18, d1337: 0.165, p99: 0.26, p1337: 0.26 }, keep: [0, 3, 4, 5, 13, 22, 23, 24, 25, 26, 27, 28, 32, 33] },
  level2: { type: 'crow', T: 34, secs: 41, max: { d99: 0.2, d1337: 0.105, p99: 0.16, p1337: 0.27 }, keep: [0, 1, 2, 3, 4, 12, 14, 15, 17, 25, 28, 30, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52] } }[level]
const { kinds, cands } = JSON.parse(fs.readFileSync(S + `scan-${level}.json`))
const scans = ['d99', 'd1337', 'p99', 'p1337', 'd7', 'p7', 'd42', 'p42'].map((r) => { const j = JSON.parse(fs.readFileSync(`${S}r/scan-${level}-${r}/review.json`)); return { r, T: j.timeline, W: j.waves.slice(0, -cands.length), n0: j.waves.slice(0, -cands.length).reduce((n, w) => n + w.count, 0) } })
const W0 = scans[0].W
const sc0 = level === 'level10' ? Object.fromEntries([['t1337', 'd1337'], ['u1337', 'p1337']].map(([k, r]) => { const j = JSON.parse(fs.readFileSync(S + 'r/level10-base-h3-' + r + '/review.json')); const b = j.timeline.find((s) => ['defeated', 'done'].includes(s.bossStage)); return [k, j.timeline.filter((s) => s.t <= b.t).at(-1).score] })) : {}
const file = S + `spec-${level}.json`
let best = JSON.parse(fs.readFileSync(file))
const js = (sp) => { const g = {}; for (const [s, k] of sp.add) (g[k] ??= []).push(s)
  return Object.entries(sp.cut).filter(([, n]) => n).map(([i, n]) => `h.cut(${i},${n})`).join(';') + '\n' + Object.keys(g).sort((a, b) => a - b).map((k) => `h.at([${g[k].sort((a, b) => a - b)}],h.${kinds[k][0]}('${conf.type}','${kinds[k][0] === 'rail' ? 'column' : 'line'}',1,1,${kinds[k].slice(1)}))`).join('\n') }
const pre = (sp) => W0.reduce((n, w, i) => n + (w.spawnDelay < conf.T ? w.count - (sp.cut[i] ?? 0) : 0), 0) + sp.add.filter(([s]) => s < conf.T).length
const CAP = W0.reduce((n, w) => n + (w.spawnDelay < conf.T ? w.count : 0), 0)
const wanted = process.argv[4] ? process.argv[4].split(',') : ['d99', 'd1337', 'p99', 'p1337']
async function ride(sp, slot) { fs.writeFileSync(S + `try-${level}-${slot}.js`, js(sp)); const out = {}
  await Promise.all([...wanted, 'c1337', ...(level === 'level10' ? ['t1337'] : [])].map((r) => new Promise((ok) => { const o = `${S}r/try-${level}-${slot}-${r}`; fs.rmSync(o, { recursive: true, force: true })
    const p = spawn('node', [S + 'fast.mjs', '--dist', S + 'dist', '--out', o, '--level', level, '--hits', ({ c: '1', t: '3', u: '3' })[r[0]] ?? '4', '--seed', r.slice(1), '--seconds', ({ c: '31', t: '53', u: '53' })[r[0]] ?? String(conf.secs), '--every', '100', '--tweak', S + `try-${level}-${slot}.js`, ...('pcu'.includes(r[0]) ? ['--phone'] : [])], { stdio: 'ignore' })
    p.on('exit', () => { try { out[r] = JSON.parse(fs.readFileSync(o + '/review.json')) } catch { out[r] = null } ok() }) })))
  return out }
function judge(out) { let c = 0; const notes = []
  for (const r of wanted) { const j = out[r]; if (!j) return { c: 999, notes: ['FAILED ' + r] }
    const sh = j.thin.shareBeforeBoss, gaps = j.thin.empty.filter((g) => g.start < 39)
    c += sh * 40 + Math.max(0, sh - conf.max[r]) * 150 + j.chainLosses.length * 20
    for (const g of gaps) c += g.end - g.start >= 0.55 ? 5 : 1
    if (j.thin.empty.length > 2) c += 4
    notes.push(`${r} ${(sh * 100).toFixed(0)}% ${j.thin.empty.map((g) => `${g.start}-${g.end}`).join(',') || '-'}`) }
  for (const r of ['c1337']) { const j = out[r]; if (!j) return { c: 999, notes: ['FAILED ' + r] }; if (j.champion?.beatenAfter == null || j.chainLosses.length) { c += 30; notes.push(r + ' CHAMPION LEFT') } else notes.push(j.champion.beatenAfter.toFixed(1)) }
  if (level === 'level10') for (const [r, sc] of [['t1337', 16965]]) { const j = out[r]; if (!j) return { c: 999, notes: ['FAILED ' + r] }
    const beat = j.timeline.find((s) => ['defeated', 'done'].includes(s.bossStage)), d = (j.timeline.filter((s) => s.t <= (beat?.t ?? 53)).at(-1).score / sc0[r] - 1) * 100
    const late = Math.abs((beat?.t ?? 55) - 48.4); c += Math.max(0, late - 1) * 20 + Math.max(0, Math.abs(d) - 4) * 4 + j.thin.empty.length * 2 + j.chainLosses.length * 20
    const bn = halves(j.timeline).length; c += Math.max(0, bn - 4) * (r === 't1337' ? 9 : 3) + bn * 0.3; notes.push(r + ' bunch ' + bn); notes.push(r + ' boss ' + beat?.t + ' score ' + d.toFixed(1) + '%') }
  return { c, notes } }
const pick = (arr, w) => { let t = arr.reduce((n, x) => n + w(x), 0) * Math.random(); for (const x of arr) if ((t -= w(x)) <= 0) return x; return arr.at(-1) }
function mutate(sp, out) { const n = structuredClone(sp)
  const moves = 1 + Math.floor(Math.random() * 3)
  for (let m = 0; m < moves; m++) {
    // a thin moment, the gaps and the rides over their mark first
    const pool = []
    for (const r of wanted) { const j = out[r], over = Math.max(0.2, 1 + (j.thin.shareBeforeBoss - conf.max[r]) * 20); for (const s of j.timeline) if (s.t >= 2 && s.t < 37.5 && s.targets <= 1) pool.push({ t: s.t, w: (s.targets ? 1 : 3) * over }) ; for (const g of j.thin.empty) if (g.start < 37.5) pool.push({ t: (g.start + g.end) / 2, w: g.end - g.start >= 0.55 ? 40 : 8 }) }
    const at = pick(pool, (x) => x.w).t
    const score = cands.map(() => [0, 0])
    for (const q of scans) for (const s of q.T) if (Math.abs(s.t - at) <= 0.4) for (const i of s.ids) { const k = i.startsWith('enemy-') ? +i.slice(6) - q.n0 : -1; if (score[k]) score[k][q.r[0] === 'p' ? 1 : 0]++ }
    const c = pick(cands.map((c, i) => i), (i) => cands[i].s > 34 || n.add.some(([s, k]) => s === cands[i].s && k === cands[i].k) ? 0 : (Math.min(...score[i]) + 0.1) ** 3)
    n.add.push([cands[c].s, cands[c].k]) }
  // one that bunches moves aside
  if (level === 'level10') { const j = out.t1337, bad = halves(j.timeline), map = []; j.waves.forEach((w, i) => { for (let k = 0; k < w.count; k++) map.push(i) })
    const g = Object.entries(Object.groupBy(sp.add, (x) => x[1])).sort((x, y) => x[0] - y[0]).flatMap(([, l]) => [...l].sort((x, y) => x[0] - y[0]))
    for (let m = 0; m < 1 + Math.floor(Math.random() * 3) && bad.length > 4 && m < 2; m++) { const t = pick(bad, () => 1), up = new Set(j.timeline.filter((s) => Math.floor(s.t) === t).flatMap((s) => s.ids).filter((i) => i.startsWith('enemy-')).map((i) => map[+i.slice(6)]))
      const own = g.filter((a, i) => up.has(W0.length + i)); if (own.length) { const a = pick(own, () => 1), at = n.add.findIndex((x) => x[0] === a[0] && x[1] === a[1]); if (at >= 0) n.add[at] = [a[0], pick([1, 2, 3, 8, 9, 10, 11].filter((k) => !n.add.some((x) => x[0] === a[0] && x[1] === k)), () => 1)] }
      else { const ws = [...up].filter((i) => i < W0.length && !conf.keep.includes(i) && W0[i].count - (n.cut[i] ?? 0) > 2); if (ws.length) n.cut[pick(ws, () => 1)]++ } } }
  for (const i in n.cut) if (Number.isNaN(n.cut[i])) n.cut[i] = 1
  if (level !== 'level10') // the far ones pay the most tricks: some hang nearer
  for (const a of n.add) if (a[0] >= 10 && a[1] === 4 && Math.random() < 0.4) a[1] = Math.random() < 0.5 ? 7 : 6
  // pay with what is up when the rider has plenty
  while (pre(n) > CAP) { const opts = []
    const use = {}
    for (const r of wanted) { const j = out[r]; const map = []; j.waves.forEach((w, i) => { for (let k = 0; k < w.count; k++) map.push(i) })
      for (const s of j.timeline) for (const id of s.ids) { const i = id.startsWith('enemy-') ? map[+id.slice(6)] : undefined; if (i === undefined) continue; const u = (use[i] ??= { n: 0, sum: 0 }); u.n++; u.sum += s.targets } }
    const mean = (i) => (use[i] ? use[i].sum / use[i].n : 9)
    W0.forEach((w, i) => { if (w.spawnDelay < conf.T && !conf.keep.includes(i) && w.count - (n.cut[i] ?? 0) > Math.max(1, Math.ceil(w.count * 0.5))) opts.push({ cut: i, w: mean(i) ** 3 }) })
    sp.add.forEach((a) => { const g = Object.entries(Object.groupBy(sp.add, (x) => x[1])).sort((x, y) => x[0] - y[0]).flatMap(([, l]) => [...l].sort((x, y) => x[0] - y[0])); const i = W0.length + g.indexOf(a); if (a[0] < conf.T && n.add.includes(n.add.find((x) => x[0] === a[0] && x[1] === a[1]))) opts.push({ a, w: mean(i) ** 3 * 0.5 }) })
    const o = pick(opts, (x) => x.w)
    if (o.a) n.add.splice(n.add.findIndex((x) => x[0] === o.a[0] && x[1] === o.a[1]), 1); else n.cut[o.cut] = (n.cut[o.cut] ?? 0) + 1 }
  return n }
while (pre(best) > CAP) { best.add.splice(Math.floor(Math.random() * best.add.length), 1) }
let out = await ride(best, 'best'), b = judge(out), last = Date.now() - t0
console.log('start', b.c.toFixed(1), b.notes.join(' | '), 'cap', pre(best), '/', CAP)
let tries = 0
while (Date.now() - t0 + last * 1.15 < +budget * 1000) { const t1 = Date.now(), n = mutate(best, out), o = await ride(n, 'new'), q = judge(o); tries++; last = Date.now() - t1
  if (q.c < b.c) { best = n; out = o; b = q; fs.writeFileSync(file, JSON.stringify(best)); fs.writeFileSync(S + `best-${level}.js`, js(best)); console.log('better', b.c.toFixed(1), b.notes.join(' | ')) } }
console.log(tries, 'tries; best', b.c.toFixed(1))
