import * as THREE from 'three'
import { mergePainted, painted } from '../../shared/paintedParts'
import { ROCK } from './wake'

/** The arch over the valley between the camelbacks and its reef (#2569), in the shards' material: the reef's top (34) stands over the full lake (`OVERFLOW.high`), under the rails (40). */
export const lavaArch = (): THREE.BufferGeometry[] => [
  painted(new THREE.TorusGeometry(210, 48, 5, 9, Math.PI), ROCK, [-200, 0, 300], [0, Math.PI / 2, 0], [1, 1.5, 1.6]),
  painted(new THREE.DodecahedronGeometry(1, 3), ROCK, [-200, 20, 300], [0, 0, 0], [250, 14, 130]),
]

/** The falls, for the rivers' material: a strip's length is one unit of `uv.y`, not in strip widths, so the crust runs down them in streaks. */
export const archFalls = (): THREE.BufferGeometry =>
  mergePainted([215, 385].map((z) => new THREE.PlaneGeometry(90, 290).rotateY(Math.PI / 2).translate(-200, 170, z)))
