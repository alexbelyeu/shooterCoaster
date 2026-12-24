import * as THREE from 'three'
import type { BiomeTreeConfig, ColorRamp } from '../../shared/types'

/** The Ice Fortress's foot. */
export const FORTRESS_SITE = { x: 2200, z: -1200 } as const

export const COLOR_RAMP: ColorRamp = {
  // Pale blue ice, light blue, white snow, bright snow, blue-white, blue ice peaks
  stops: [0xc6dcec, 0xd6e4f0, 0xe0e8f0, 0xf0f4f8, 0xd0e0f0, 0xa0c0e0].map((color, i) => ({ height: i / 5, color: new THREE.Color(color) })),
  cliffColor: new THREE.Color(0xa09cc4),
}

export const TREES: BiomeTreeConfig = {
  types: [
    {
      trunkColor: '#5a4232',
      // hsl is sRGB: under ~35% lightness the canopies render near black next to the snow
      canopyColors: (rng) => `hsl(${rng.range(150, 170)}, ${rng.range(20, 32)}%, ${rng.range(36, 46)}%)`,
      canopyGeoFactory: () => new THREE.ConeGeometry(1, 1, 6),
      heightRange: [25, 70],
    },
  ],
  maxCount: 80,
  minRadius: 200,
  maxRadius: 4000,
  maxSlope: Math.PI / 6, // mountains: tight slope rejection
  fill: 0.35,
}
