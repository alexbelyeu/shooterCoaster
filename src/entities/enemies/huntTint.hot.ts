import type { Material, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { dangerBlink } from '@/combat/belay'

/** A hunting pest's glow (#3210): hot on the beat its climber's chevron turns amber, and still lit between beats. */
export const HUNT_GLOW = { beat: 0.9, rest: 0.45 }

export function huntGlow(time: number): number {
  return dangerBlink(time) ? HUNT_GLOW.beat : HUNT_GLOW.rest
}

/** Swaps `own` for `hunt` while it hunts, and back; a mesh in a third material (hit flash, stone) is left to put its own back. */
export function tintHunter(o: Object3D, own: Material, hunt: MeshStandardMaterial, hunting: boolean, time: number): void {
  if (hunting) hunt.emissiveIntensity = huntGlow(time)
  const from = hunting ? own : hunt
  const mesh = o as Mesh
  if (mesh.isMesh && mesh.material === from) mesh.material = hunting ? hunt : own
  for (let i = 0; i < o.children.length; i++) tintHunter(o.children[i], own, hunt, hunting, time)
}
