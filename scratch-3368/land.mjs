// land.mjs tag ride from to : first shootable time of each enemy, by index@sec
import fs from 'node:fs'
const S=new URL('.',import.meta.url).pathname,[t,r,a,b]=process.argv.slice(2);const d=JSON.parse(fs.readFileSync(`${S}out/${t}/${r}.json`));const w=[];d.waves.forEach(([c],i)=>{for(let k=0;k<c;k++)w.push(i)})
const seen=new Map(),last=new Map();for(const s of d.samples)for(const id of s.ids){if(!seen.has(id))seen.set(id,s.t);last.set(id,s.t)}
console.log(t,r,[...seen].filter(([,x])=>x>=+a&&x<+b).map(([id,x])=>{const i=w[+id.slice(6)];return `${i===undefined?id:i+'@'+d.waves[i][1]}:${x.toFixed(1)}-${last.get(id).toFixed(1)}`}).join(' '))
