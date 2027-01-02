import fs from 'node:fs'
const S=new URL('.',import.meta.url).pathname;const [tag,l]=process.argv.slice(2)
for(const s of ['d_99_4','d_1337_4','p_99_4','p_1337_4']){const f=`${S}out/${tag}/${l}_${s}.json`;if(!fs.existsSync(f))continue;const d=JSON.parse(fs.readFileSync(f)).samples;const tell=d.find(x=>x.bossTell).t;const b=[];for(let i=2;i<tell;i+=2)b.push(String(d.filter(x=>x.t>=i&&x.t<Math.min(tell,i+2)&&x.targets<2).length).padStart(2));console.log(s.padEnd(9),b.map((v,i)=>`${i*2+2}:${v}`).join(' '))}
