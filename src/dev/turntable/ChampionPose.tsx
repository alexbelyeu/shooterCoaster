import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import { createFight, type Champion } from '@/levels/environments/shared/champion'
import { useChampionMaterial } from '@/levels/environments/shared/championMaterial'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { useUnlit } from '@/levels/environments/shared/useUnlit'
import { champion as balloonGiraffe } from '@/levels/environments/biomes/themePark/champion'
import { champion as sunScarab } from '@/levels/environments/biomes/desert/champion'
import { champion as anglerfish } from '@/levels/environments/biomes/ocean/champion'
import { champion as chalkBagRat } from '@/levels/environments/biomes/gym/champion'
import { champion as streetSweeper } from '@/levels/environments/biomes/city/champion'
import { champion as weathercock } from '@/levels/environments/biomes/sky/champion'
import { champion as thinIceWalrus } from '@/levels/environments/biomes/arctic/champion'
import { champion as golemKing } from '@/levels/environments/biomes/volcanic/champion'
import { champion as stoneFrog } from '@/levels/environments/biomes/jungle/champion'
import { champion as batMatriarch } from '@/levels/environments/biomes/mine/champion'
import { REST_TIME, type ChampionId } from './subjects'

const CHAMPIONS: Record<ChampionId, Champion> = { balloonGiraffe, sunScarab, anglerfish, thinIceWalrus, golemKing, chalkBagRat, stoneFrog, streetSweeper, weathercock, batMatriarch }
/** Game seconds between the strip's hits. */
const HIT_S = 0.3

/** A world's champion (#2648) on the turntable: whole at the rest pose, then hit through the motion strip. */
export function ChampionPose({ id }: { id: ChampionId }) {
  const champion = CHAMPIONS[id]
  const body = useRef<THREE.Group>(null)
  const parts = useMemo(() => champion.build(), [champion])
  useDispose(parts)
  const material = useChampionMaterial()
  const glow = useUnlit(true)
  const fight = useMemo(() => createFight(champion), [champion])
  const landed = useRef(0)
  useFrame(() => {
    if (!body.current) return
    const t = gameTime()
    fight.tick(Math.min(t, champion.seconds - 0.1))
    while (landed.current < Math.floor((t - REST_TIME) / HIT_S)) {
      landed.current++
      let i = 0
      while (i < champion.targets.length && !fight.takes(i)) i++
      if (i < champion.targets.length) fight.hit(i)
    }
    champion.pose(body.current, fight.state)
  })
  return (
    <group>
      <group ref={body}>
        {parts.map((geometry, i) => <mesh key={i} geometry={geometry} material={i === champion.glow ? glow : material} />)}
      </group>
    </group>
  )
}
