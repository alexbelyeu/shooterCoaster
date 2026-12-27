import * as THREE from 'three'
import { mergePainted, painted, type Paint } from '@/levels/environments/shared/paintedParts'

/**
 * One piece of a ride car: shape, colour, middle, half sizes and turn, in the car's frame at track scale 1: the rider looks
 * along -z and y = 0 at `CAR_TOP_DEPTH` is the highest the car may reach. One off the middle line gets its mirror image too.
 */
export type CarPart = readonly [
  shape: keyof typeof SHAPES,
  color: Paint,
  at: readonly [x: number, y: number, z: number],
  size: readonly [x: number, y: number, z: number],
  turn?: readonly [x: number, y: number, z: number],
]

/** The front of the car a world's riders sit in (`World.car`). A colour over 1 glows by what is over. */
export type CarLivery = readonly CarPart[]

/** How far ahead of the eye the car's highest point stands, per unit of `trackScale`. */
export const CAR_TOP_DEPTH = 6

const SHAPES = {
  box: () => new THREE.BoxGeometry(2, 2, 2),
  ball: () => new THREE.SphereGeometry(1, 14, 8),
  cone: () => new THREE.ConeGeometry(1, 2, 7),
  tube: () => new THREE.CylinderGeometry(1, 1, 2, 8),
  /** The upper half of a hoop, open downward. */
  hoop: () => new THREE.TorusGeometry(1, 0.06, 5, 12, Math.PI),
  /** A thick ring: a lifebelt, a coil of rope. */
  ring: () => new THREE.TorusGeometry(1, 0.28, 6, 16),
}

/** One piece built, or its mirror image across the middle line (`side` -1). */
export const carPart = ([shape, color, [x, y, z], [w, h, d], [pitch, yaw, roll] = [0, 0, 0]]: CarPart, side = 1): THREE.BufferGeometry =>
  painted(SHAPES[shape](), color, [side * x, y, z], [pitch, side * yaw, side * roll], [w, h, d])

export function buildRideCar(livery: CarLivery): THREE.BufferGeometry {
  return mergePainted(livery.flatMap((part) => (part[2][0] === 0 ? [1] : [1, -1]).map((side) => carPart(part, side))))
}

/** Lit like the world, with a floor of its own colour so it still reads in a tunnel or the mine. */
export function createRideCarMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      'totalEmissiveRadiance += vColor * 0.1 + max(vColor - 1.0, 0.0);',
    )
  }
  return material
}
