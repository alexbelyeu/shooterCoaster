import * as THREE from 'three'
import { smoothstep } from '@/utils/ease'

/** A light on the sky: a disc of radius 1 facing +z, `color` in the middle fading to black at its edge, for `ADDITIVE` blending with vertex colours. */
export function skyGlowDisc(color: string): THREE.BufferGeometry {
  const fan = new THREE.RingGeometry(0, 1, 32, 8)
  const { position } = fan.attributes
  const light = new THREE.BufferAttribute(new Float32Array(position.count * 3), 3)
  const c = new THREE.Color()
  for (let i = 0; i < position.count; i++) {
    c.set(color).multiplyScalar(1 - smoothstep(Math.hypot(position.getX(i), position.getY(i))))
    light.setXYZ(i, c.r, c.g, c.b)
  }
  fan.setAttribute('color', light)
  return fan
}
