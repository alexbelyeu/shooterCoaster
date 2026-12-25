import * as THREE from 'three'
import { DARKNESS } from '@/track/darkSection.hot'
import { CLOUD_TIME } from './beams'
import { cloudFbmGlsl } from './cloudSea'

/**
 * The storm in the cloud deck (#2100): a sphere this far round the camera, inside the storm's fog far (`DarkSections.tsx`
 * `storm`, 0.22 of the sky's 4200), so the islands and enemies nearer than it fade into the fog and nothing past it shows.
 */
export const STORM_VEIL_RADIUS = 860

/**
 * Its clouds: roiling masses in the fog's colour, dark bellies under lighter lit tops, drifting on the wind, as opaque as the
 * dark section is deep (`DARKNESS`); a lightning strike (`uBolt`, `stormLightning.ts`) lights the masses round its bearing
 * (`uBearing`) from inside. The sky dome, which no fog reaches, never shows through it. The owner sets `uFog` to the scene fog's colour and the strike.
 */
export function createStormVeilMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDepth: DARKNESS,
      uTime: CLOUD_TIME,
      uFog: { value: new THREE.Color() },
      uBolt: { value: 0 },
      uBearing: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDepth;
      uniform float uTime;
      uniform vec3 uFog;
      uniform float uBolt;
      uniform float uBearing;
      varying vec3 vDir;
      ${cloudFbmGlsl}
      void main() {
        vec3 dir = normalize(vDir);
        // Onto a plane above (and mirrored below), stretched toward the horizon, drifting on the wind
        vec2 p = dir.xz / (abs(dir.y) + 0.3) * 1.6 + vec2(uTime * 0.12, uTime * 0.05);
        float mass = smoothstep(0.3, 0.72, cloudFbm(p));
        // Lit from inside round the strike's bearing, the masses most
        float bolt = uBolt * pow(max(dot(dir, normalize(vec3(cos(uBearing), 0.35, sin(uBearing)))), 0.0), 3.0) * (0.25 + mass);
        gl_FragColor = vec4(uFog * mix(0.4, 1.45, mass) * (0.8 + 0.3 * dir.y) + vec3(0.48, 0.51, 0.6) * bolt, uDepth);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
  })
}
