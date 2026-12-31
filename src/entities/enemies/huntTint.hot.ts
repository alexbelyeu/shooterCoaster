import type { Material, MeshStandardMaterial, Object3D } from 'three'
import { dangerBlink } from '@/combat/belay'

/** A hunting pest's glow (#3210): hot on the beat its climber's chevron turns amber, and still lit between beats. */
export const HUNT_GLOW = { beat: 0.9, rest: 0.45 }

export function huntGlow(time: number): number {
  return dangerBlink(time) ? HUNT_GLOW.beat : HUNT_GLOW.rest
}

/** Puts it in its hunting paint while it hunts, and back; a mesh in a third material (hit flash, stone) is left to put its own back. */
export function tintHunter(o: Object3D & { material?: Material | Material[] }, paints: MeshStandardMaterial[], hunting: boolean, time: number): void {
  paints[1].emissiveIntensity = huntGlow(time)
  if (paints.includes(o.material as MeshStandardMaterial)) o.material = paints[+hunting]
  for (let i = 0; i < o.children.length; i++) tintHunter(o.children[i], paints, hunting, time)
}
