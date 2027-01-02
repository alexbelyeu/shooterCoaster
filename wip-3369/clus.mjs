import fs from 'node:fs'
const [f, R] = [process.argv[2], +process.argv[3]]
const j = JSON.parse(fs.readFileSync(f)), m = []; j.waves.forEach((w, i) => { for (let k = 0; k < w.count; k++) m.push(w.count > 1 || i < 34 ? w.spawnDelay + 's#' + i : w.spawnDelay + ':' + Object.values(w.formationOrigin).slice(0, 3)) })
const nm = (i) => i.startsWith('enemy-') ? m[+i.slice(6)] : i
let last = -1
for (const s of j.timeline) { const k = Math.floor(s.t); if (s.bunch < 3 || k === last || Math.abs(s.t * 2 - Math.round(s.t * 2)) > 0.25) continue; last = k
  let best = []; for (const [, x, y] of s.near) { const c = s.near.filter((p) => Math.hypot(p[1] - x, p[2] - y) <= R); if (c.length > best.length) best = c }
  console.log(s.t, s.bunch, best.map((p) => nm(p[0])).join('  ')) }
