import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CITY_FLOOR, TOWERS } from '../../SunkenCity'
import { ADDITIVE } from '../../shared/lampGlow'
import { alongMatrix, mergePainted, vec } from '../../shared/paintedParts'
import { useDispose } from '../../shared/useDispose'
import { SUNKEN_CITY_POSITION } from './config'
import { cityLit } from './cityLights'
import { rogueWaveNow } from './rogueWave.hot'

/** Each shaft is these shares of its girth one inside the other, their light adding up to a bright core with soft edges. */
const LAYERS = [1, 0.72, 0.42]
const GOLD = new THREE.Color('#ffb84a').multiplyScalar(0.16)
/** Long enough to leave the top of an upright phone's frame from the camelback. */
const REACH = 1700
/** How far a shaft leans out from the city's middle, against its climb. */
const LEAN = 0.22

/** A shaft of light up from each tower, fanned out, fading to nothing at its far end. */
function createShaftsGeometry(): THREE.BufferGeometry {
  const colour = new THREE.Color()
  return mergePainted(TOWERS.flatMap(([x, z, height, girth]) => {
    const top = vec({ x, y: height + CITY_FLOOR, z })
    const lean = vec({ x, y: 0, z }).setLength(LEAN).setY(1)
    const place = alongMatrix(top, lean.multiplyScalar(REACH).add(top))
    return LAYERS.map((share) => {
      const shaft = new THREE.CylinderGeometry(40 * girth * share, 10 * girth * share, REACH, 12, 6, true)
      const { position } = shaft.attributes
      const colours = new Float32Array(position.count * 3)
      for (let i = 0; i < position.count; i++) colour.copy(GOLD).multiplyScalar((0.5 - position.getY(i) / REACH) ** 1.6).toArray(colours, i * 3)
      shaft.setAttribute('color', new THREE.BufferAttribute(colours, 3))
      return shaft.applyMatrix4(place)
    })
  }))
}

/** By night the Sunken City wakes as the Rogue Wave breaks (#3189): its towers throw gold light up the empty sky ahead. */
export default function CityLights() {
  const mesh = useRef<THREE.Mesh>(null)
  const geometry = useMemo(createShaftsGeometry, [])
  const material = useMemo(() => new THREE.MeshBasicMaterial({ ...ADDITIVE, vertexColors: true, fog: false }), [])
  useDispose(geometry, material)

  useFrame(() => {
    if (!mesh.current) return
    const lit = cityLit(rogueWaveNow.shape.tau)
    mesh.current.visible = lit > 0
    mesh.current.scale.setScalar(lit)
  })

  return <mesh ref={mesh} position={SUNKEN_CITY_POSITION} geometry={geometry} material={material} visible={false} />
}
