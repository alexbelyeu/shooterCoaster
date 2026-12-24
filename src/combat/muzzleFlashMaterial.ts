import * as THREE from 'three'
import { WEAPONS } from './weapons/weaponTypes'

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

// Procedural star-burst: hot core, 6 tapered spikes, soft glow. No texture.
const fragmentShader = /* glsl */ `
  uniform float uIntensity;
  uniform float uSpikes;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);
    float spikes = pow(abs(cos(a * uSpikes * 0.5)), 10.0) * max(0.0, 1.0 - r);
    float core = exp(-r * r * 14.0);
    float glow = exp(-r * r * 3.5) * 0.35;
    float v = (core * 1.4 + spikes * 0.9 + glow) * uIntensity;
    vec3 hot = vec3(1.0, 0.95, 0.8);
    vec3 warm = uColor;
    vec3 col = mix(warm, hot, clamp(core * 1.5, 0.0, 1.0)) * 1.8;
    gl_FragColor = vec4(col * v, clamp(v, 0.0, 1.0));
  }
`

/** Caller disposes. */
export function createMuzzleFlashMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uIntensity: { value: 0 }, uSpikes: { value: 6 }, uColor: { value: new THREE.Color(...WEAPONS.blaster.muzzleColor) } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  })
}
