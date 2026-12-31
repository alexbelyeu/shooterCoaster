import { useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { HeightFunction } from '@/utils/terrainNoise'
import { cloisterBays, cloisterGate, eyesLit, STANDS_FROM } from './cloister'
import { cloisterEyes, cloisterGeometry, EYE_PAIR_VERTICES } from './cloisterGeometry'
import { useDispose } from '../../shared/useDispose'
import { withBlocks } from './templeStone'

/** The Guardian's cloister (`cloister.ts`, #2951): its stone, and his eyes alight one pair after another as the car comes. */
export default function Cloister({ track, groundFn }: { track: ArcTable; groundFn: HeightFunction }) {
  const a = useMemo(() => {
    const gate = cloisterGate(track, groundFn)
    const bays = cloisterBays(track, groundFn)
    return {
      stone: cloisterGeometry(gate, bays),
      stoneMat: withBlocks(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, flatShading: true })),
      eyes: cloisterEyes(gate, bays),
      eyeMat: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    }
  }, [track, groundFn])
  useDispose(a)
  const [stands, setStands] = useState(false)
  useFrame(() => {
    const ridden = distanceAtT(track, rideProgress())
    a.eyes.setDrawRange(0, EYE_PAIR_VERTICES * eyesLit(ridden))
    const now = ridden > STANDS_FROM
    if (now !== stands) setStands(now)
  })
  return (
    <>
      {stands && <mesh geometry={a.stone} material={a.stoneMat} />}
      <mesh geometry={a.eyes} material={a.eyeMat} />
    </>
  )
}
