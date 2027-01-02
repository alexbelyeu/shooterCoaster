// node q.mjs <level> a-b [p|d] : candidates best seen in the window, tenths a ride (phone / desktop)
import fs from 'node:fs'
const [level, ...ws] = process.argv.slice(2); const S = new URL('.', import.meta.url).pathname
const { kinds, cands } = JSON.parse(fs.readFileSync(S + `scan-${level}.json`))
const R = ['d99','d1337','p99','p1337','d7','p7','d42','p42'].map((r) => { const j = JSON.parse(fs.readFileSync(`${S}r/scan-${level}-${r}/review.json`)); return { r, T: j.timeline, n0: j.waves.slice(0, -cands.length).reduce((n, w) => n + w.count, 0) } })
for (const w of ws) { const [a, b] = w.split('-').map(Number); const n = cands.map(() => ({ d: 0, p: 0 }))
  for (const { r, T, n0 } of R) for (const s of T) if (s.t >= a && s.t < b) for (const i of s.ids) { const k = i.startsWith('enemy-') ? +i.slice(6) - n0 : -1; if (k >= 0 && n[k]) n[k][r[0]]++ }
  console.log(w, n.map((x, i) => [Math.min(x.p, x.d) * 2 + x.p + x.d, i, x]).sort((x, y) => y[0] - x[0]).slice(0, 9).map(([, i, x]) => `${cands[i].s}s ${kinds[cands[i].k].join(',')} p${(x.p / 4).toFixed(0)} d${(x.d / 4).toFixed(0)}`).join(' | ')) }
