# exact shares: sh.sh tag level
node -e "
const fs=require('fs');import('$PWD/scripts/thinSpells.mjs').then(m=>{const o=[];for(const s of ['d_99_4','d_1337_4','p_99_4','p_1337_4']){const g=t=>{const d=JSON.parse(fs.readFileSync('$S/out/'+t+'/$2_'+s+'.json')).samples,tell=d.findIndex(x=>x.bossTell),r=d.slice(0,tell).filter(x=>x.t>=2);return 100*r.filter(x=>x.targets<2).length/r.length};const a=g('base'),b=g('$1');o.push(s+' '+b.toFixed(1)+(b<=a*.75?' ok':' NEED '+(a*.75).toFixed(1)))}console.log('$1',o.join(' | '))})"
