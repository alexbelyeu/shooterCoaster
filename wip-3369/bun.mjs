import fs from 'node:fs'
export const halves = (T) => { const by = {}; let next = 0; for (const s of T) { if (s.t < next) continue; next = Math.floor(s.t * 2 + 1.0001) / 2; const k = Math.floor(s.t); by[k] = Math.max(by[k] ?? 0, s.bunch) } return Object.entries(by).filter(([, b]) => b >= 3).map(([t]) => +t) }
if (process.argv[1].endsWith('bun.mjs')) for (const f of process.argv.slice(2)) { const j = JSON.parse(fs.readFileSync(f)); const a = halves(j.timeline), e = halves(j.timeline.slice(3)); console.log(f.split('/').at(-2), a.length, e.length, a.join(',')) }
