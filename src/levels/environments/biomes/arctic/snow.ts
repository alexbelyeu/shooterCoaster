import type * as THREE from 'three'
import type { ChainLight } from '../../shared/chainLight.hot'
import { patchShader } from '../../shared/patchShader'

/** A long chain brings a rose alpenglow: down from the peaks with each milestone, brightest on the faces turned to the sun, and in the crystals. */
export const chainLight: ChainLight = { lit: { value: 0 }, at: [0, 1, 2, 3, 4] }

/**
 * Snow in the low sun (#2468): the biome's lights alone leave flat ground navy, because the sun grazes it and the fill is dim.
 * The snow scatters the sky's fill itself: bright where a face turns to the sun, violet where it turns away, the aurora's
 * green on level crests, and wind-cut drift lines that show the ground's speed. Its steep faces are bedded ice (#2905). Off the hemisphere light, and
 * faster than it, so the cave and a Night Ride stay dark.
 */
const snowHead = /* glsl */ `
  uniform float uLit;
  vec3 snowLight(vec3 n, vec3 toEye, inout vec3 tint) {
    float up = (vec4(n, 0.0) * viewMatrix).y;
    vec3 at = cameraPosition - (vec4(toEye, 0.0) * viewMatrix).xyz;
    // Along and across the wind (SnowDrifts' WIND_YAW)
    vec2 q = mat2(0.76, 0.64, -0.64, 0.76) * at.xz;
    float drift = q.y / 34.0 + sin(q.x * 0.011) + 0.6 * sin(q.x * 0.027 + q.y * 0.019);
    // A long windward rise to a crest, then a short lee; gone once a drift is a few pixels wide.
    float ridge = fract(drift);
    ridge = (ridge * smoothstep(1.0, 0.86, ridge) - 0.45) * smoothstep(0.35, 0.1, fwidth(drift)) * smoothstep(0.6, 0.95, up);
    // Steep ice: beds of old snow, each a dark seam under a white ledge, split by cracks; gone before they shimmer.
    float bed = at.y / 17.0 + sin(q.x * 0.011);
    float cut = fract(bed);
    float seam = max(smoothstep(0.3, 1.0, cut), smoothstep(0.05, 0.0, abs(fract(q.y / 34.0 + sin(bed - cut)) - 0.5)));
    tint *= 1.0 - (seam * vec3(0.6, 0.45, 0.2) - 0.45 * smoothstep(0.2, 0.1, cut)) * smoothstep(0.6, 0.1, fwidth(bed)) * smoothstep(1.0, 0.86, up);
    float sun = dot(n, directionalLights[0].direction);
    float lit = clamp(0.38 + 0.8 * sun + 0.4 * ridge, 0.0, 1.0);
    float glow = min(uLit, 1.0) * smoothstep(0.0, 300.0, at.y + 200.0 * sun + 90.0 * uLit - 310.0);
    vec3 sky = hemisphereLights[0].skyColor;
    return vec3(0.8, 0.13, 0.26) * glow + sky * min(1.0, 2.0 * sky.r) * (1.0 - 0.08 * uLit) * (mix(vec3(0.34, 0.26, 0.36), vec3(1.0, 0.94, 0.8), lit) + vec3(0.0, 0.32, 0.14) * smoothstep(0.1, 0.5, ridge));
  }
`

/** Lights one of three's own lit materials as snow; returns the same material. */
export const snow = <T extends THREE.Material>(material: T): T =>
  patchShader(material, 'snow', { uLit: chainLight.lit }, {}, {
    lights_pars_begin: snowHead,
    emissivemap_fragment: 'vec3 fill = snowLight(normal, vViewPosition, diffuseColor.rgb); totalEmissiveRadiance += diffuseColor.rgb * fill;',
  })
