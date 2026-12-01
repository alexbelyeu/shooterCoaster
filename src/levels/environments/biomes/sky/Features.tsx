import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import type { BiomeFeaturesProps } from '@/levels/environments/shared/types'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { createWaterfallMaterial } from '@/levels/environments/shared/waterfall'
import { CLOUD_TIME } from './cloudSea'
import { AIRSHIP, HARBOUR, MAST } from './config'
import { airshipGeometry, fallGeometry, harbourGeometry, islandGeometry, lampGeometry } from './skyGeometry'
import { skyLayout } from './skyLayout'

/** The airship's sway at its mooring: radians of yaw and units of bob, and how fast (radians a game second). */
const MOORING = { yaw: 0.12, bob: 6, rate: 0.35 } as const

/**
 * Sky Harbour's landmarks (#1172): the floating islands (one draw), their loose rocks (one), the waterfalls pouring off
 * their edges into the cloud sea (one), Harbour Island's lighthouse and mooring mast (one), the lamp (one) and the
 * airship swaying at the mast (one); and the cloud sea's drift (`CLOUD_TIME`).
 */
export default function SkyFeatures({ track }: BiomeFeaturesProps) {
  const layout = useMemo(() => skyLayout(track), [track])
  const assets = useMemo(() => ({
    island: islandGeometry(),
    rock: new THREE.DodecahedronGeometry(1, 0),
    fall: fallGeometry(),
    harbour: harbourGeometry(),
    lamp: lampGeometry(),
    airship: airshipGeometry(),
    propMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true }),
    rockMat: new THREE.MeshStandardMaterial({ color: 0x9a7f6e, roughness: 0.9, flatShading: true }),
    lampMat: new THREE.MeshBasicMaterial({ color: 0xfff1c0, toneMapped: false }),
    fallMat: createWaterfallMaterial({ deep: [0.62, 0.78, 0.88], foam: [1, 1, 1], streaks: 12, spray: true }),
  }), [])
  useEffect(() => () => {
    for (const a of Object.values(assets)) a.dispose()
  }, [assets])

  const islands = useMemo(() => layout.islands.map((i) => yawScaleMatrix({ x: i.x, y: i.top, z: i.z }, i.yaw, i.radius)), [layout])
  const rocks = useMemo(() => layout.rocks.map((r) => yawScaleMatrix(r, r.yaw, r.size)), [layout])
  const falls = useMemo(() => layout.falls.map((f) => new THREE.Matrix4().compose(
    new THREE.Vector3(f.x, f.top, f.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.yaw),
    new THREE.Vector3(f.width, f.length, 1),
  )), [layout])

  const airshipRef = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const t = gameTime()
    CLOUD_TIME.value = t
    assets.fallMat.uniforms.uTime.value = t
    const ship = airshipRef.current
    if (ship) {
      ship.rotation.y = AIRSHIP.yaw + Math.sin(t * MOORING.rate) * MOORING.yaw
      ship.position.y = HARBOUR.top + MAST.height - AIRSHIP.radius * 0.2 + Math.sin(t * MOORING.rate * 1.7) * MOORING.bob
    }
  })

  return (
    <>
      <StaticInstances matrices={islands} geometry={assets.island} material={assets.propMat} />
      <StaticInstances matrices={rocks} geometry={assets.rock} material={assets.rockMat} />
      <StaticInstances matrices={falls} geometry={assets.fall} material={assets.fallMat} />
      <mesh geometry={assets.harbour} material={assets.propMat} />
      <mesh geometry={assets.lamp} material={assets.lampMat} />
      <mesh
        ref={airshipRef}
        geometry={assets.airship}
        material={assets.propMat}
        position={[MAST.x, HARBOUR.top + MAST.height, MAST.z]}
        rotation={[0, AIRSHIP.yaw, 0]}
      />
    </>
  )
}
