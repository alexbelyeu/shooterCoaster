import { useLayoutEffect, useMemo, useRef, useState } from 'react'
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
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _c = new THREE.Color()
const Z = new THREE.Vector3(0, 0, 1)

/** The streamers, rope and arcs to the targets a world's gun takes with one shot (#2411): one draw call, none while no link is out. */
export default function ShotLinks() {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const [gameStep] = useState(gameClockStep)
  const geometry = useMemo(() => new THREE.BoxGeometry().translate(0, 0, 0.5), [])
  const material = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, transparent: true }), [])

  // Its colour buffer exists before the warm-up compiles it.
  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    mesh.setColorAt(0, _c.set('white'))
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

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
      // A burst's streamers bow up; a chain's arc is ragged.
      const chain = weapon.shot?.kind === 'chain'
      const bow = chain ? 0 : 0.25 * length
      const jag = chain ? 0.12 * length : 0
      const fade = WIDTH * (1 - link.age / LINK_S)
      _a.copy(from)
      for (let k = 1; k <= SEGMENTS; k++) {
        const u = k / SEGMENTS
        _b.lerpVectors(from, to, u)
        // Off the straight line in the middle, none at the ends.
        const off = 4 * u * (1 - u)
        const seed = (n + link.age * 30) * 78
        _b.x += Math.sin(seed) * jag * off
        _b.y += (bow + Math.cos(seed * 2) * jag) * off
        _s.subVectors(_b, _a)
        const step = _s.length()
        _q.setFromUnitVectors(Z, _s.normalize())
        const width = fade * _a.distanceTo(camera.position)
        mesh.setMatrixAt(n, _m.compose(_a, _q, _s.set(width, width, step)))
        // Striped: every other length burns out to white.
        mesh.setColorAt(n++, _c.set(weapon.uiColor).multiplyScalar(k % 2 ? GLOW : 3 * GLOW))
        _a.copy(_b)
      }
      link.age += dt
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })

  return (
    <instancedMesh ref={meshRef} renderOrder={10} args={[geometry, material, shotLinks.length * SEGMENTS]} frustumCulled={false} />
  )
}
