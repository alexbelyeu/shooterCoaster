import type { Material } from 'three'
import type { ChainLight } from '../../shared/chainLight.hot'
import { patchShader } from '../../shared/patchShader'

/** A long chain lights the lost city: lamps in the stone, a row in four with each milestone, its houses up out of the sand (`BuriedCity.tsx`) and gold on the sand's shaded slopes (`sandRipples.ts`). */
export const chainLight: ChainLight = { lit: { value: 0 }, at: [0, 1, 2, 3, 4] }

const STONE = 'varying vec3 vStone;\nvarying vec3 vFace;\n'

/** Lamplit doorways in `material`'s walls; `along`: GLSL for how far along the wall a point `vStone` of the stone facing `vFace` is. */
export function addLamps<T extends Material>(material: T, key: string, along: string, more = ''): T {
  return patchShader(material, key, { uCity: chainLight.lit }, {
    common: STONE,
    begin_vertex: 'vStone = position;\nvFace = normal;',
  }, {
    common: `${STONE}uniform float uCity;`,
    emissivemap_fragment: /* glsl */ `
${more}
{
  // One doorway to a cell of 16 by 24, in the stone's own units
  vec2 q = vec2(${along}, vStone.y) / vec2(16.0, 24.0);
  vec2 f = fract(q) - 0.5;
  float px = max(fwidth(q.x), fwidth(q.y));
  float door = step(abs(f.x), 0.2) * step(length(vec2(f.x, max(f.y, 0.0) * 1.5)), 0.2) * step(-0.3, f.y);
  float row = clamp(uCity - mod(floor(q.y), 4.0), 0.0, 1.0);
  totalEmissiveRadiance += vec3(1.0, 0.5, 0.1) * row * mix(door, 0.2, smoothstep(0.25, 0.6, px)) * step(abs(vFace.y), 0.5);
}`,
  })
}
