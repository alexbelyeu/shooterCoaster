import fs from 'node:fs'
import {data,sim,baseN,waves,waveOf} from './sim.mjs'
const S=process.argv[1].replace('/opt5.mjs','')
const cfg=[0,1].map(i=>JSON.parse(fs.readFileSync(`${S}/c${i}.json`)).reserves)
const res=JSON.parse(fs.readFileSync(S+'/res.json'))
const rN=res.reduce((a,r)=>a+(r[0]==='bot'?1:r[2]),0), fixedN=baseN-rN
// candidate windows, per device (0 desktop,1 phone), from harvest
const C=[]
for(const i of [0,1]){
  const sn=['','-phone'].map(p=>{const tl=JSON.parse(fs.readFileSync(`e2e-results/review/level7${p}-c${i}/review.json`)).timeline.filter(r=>r.t!==null);const m={},m2={};for(const r of tl)for(const [id,d,X,Y] of r.seen)if(id.startsWith('enemy-'))((m2[+id.slice(6)]??=[])[Math.round(r.t*10)]=[X,Y],(m[+id.slice(6)]??=new Float32Array(data[0].n+20))[Math.round(r.t*10)]=d);return [m,m2]})
  for(let j=res.length;j<cfg[i].length;j++){const id=baseN+(j-res.length);C.push({def:cfg[i][j],w:[sn[0][0][id],sn[1][0][id]],xy:[sn[0][1][id],sn[1][1][id]]})}
}
const ok=C.filter(c=>(c.w[0]||c.w[1])&&!(c.def[1]>=26&&c.def[1]<=35&&c.def[3]<450)&&!(c.def[1]>35))
console.log('cands',C.length,'seen on both',ok.length,'fixed',fixedN)
// reserves grouped as units: each res entry occupies ids
let id=fixedN;const resUnits=res.map(r=>{const n=r[0]==='bot'?1:r[2];const ids=[];for(let k=0;k<n;k++)ids.push(id++);return {def:r,ids}})
const late=resUnits.filter(u=>u.def[1]>=36);const fixedIds=[...Array(fixedN).keys(),...late.flatMap(u=>u.ids)]
const D=data.map((d,i)=>({...d,xy:{...d.xy},seen:{...d.seen}}))
ok.forEach((c,k)=>D.forEach((d,i)=>{d.xy['c'+k]=c.xy[i<2?0:1];if(c.w[i<2?0:1])d.seen['c'+k]=c.w[i<2?0:1]}))

const tags=process.argv[5].split(','), start=JSON.parse(fs.readFileSync(`${S}/${process.argv[6]}.json`)).reserves
const key=d=>JSON.stringify(d[0]==='bot'?d:[d[1],d[2],d[3],d[4],d[5]]), pool=new Map(ok.map((c,k)=>[key(c.def),k]))
const ridesOf=t=>['-hits4-seed99','-hits4','-phone-hits4-seed99','-phone-hits4'].map(x=>JSON.parse(fs.readFileSync(`e2e-results/review/level7${x}-${t}/review.json`)).timeline.filter(r=>r.t!==null))
let err=null
const idsOf=cs=>[...fixedIds,...cs.map(k=>'c'+k)]
function cost(cs,raw){
  const ids=idsOf(cs);let tot=0;const sh=[],g=[],cc=[],ls=[0,0]
  D.forEach((d,i)=>{const x=sim(d,ids,3.75,2);if(raw){cc.push(x.c);return}
    for(const er of err){const c=x.c.map((v,k)=>Math.max(0,v+er[i][k]));let thin=0,n=0,run=0,gg=0,near=0
    for(let k=0;k<=c.length;k++){if(k<c.length&&c[k]<.5){run++}else{if(run>=4)gg+=run>=6?3:1;else if(run===3)near++;run=0}
      if(k>=20&&k<c.length){n++;thin+=c[k]<1.5?1:c[k]<2.5?.15:0}}
    const s=thin/n,want=[.29,.28,.24,.27][i];tot+=(s+Math.max(0,s-want)*4+Math.max(gg-1,0)*.1+gg*.1+near*.05)/err.length;sh[i]=(sh[i]??0)+s/err.length;g[i]=(g[i]??0)+gg/err.length}
    if(i===1||i===3){const y=sim(d,ids,2.9,1,1);tot+=y.gaps.length*.03+y.share*.15+y.bun*(i===1?2:1);ls.push(+y.bun.toFixed(2))}
    if(i>=2)for(const sd of [[3,2],[2.85,1]]){const y=sim(d,ids,...sd);const t=[...y.kill].filter(([id,k])=>id!=='champion-0'&&d.seen[id][k]>=625).map(x=>x[1]).sort((a,b)=>a-b);let last=-99,nL=0;for(const q of t)if(q-last>=60){last=q;nL++}tot-=nL*.05;ls[i-2]+=nL/2}})
  return raw?cc:{tot,sh,g,ls}
}
const f=c=>'LS '+c.ls+' '+c.sh.map((s,i)=>s.toFixed(3)+'/'+c.g[i].toFixed(1)).join(' ')

const late2=new Set(late.map(u=>key(u.def)));const cs0=start.filter(d=>!late2.has(key(d))).map(d=>pool.get(key(d)));if(cs0.includes(undefined))throw 'missing '+key(start.filter(d=>!late2.has(key(d))&&!pool.has(key(d))))
err=tags.map(t=>{const R=ridesOf(t),c1=JSON.parse(fs.readFileSync(`${S}/${t}.json`)).reserves.filter(d=>!late2.has(key(d))).map(d=>pool.get(key(d)));const rc=cost(c1,true);return rc.map((c,i)=>c.map((v,k)=>(R[i][k]?.targets??v)-v))})
console.log('mean err',err.map(e=>e.map(v=>(v.reduce((a,b)=>a+b,0)/v.length).toFixed(2)+'~'+(v.reduce((a,b)=>a+Math.abs(b),0)/v.length).toFixed(2)).join(' ')).join(' | '));let cs=[...cs0],cur=cost(cs);console.log('start',f(cur),cur.tot.toFixed(3))
let seed=+process.argv[2];const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647
const ms=+process.argv[4]*1000,MOVE=+(process.argv[7]??.008);let best={...cur,cs},n=0;const t0=Date.now(),S0=new Set(cs0);const pen=c=>c.filter(k=>!S0.has(k)).length*MOVE
let ct=cur.tot;best.p=ct
while(Date.now()-t0<ms){n++;const c2=[...cs];c2[Math.floor(rnd()*c2.length)]=rnd()<.15?cs0[Math.floor(rnd()*cs0.length)]:Math.floor(rnd()*ok.length);if(new Set(c2).size<c2.length)continue
  const c=cost(c2),p=c.tot+pen(c2),T=.02*(1-(Date.now()-t0)/ms)+1e-4
  if(p<ct||rnd()<Math.exp((ct-p)/T)){cs=c2;ct=p;if(p<best.p)best={...c,cs:[...c2],p}}}
console.log(n,'best',f(best),best.tot.toFixed(3),'moved',best.cs.filter(k=>!S0.has(k)).length)
fs.writeFileSync(`${S}/${process.argv[8]}.json`,JSON.stringify({reserves:[...late.map(u=>u.def),...best.cs.map(k=>ok[k].def)].sort((a,b)=>a[1]-b[1])}))
