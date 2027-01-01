import * as THREE from 'three'
import { valueNoiseGlsl } from '@/levels/environments/shared/noiseGlsl'
import { mergePainted, pose } from '@/levels/environments/shared/paintedParts'
import { createRng } from '@/utils/rng'
import { patchShader } from '../../shared/patchShader'
import { block } from './cloisterGeometry'
import { TEMPLE_SITE, TEMPLE_YAW } from './config'
import { RUIN_BURY, RUIN_DEPTH } from './jungleLayout'
import { JUNGLE_LEVEL_WALLS } from './jungleLevel'
import { buildTempleGeometry } from './templeGeometry'

/**
 * The standing ruin walls the temple spiders swarm on (`walls.ts` `RUINS`): each its wall's face, five stacks of stone
 * broken off at slightly different heights, never under the face's top margin the spiders crawl to. A wall stands `sink`
 * under the highest ground at its face (`walls.ts`), so each stack runs `RUIN_BURY` on down into the hillside.
 */
function ruinWalls(): THREE.BufferGeometry[] {
  const rng = createRng(8703)
  const stacks = 5
  return JUNGLE_LEVEL_WALLS.filter((wall) => wall.id.startsWith('ruin')).flatMap(({ origin, right, width, height }) => {
    const basis = pose([origin.x, origin.y, origin.z], [0, Math.atan2(-right.z, right.x), 0])
    const w = width / stacks
    return Array.from({ length: stacks }, (_, k) => {
      const top = height * (0.9 + 0.1 * rng())
      return block(w * (k + 0.5), -RUIN_DEPTH / 2, -RUIN_BURY, top, w + 2, RUIN_DEPTH).applyMatrix4(basis)
    })
  })
}

/** The temple and the ruins of its people, in the world, one geometry. */
export const masonryGeometry = (): THREE.BufferGeometry =>
  mergePainted([buildTempleGeometry().rotateY(TEMPLE_YAW).translate(TEMPLE_SITE.x, TEMPLE_SITE.y, TEMPLE_SITE.z), ...ruinWalls()])

// Its blocks (#3202), painted where the vertex colour is `MASONRY` (its red, linear: 0.39), so the cliff, the carvings and the
// leaves in the same mesh keep their own. `vStone` is (along the face, up from the temple's ground, how much paler a carving is): blocks 30 long, courses a
// quarter of a tier high, every other one half a block along, as the passage's are inside.
const STONE_PARS = 'varying vec3 vStone;'
const STONE_VERTEX = /* glsl */ `
  // A ceiling is as high all over, one course or one joint: its blocks lie on the plan, and what is
  // carved on it is paler, for no light but the ground's reaches it (#3239)
  vStone = normal.y < -0.5 ? vec3(position.xz, 1.5) : vec3(position.x * normal.z - position.z * normal.x, position.y - float(${TEMPLE_SITE.y}), 1.0);
`

const STONE_FRAGMENT = /* glsl */ `
  if (abs(diffuseColor.r - 0.39) < 0.05) {
    vec2 size = vec2(30.0, 13.0);
    vec2 at = vStone.xy / size;
    at.x += 0.5 * floor(at.y);
    vec2 gap = (0.5 - abs(fract(at) - 0.5)) * size;
    float blur = length(fwidth(vStone.xy));
    vec3 c = diffuseColor.rgb * (0.7 + 0.45 * hash(floor(at))) * (1.0 - smoothstep(0.4 + blur, 0.4, min(gap.x, gap.y)) / (1.4 + blur));
    // Moss where water runs down from each ledge, and roots
    c = mix(c, vec3(0.07, 0.13, 0.03), smoothstep(0.7, 1.4, 0.7 * fract(at.y / 4.0) + vnoise(vStone.xy / vec2(11.0, 45.0))));
    diffuseColor.rgb = mix(c, vec3(0.1, 0.06, 0.03), smoothstep(0.03, 0.02, abs(vnoise(vStone.xy / vec2(40.0, 90.0)) - 0.5)));
  } else diffuseColor.rgb *= vStone.z;
`

/** `base` with its masonry in mossed blocks. */
export function withBlocks(base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  return patchShader(base, 'sc-stone', {}, { common: STONE_PARS, begin_vertex: STONE_VERTEX }, { common: STONE_PARS + valueNoiseGlsl, color_fragment: STONE_FRAGMENT })
}
