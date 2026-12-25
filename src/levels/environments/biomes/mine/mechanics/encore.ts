import * as THREE from 'three'
import { encoreMechanic } from '../../../shared/Encore'
import { mergePainted, painted } from '../../../shared/paintedParts'

const gem = (color: string, x: number, y: number, size: number) => painted(new THREE.OctahedronGeometry(1), color, [x, y, 0], [0, 0, -x], [size * 0.6, size, size * 0.6])

/** What the Wyrm had swallowed (#2686): gold nuggets with a crystal in them, then the miners' motherlode. */
export const mechanic = encoreMechanic({
  label: 'Grab the Gold!',
  prize: () => mergePainted([painted(new THREE.IcosahedronGeometry(0.8), '#ffc21a', [0, -0.2, 0]), gem('#6ff0ff', 0.2, 0.4, 0.7)]),
  last: () => mergePainted([
    painted(new THREE.DodecahedronGeometry(0.75), '#ffc21a', [0, -0.4, 0]),
    gem('#6ff0ff', 0, 0.4, 0.95), gem('#d08aff', 0.6, 0.1, 0.7), gem('#d08aff', -0.6, 0.1, 0.7),
  ]),
})
