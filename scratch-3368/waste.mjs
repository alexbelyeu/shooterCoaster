import fs from 'node:fs'
const S=new URL('.',import.meta.url).pathname,[tag,l]=process.argv.slice(2)
const T={},rs=fs.readdirSync(`${S}out/${tag}`).filter(f=>f.startsWith(l+'_'))
let W
for(const r of rs){const d=JSON.parse(fs.readFileSync(`${S}out/${tag}/${r}`));W=d.waves;const w=[];W.forEach(([c],i)=>{for(let k=0;k<c;k++)w.push(i)})
const seen=new Set();for(const s of d.samples)for(const id of s.ids)seen.add(id)
w.forEach((i,n)=>{if(!seen.has('enemy-'+n)&&d.samples.some(s=>s.all.some(a=>a[0]==='enemy-'+n))){(T[i]??={})[r]=((T[i]??={})[r]??0)+1}})}
console.log(rs.map(r=>r.slice(2,-5)).join(' | '))
for(const i in T)console.log(`${i}@${W[i][1]} ${W[i][2]} of ${W[i][0]}: ${rs.map(r=>T[i][r]??0).join(' ')}`)
