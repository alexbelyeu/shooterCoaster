/**
 * The Medusa's stone (#1395): shared uniforms that every patched material reads (the gym's walls, floor and holds, the
 * track's rails), so the stone spreads with her gaze with no new material per frame. Medusa.tsx sets them each frame of
 * her stare and puts them back to nothing when she goes; with reach 0 (every other level and moment) nothing is stone.
 */
import * as THREE from 'three'

/** `xyz` the world point the stone spreads from, `w` how far out from it everything is stone. */
export const PETRIFY = { value: new THREE.Vector4(0, 0, 0, 0) }
/** How far out from the same point the stone has cracked off again. */
export const PETRIFY_BREAK = { value: 0 }
/** 0..1: grey creeping in from the screen's edges (`ColourGradeEffect`) while the stone holds the rider. */
export const PETRIFY_EDGE = new THREE.Uniform(0)

/** Puts the stone back to nothing. */
export function clearPetrify(): void {
  PETRIFY.value.set(0, 0, 0, 0)
  PETRIFY_BREAK.value = 0
  PETRIFY_EDGE.value = 0
}
