import fs from 'node:fs'
const dirs=process.argv[2].split(','), from=+(process.argv[3]??0), to=+(process.argv[4]??41)
const rs=dirs.map(d=>JSON.parse(fs.readFileSync(`e2e-results/review/level7${d}/review.json`)).timeline)
for(let s=from;s<to;s++){console.log(String(s).padStart(2)+' '+rs.map(t=>t.filter(r=>r.t!==null&&Math.floor(r.t+1e-6)===s).map(r=>Math.min(9,r.targets)).join('').padEnd(10)).join(' ')+' '+rs.map(t=>t.find(r=>r.t>=s+.5)?.live).join(' '))}
