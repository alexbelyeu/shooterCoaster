function(L){const row=(at,count,ahead,side=0,up=40,sp=1,type="balloon")=>({type,count,formation:"line",formationSpread:sp,formationOrigin:{ahead,side,up,onLook:true},spawnDelay:at}); const e=L.find(l=>l.id==='level6').enemies; const d=(at,count,ahead,side,up)=>{const r=row(at,count,ahead,side,up,1.5,"dustBunny");r.scale=1.6;e.push(r)};
e[9].count=2;e[17].count=6;e[18].count=8;e[19].count=33;e[21].count=2;e[21].formationSpread=1;e[20].spawnDelay=22;e[24].count=5;e[46].spawnDelay=38;
e[3].formationOrigin={...e[3].formationOrigin,ahead:1350,side:-80,up:200}; e.splice(30,2)
d(1,1,900,0,120);d(2,1,900,0,120);d(7,2,800,0,160);d(13,2,700,-100,1);d(21,2,900,0,120);d(22,1,900,0,120);d(29,2,800,0,100);d(30,2,700,0,100);d(34,1,900,-250,160);d(35,1,900,-400,160)
}
