import type * as THREE from 'three'
import type { ChainLight } from '../../shared/chainLight.hot'
import { patchShader } from '../../shared/patchShader'

/** A long chain lights the ice from inside, rose: the drift lines in the snow, one in four with each milestone, and the crystals. */
export const chainLight: ChainLight = { lit: { value: 0 }, at: [0, 1, 2, 3, 4] }

/**
 * Snow in the low sun (#2468): the biome's lights alone leave flat ground navy, because the sun grazes it and the fill is dim.
 * The snow scatters the sky's fill itself: bright where a face turns to the sun, violet where it turns away, the aurora's
 * green on level crests, and wind-cut drift lines that show the ground's speed. Off the hemisphere light, and
 * faster than it, so the cave and a Night Ride stay dark.
 */
const snowHead = /* glsl */ `
  uniform float uLit;
  vec3 snowLight(vec3 n, vec3 toEye) {
    float up = (vec4(n, 0.0) * viewMatrix).y;
    vec3 at = cameraPosition - (vec4(toEye, 0.0) * viewMatrix).xyz;
    // Along and across the wind (SnowDrifts' WIND_YAW)
    vec2 q = mat2(0.76, 0.64, -0.64, 0.76) * at.xz;
    float drift = q.y / 34.0 + sin(q.x * 0.011) + 0.6 * sin(q.x * 0.027 + q.y * 0.019);
    // A long windward rise to a crest, then a short lee; gone once a drift is a few pixels wide.
    float ridge = fract(drift);
    float glow = clamp(uLit - mod(floor(drift), 4.0), 0.0, 1.0) * smoothstep(0.6, 0.86, ridge) * smoothstep(1.0, 0.9, ridge) * smoothstep(0.6, 0.35, fwidth(drift));
    ridge = (ridge * smoothstep(1.0, 0.86, ridge) - 0.45) * smoothstep(0.35, 0.1, fwidth(drift)) * smoothstep(0.6, 0.95, up);
    float lit = clamp(0.38 + 0.8 * dot(n, directionalLights[0].direction) + 0.4 * ridge, 0.0, 1.0);
    vec3 sky = hemisphereLights[0].skyColor;
    return vec3(1.0, 0.12, 0.35) * glow + sky * min(1.0, 2.0 * sky.r) * (1.0 - 0.08 * uLit) * (mix(vec3(0.34, 0.26, 0.36), vec3(1.0, 0.94, 0.8), lit) + vec3(0.0, 0.32, 0.14) * smoothstep(0.1, 0.5, ridge));
  }
`

/** Lights one of three's own lit materials as snow; returns the same material. */
export const snow = <T extends THREE.Material>(material: T): T =>
  patchShader(material, 'snow', { uLit: chainLight.lit }, {}, {
    lights_pars_begin: snowHead,
    emissivemap_fragment: 'totalEmissiveRadiance += diffuseColor.rgb * snowLight(normal, vViewPosition);',
  })
