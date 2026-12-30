import * as THREE from 'three'
import { geometryOf } from '@/levels/environments/shared/paintedParts'
import type { Vec3 } from '@/utils/vec3'

/** The ice's glow, blue as the light in a glacier. */
export const VEIN = new THREE.Color(0.25, 0.62, 1.0)
const UNLIT = [0, 0, 0, 0]

/** Flat-faceted triangles with a colour and an `aEmissive` glow per vertex. */
export function facetBuffer() {
  const position: number[] = []
  const color: number[] = []
  const aEmissive: number[] = []
  const tri = (corners: readonly Vec3[], colour: THREE.Color, glow: THREE.Color, e: readonly number[]) =>
    corners.forEach((p, k) => {
      position.push(p.x, p.y, p.z)
      color.push(colour.r, colour.g, colour.b)
      aEmissive.push(glow.r * e[k], glow.g * e[k], glow.b * e[k])
    })
  return {
    quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, colour: THREE.Color, glow = VEIN, e = UNLIT) {
      tri([a, b, c], colour, glow, e)
      tri([a, c, d], colour, glow, [e[0], e[2], e[3]])
    },
    build() {
      const geometry = geometryOf({ position, color, aEmissive })
      geometry.computeVertexNormals()
      return geometry
    },
  }
}

export type FacetBuffer = ReturnType<typeof facetBuffer>
