p='src/testing/hooks/sight.ts'; s=open(p).read()
s=s.replace("export function readSight(): E2ESight {","""import { getAllLevels as __gal } from '@/levels/LevelRegistry'
;(window as any).__levels = () => __gal()
;(window as any).__all = () => []
export function readSight(): E2ESight {""",1)
open(p,'w').write(s)
