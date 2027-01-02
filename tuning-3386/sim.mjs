import fs from 'node:fs'
import { level7 } from './l7lib.mjs'
const R='@REPO@/e2e-results/review/level7'
export const SETS=['-seed99','','-phone-seed99','-phone']
export const waves=level7.enemies; const waveOf=[];waves.forEach((w,i)=>{for(let k=0;k<w.count+(w.repairCrew??0);k++)waveOf.push(i)})
export {waveOf}
export const BASE_WAVES=waves.length
export const baseN=waveOf.length
export const data=SETS.map(s=>{
  const tl=JSON.parse(fs.readFileSync(`${R}${s}${s.includes('99')?'-lib':'-c0'}/review.json`)).timeline.filter(r=>r.t!==null)
  const n=Math.round(tl.at(-1).t*10)+1, seen={}, xy={}
  for(const r of tl){const k=Math.round(r.t*10);for(const [id,d,x,y] of r.seen??[]){const key=id.startsWith('enemy-')?+id.slice(6):id;(xy[key]??=[])[k]=[x,y];(seen[key]??=new Float32Array(n).fill(0))[k]=d}}
  const tell=tl.findIndex(r=>r.bossTell||r.bossStage==='active')
  return {xy,seen,n,tell:tell<0?n:Math.round(tl[tell].t*10)}
})
// active: iterable of ids
export function sim(d,ids,rate=4,start=2,wantB=0){
  const left=new Map();const items=[]
  for(const id of ids)if(d.seen[id])items.push([id,d.seen[id]])
  if(d.seen['champion-0'])items.push(['champion-0',d.seen['champion-0']])
  for(const [id] of items)left.set(id,id==='champion-0'?5:1)
  let acc=-start;const c=[],kill=new Map();let thin=0,tot=0
  for(let k=0;k<d.tell;k++){
    const vis=items.filter(([id,w])=>left.get(id)>0&&w[k]>0)
    acc+=(k>=46&&k<58?0.33:1)*rate/10;let due=Math.max(0,Math.floor(acc+1e-9));acc-=due
    if(k>=1&&vis.length){vis.sort((a,b)=>a[1][k]-b[1][k]);for(const [id] of vis.slice(0,due)){left.set(id,left.get(id)-1);if(!left.get(id)){kill.set(id,k)}}}
    const now=vis.filter(([id])=>left.get(id)>0).length
    c.push(now); if(k>=20){tot++;if(now<=1)thin++}
  }
  
  // bunching: most within ~one aim circle, per second, p90
  let bun=0;if(wantB){const secs=[];for(let k=0;k<d.tell;k+=2){const pts=[];for(const [id,w] of items)if(w[k]>0&&!(kill.get(id)<=k)&&d.xy[id]?.[k])pts.push(d.xy[id][k]);let m=0;for(const p of pts){let c=0;for(const q of pts)if((p[0]-q[0])**2+(p[1]-q[1])**2<56*56)c++;if(c>m)m=c}const s=Math.floor(k/10);secs[s]=Math.max(secs[s]??0,m)}bun=secs.reduce((a,v)=>a+Math.max(0,v-3),0)/secs.length}
  const gaps=[];let st=null;for(let k=0;k<=c.length;k++){if(k<c.length&&c[k]===0)st??=k;else{if(st!==null&&k-st>=4)gaps.push([st/10,k/10]);st=null}}
  return {bun,c,kill,share:thin/tot,gaps,thin,tot}
}
export const str=c=>{const o=[];for(let s=0;s*10<c.length;s++)o.push(c.slice(s*10,s*10+10).map(x=>Math.min(9,x)).join(''));return o}
