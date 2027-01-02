// node sim.mjs <level> [iterations] [cap] [capBefore] [costPerEdit] [seed]
import fs from 'node:fs'
const S = new URL('.', import.meta.url).pathname
const [level, iters = '0', cap = '160', capT = '34', cost = '1.5', rs = '1'] = process.argv.slice(2)
const { kinds, cands } = JSON.parse(fs.readFileSync(S + `scan-${level}.json`))
const rides = []
let waves
for (const r of ['d99', 'd1337', 'p99', 'p1337', 'd7', 'p7', 'd42', 'p42']) {
  const f = `${S}r/scan-${level}-${r}/review.json`; if (!fs.existsSync(f)) continue
  const j = JSON.parse(fs.readFileSync(f)); waves = j.waves.slice(0, -cands.length)
  const n0 = waves.reduce((n, w) => n + w.count, 0)
  const tell = j.timeline.findIndex((s) => s.bossTell || s.bossStage === 'active')
  const T = j.timeline.slice(0, tell < 0 ? undefined : tell).filter((s) => s.t != null)
  const fired = JSON.parse(fs.readFileSync(`${S}r/${level}-base-h4-${r[0]}${r.endsWith('1337') || r.endsWith('42') ? 1337 : 99}/review.json`)).timeline
  const other = T.map((s) => { const f = fired.find((q) => Math.abs(q.t - s.t) < 0.06); return f ? f.ids.filter((i) => !i.startsWith('enemy-')).length : 0 })
  const br = waves.findIndex((w) => w.bridge), b0 = waves.slice(0, Math.max(br, 0)).reduce((n, w) => n + w.count, 0)
  const fell = (id, t) => br >= 0 && t > 31.1 && id >= b0 && id < b0 + waves[br].count
  rides.push({ other, r, n: n0 + cands.length, t: T.map((s) => s.t), near: T.map((s) => s.near.filter((i) => i.startsWith('enemy-')).map((i) => +i.slice(6)).filter((i) => i < n0 + cands.length && !fell(i, s.t))) })
}
const n0 = waves.reduce((n, w) => n + w.count, 0)
const start = []; { let n = 0; for (const w of waves) { start.push(n); n += w.count } }
const CH = { level8: [29.2, 30.7], level2: [23.7, 24.9], level10: [23.8, 25.7] }[level]
// state: cut[i] per wave, on[c] per candidate
function play(R, alive, hits, detail) {
  let thin = 0, steps = 0, run = 0, pen = 0, next = 0, runAt = 0
  const gaps = [], dead = new Uint8Array(R.n)
  const line = {}
  for (let k = 0; k < R.t.length; k++) {
    const t = R.t[k]; let v = 0, first = -1
    for (const id of R.near[k]) if (alive[id] && !dead[id]) { if (first < 0) first = id; v++ }
    const champ = t >= CH[0] && t <= CH[1]
    if (R.other[k]) v += R.other[k]; else if (champ) v++
    if (t >= 2) { steps++; if (v <= 1) { thin++; line[Math.floor(t)] = (line[Math.floor(t)] ?? 0) + 1 } }
    if (v === 0) { if (!run) runAt = t; run++ } else { if (run >= 3) { pen += (run - 2) ** 2; if (run >= 4) gaps.push(`${runAt.toFixed(1)}-${t.toFixed(1)}`) } run = 0 }
    if (first >= 0 && !champ && t >= next) { dead[first] = 1; next = Math.max(next + 1 / hits, t - 0.1 + 1 / hits) }
  }
  return { share: thin / steps, pen, gaps, line }
}
function aliveOf(st) {
  const a = new Uint8Array(n0 + cands.length)
  waves.forEach((w, i) => { const keep = w.count - st.cut[i]; for (let k = 0; k < keep; k++) a[start[i] + k] = 1 })
  st.on.forEach((v, c) => { if (v) a[n0 + c] = 1 })
  return a
}
const before = (st) => waves.reduce((n, w, i) => n + (w.spawnDelay < +capT ? w.count - st.cut[i] : 0), 0) + st.on.reduce((n, v, c) => n + (v && cands[c].s < +capT ? 1 : 0), 0)
function score(st) {
  const a = aliveOf(st); let s = 0, worst = 0
  for (const R of rides) { const p = play(R, a, 4); const w = R.r.endsWith('7') && R.r.length === 2 || R.r.endsWith('42') ? 0.5 : 1; s += w * (p.share * 100 + p.pen * 0.25); worst = Math.max(worst, p.share) }
  const over = Math.max(0, before(st) - +cap)
  const edits = st.cut.filter(Boolean).length * 0.5 + new Set(st.on.flatMap((v, c) => v ? [cands[c].k] : [])).size * 2 + st.on.reduce((n, v) => n + v, 0) * 0.2
  return s + over * 50 + edits * +cost
}
const show = (st) => { const a = aliveOf(st); for (const R of rides) { const p = play(R, a, 4); const q = play(R, a, 3), w = play(R, a, 1); console.log(`  ${R.r.padEnd(6)} share ${(p.share * 100).toFixed(0)}% gaps ${p.gaps.join(', ') || 'none'} | at 3: ${(q.share * 100).toFixed(0)}% ${q.gaps.join(', ') || 'none'} | at 1: ${w.gaps.join(', ') || 'none'} | ${Object.entries(p.line).map(([k, v]) => k + ':' + v).join(' ')}`) } console.log('  before the cap:', before(st)) }
const st = { cut: waves.map(() => 0), on: cands.map(() => 0) }
if (!+iters) { console.log('base'); show(st) }
if (+iters) {
  let x = (+rs * 2654435761) >>> 0; const rnd = () => { x = (x + 0x6d2b79f5) | 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const maxCut = waves.map((w) => (w.spawnDelay < 1 || w.type !== waves.find((q) => q.type === w.type).type || w.bridge || w.roost || w.type.match(/iner|antern/) ? 0 : w.count >= 3 ? Math.floor(w.count * 0.4) : 0))
  let cur = score(st), best = cur, keep = structuredClone(st)
  for (let i = 0; i < +iters; i++) {
    const T = 6 * (1 - i / +iters) ** 2 + 0.05, save = { cut: [...st.cut], on: [...st.on] }
    const moves = rnd() < 0.5 ? 2 : 1
    for (let m = 0; m < moves; m++) { if (rnd() < 0.4) { const w = Math.floor(rnd() * waves.length); if (maxCut[w]) st.cut[w] = Math.floor(rnd() * (maxCut[w] + 1)) } else { const c = Math.floor(rnd() * cands.length); st.on[c] ^= 1 } }
    const s = score(st)
    if (s <= cur || rnd() < Math.exp((cur - s) / T)) { cur = s; if (s < best) { best = s; keep = structuredClone(st) } } else Object.assign(st, save)
  }
  console.log('best', best.toFixed(1)); show(keep)
  const js = keep.cut.flatMap((c, i) => c ? [`h.cut(${i},${c})`] : []).join(';') + '\n' + kinds.map((k, i) => { const ss = keep.on.flatMap((v, c) => v && cands[c].k === i ? [cands[c].s] : []); return ss.length ? `h.at([${ss}],h.${k[0]}(T,'${k[0] === 'rail' ? 'column' : 'line'}',1,1,${k.slice(1)}))` : '' }).filter(Boolean).join('\n')
  const type = { level8: 'toucan', level2: 'crow', level10: 'bat' }[level]
  fs.writeFileSync(S + `${level}-opt${rs}.js`, `const T='${type}'\n` + js); console.log(js)
}
if (process.env.DUMP) {
  const a = aliveOf({ cut: waves.map(() => 0), on: cands.map(() => 0) }), R = rides[+(process.env.RIDE ?? 0)]
  const real = JSON.parse(fs.readFileSync(`${S}r/${level}-base-h4-${R.r}/review.json`))
  const wv = (id) => { let i = 0; while (i + 1 < start.length && start[i + 1] <= id) i++; return `${i}.${id - start[i]}` }
  const [f, t] = process.env.DUMP.split('-').map(Number)
  const seenReal = new Set(), un = {}
  for (const s of real.timeline) for (const i of s.ids) if (i.startsWith('enemy-')) seenReal.add(+i.slice(6))
  for (let k = 0; k < R.t.length; k++) if (R.t[k] >= f && R.t[k] <= t) { const rr = real.timeline.find((s) => Math.abs(s.t - R.t[k]) < 0.05); console.log(R.t[k], 'unfired', R.near[k].filter((i) => a[i]).map(wv).join(' '), '| real', rr?.ids.map((i) => i.startsWith('enemy-') ? wv(+i.slice(6)) : i).join(' ')) }
}
