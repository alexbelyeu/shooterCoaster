import { Matrix4, Quaternion, Vector3, type Vector3Like } from 'three'

/** Stands a figure on a wall, its +y up it and its +z out along the wall's normal (`side` 1) or into the wall (-1). */
export function wallTurn({ right, up }: { right: Vector3Like; up: Vector3Like }, normal: Vector3Like, side: 1 | -1): Quaternion {
  const along = (v: Vector3Like, k: number) => new Vector3().copy(v).multiplyScalar(k)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(along(right, side), along(up, 1), along(normal, side)))
}
