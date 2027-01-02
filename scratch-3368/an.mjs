// node an.mjs <tag> <ride>... : per second: shootable range, first-seen by wave; then leftovers by wave
import fs from 'node:fs'
const S=new URL('.',import.meta.url).pathname,[tag,...rs]=process.argv.slice(2)
for(const r of rs){const d=JSON.parse(fs.readFileSync(`${S}out/${tag}/${r.replaceAll(':','_')}.json`))
const w=[];d.waves.forEach(([c],i)=>{for(let k=0;k<c;k++)w.push(i)})
const wid=id=>/^enemy-\d+$/.test(id)?w[+id.slice(6)]:id.replace(/-?\d+$/,'').slice(0,9)
const nm=i=>typeof i==='number'?`${i}@${d.waves[i][1]}`:i
const seen=new Map(),last=new Map();const rows=[]
for(const s of d.samples){if(s.bossStage==='active'&&!process.env.FULL)break;const n=Math.floor(s.t);rows[n]??={t:[],f:{}};rows[n].t.push(s.targets)
for(const id of s.ids)if(!seen.has(id)){seen.set(id,s.t);const k=nm(wid(id));rows[n].f[k]=(rows[n].f[k]??0)+1}
for(const a of s.all)last.set(a[0],[s.t,...a.slice(1)])}
console.log('##',tag,r)
console.log(rows.map((x,n)=>`${n}:${x.t.join('')&&x.t.map(v=>v>9?'+':v).join('')} ${Object.entries(x.f).map(([k,v])=>v+'x'+k).join(' ')}`).join('\n'))
const miss={};for(let i=0;i<w.length;i++){const id='enemy-'+i;if(!seen.has(id)&&last.has(id)){(miss[nm(w[i])]??=[]).push(last.get(id)[4])}}
console.log('never shootable:',Object.entries(miss).map(([k,v])=>`${v.length}x${k}(${[...new Set(v)]})`).join(' '))}
