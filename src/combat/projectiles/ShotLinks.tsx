import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameClockStep } from '@/core/gameClock'
import { LINK_S, shotLinks } from './shotLinks.hot'

const SEGMENTS = 7
/** Drawn over the targets it joins (`depthTest` off, and `transparent` so the sea is under it). Width as a share of its distance, so it reads as thick near and far. */
const WIDTH = 0.013
/** Above the bloom threshold. */
const GLOW = 1.8

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _mid = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _c = new THREE.Color()
const Z = new THREE.Vector3(0, 0, 1)

/** -0.5..0.5, ragged from one seed to the next. */
const ragged = (seed: number) => 0.5 * Math.sin(seed * 78.233)

/** The streamers, rope and arcs to the targets a world's gun takes with one shot (#2411): one draw call, none while no link is out. */
export default function ShotLinks() {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const [gameStep] = useState(gameClockStep)
  const geometry = useMemo(() => new THREE.BoxGeometry(), [])
  const material = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, transparent: true }), [])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  // Its colour buffer exists before the warm-up compiles it.
  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    mesh.setColorAt(0, _c.set('white'))
    mesh.count = 0
    mesh.visible = false
  }, [])

  useFrame(({ camera }) => {
    const mesh = meshRef.current
    if (!mesh) return
    const dt = gameStep()
    let n = 0
    for (let i = 0; i < shotLinks.length; i++) {
      const link = shotLinks[i]
      if (link.age >= LINK_S) continue
      const { from, to, weapon } = link
      const length = from.distanceTo(to)
      const bow = (weapon.shot?.bow ?? 0) * length
      const jag = (weapon.shot?.jag ?? 0) * length
      const fade = WIDTH * (1 - link.age / LINK_S)
      _a.copy(from)
      for (let k = 1; k <= SEGMENTS; k++) {
        const u = k / SEGMENTS
        _b.lerpVectors(from, to, u)
        _b.y += 4 * bow * u * (1 - u)
        if (k < SEGMENTS) {
          const seed = n + link.age * 30
          _b.x += ragged(seed) * jag
          _b.y += ragged(seed + 0.4) * jag
          _b.z += ragged(seed + 0.8) * jag
        }
        _s.subVectors(_b, _a)
        const step = _s.length()
        _q.setFromUnitVectors(Z, _s.normalize())
        _mid.addVectors(_a, _b).multiplyScalar(0.5)
        const width = fade * _mid.distanceTo(camera.position)
        mesh.setMatrixAt(n, _m.compose(_mid, _q, _s.set(width, width, step)))
        // Striped in the gun's two colours.
        const pale = weapon.tracerColor
        if (k % 2) _c.set(weapon.uiColor)
        else _c.setRGB(pale[0], pale[1], pale[2])
        mesh.setColorAt(n++, _c.multiplyScalar(GLOW))
        _a.copy(_b)
      }
      link.age += dt
    }
    mesh.count = n
    mesh.visible = n > 0
    if (n === 0) return
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} name="shot-links" renderOrder={10} args={[geometry, material, shotLinks.length * SEGMENTS]} frustumCulled={false} />
  )
}
