import * as THREE from 'three'
import type { ColorRamp } from '../../shared/types'

export const COLOR_RAMP: ColorRamp = {
  stops: [
    [0, 0xc2a060],  // packed sand
    [0.3, 0xd4b36a],  // golden dunes
    [0.5, 0xdaaa50],  // deeper gold
    [0.7, 0xb85a3a],  // red rock
    [0.9, 0x8b4030],  // dark red mesa
    [1, 0x7a3528],  // mesa top
  ].map(([height, color]) => ({ height, color: new THREE.Color(color) })),
  cliffColor: new THREE.Color(0x7a4530),
}
