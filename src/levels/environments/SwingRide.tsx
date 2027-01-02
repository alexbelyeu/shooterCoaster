import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergePainted, painted, paintedAt, pose } from './shared/paintedParts'
import { setLampGlow } from './shared/lampGlow'
import { useDispose } from './shared/useDispose'
import { levelSeconds } from '@/core/gameClock'
import { feedbackSeconds } from '@/testing/e2eState'

export const SWING_RAD_S = 0.9
const SWING_TILT = 0.62
const SWING_CHAIRS = 16
export const SWING_TOP = 26
const CHAIN = 12
const RIM = 11
const CHAIR_COLORS = ['#ff4444', '#ffaa00', '#4488ff', '#44cc44', '#ff44ff', '#ffffff']

export function buildSwingBase(): THREE.BufferGeometry {
  return mergePainted([
    painted(new THREE.CylinderGeometry(15, 16, 1.6, 16), '#d8d4cc', [0, 0.8, 0]),
    painted(new THREE.CylinderGeometry(1.4, 2, SWING_TOP, 8, 1, true), '#c8c4bc', [0, SWING_TOP / 2, 0]),
  ])
}

export function buildSwingTop(): THREE.BufferGeometry {
  const parts = [
    painted(new THREE.ConeGeometry(14, 6, 16), '#ff44ff', [0, SWING_TOP + 3, 0]),
    painted(new THREE.CylinderGeometry(14, 14, 1.4, 16, 1, true), '#ffd23f', [0, SWING_TOP - 0.3, 0]),
  ]
  const m = new THREE.Matrix4()
  const local = new THREE.Matrix4()
  for (let i = 0; i < SWING_CHAIRS; i++) {
    const a = (i / SWING_CHAIRS) * Math.PI * 2
    m.copy(pose([0, SWING_TOP - 0.8, 0], [0, a, 0])).multiply(pose([RIM, 0, 0], [0, 0, SWING_TILT]))
    local.copy(m).multiply(pose([0, -CHAIN / 2, 0]))
    parts.push(paintedAt(new THREE.BoxGeometry(0.25, CHAIN, 0.25), '#8a8a90', local))
    local.copy(m).multiply(pose([0, -CHAIN, 0], [0, 0, -SWING_TILT]))
    parts.push(paintedAt(new THREE.BoxGeometry(2.4, 0.7, 2.2), CHAIR_COLORS[i % CHAIR_COLORS.length], local))
    local.copy(m).multiply(pose([0, -CHAIN + 1.1, 0]))
    parts.push(paintedAt(new THREE.IcosahedronGeometry(0.7, 0), '#f0c8a0', local))
  }
  return mergePainted(parts)
}

/** What the park hands every ride it places; a spinning ride's `radius` is fixed by its geometry. */
interface SpinningRideProps {
  position: [number, number, number]
  radius?: number
  lampGlow?: number
  /** How big the park builds it (its group is scaled, not this): one n times the size turns √n slower, as a longer pendulum does. */
  scale?: number
}

/**
 * A ride that turns on a still base, two draw calls: its component, from what builds its two merged, painted parts and its spin (radians a second);
 * `flatShading` off keeps the parts' own normals; `heightAt`, how high the top rides at a level second, for one that also falls (#2567); `glowAt`, how lit it is by night, 0 … 1, for one whose lamps come on during the ride (#3240).
 */
export function spinningRide(
  buildBase: () => THREE.BufferGeometry,
  buildTop: () => THREE.BufferGeometry,
  spin: number,
  flatShading = true,
  heightAt?: (seconds: number) => number,
  glowAt?: (seconds: number) => number,
) {
  return function SpinningRide({ position, lampGlow = 0, scale = 1 }: SpinningRideProps) {
    const assets = useMemo(
      () => ({
        base: buildBase(),
        top: buildTop(),
        material: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading }),
      }),
      [],
    )
    useDispose(assets)
    useEffect(() => setLampGlow(assets.material, 0.3 * lampGlow), [assets, lampGlow])
    const topRef = useRef<THREE.Mesh>(null)
    useFrame((_, delta) => {
      const top = topRef.current
      if (!top) return
      top.rotation.y += (spin / Math.sqrt(scale)) * Math.min(feedbackSeconds(delta), 0.1)
      if (heightAt) top.position.y = heightAt(levelSeconds())
      if (glowAt && lampGlow > 0) {
        const lit = lampGlow * glowAt(levelSeconds())
        setLampGlow(assets.material, 0.7 * lit)
        // Emissive alone washes the painted stripes out.
        assets.material.color.setRGB(1 + 4 * lit, 1 + 3 * lit, 1 + 1.8 * lit)
      }
    })
    return (
      <group position={position}>
        <mesh geometry={assets.base} material={assets.material} />
        <mesh ref={topRef} geometry={assets.top} material={assets.material} />
      </group>
    )
  }
}

/** A chair swing ride (the title park's, #454; level 1's midway, #1206, and its giant one over the rails, #2466): a static mast and one spinning top. */
export default spinningRide(buildSwingBase, buildSwingTop, SWING_RAD_S)
