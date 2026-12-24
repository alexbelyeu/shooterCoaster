import * as THREE from 'three'
import { BEHIND_VIEWMODEL_CLIP_Z } from '@/core/cameraLayers'
import { STREAK_INNER_RADIUS } from './windStreaks'

const vertexShader = /* glsl */ `
  uniform float uTime;
  attribute vec2 aCorner;  // x: 0 tail → 1 head, y: -1 / 1 across
  attribute vec4 aStreak;  // angle, phase, length, rate
  varying vec2 vCorner;
  varying float vLife;
  void main() {
    // Built in clip space from the projection, so streaks ignore the scene and fit any aspect.
    float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
    float outer = length(vec2(aspect, 1.0)) + 0.1;
    float life = fract(aStreak.y + uTime * aStreak.w);
    // Exponential outward flight reads like perspective: slow near the centre, rushing at the edge.
    float head = ${STREAK_INNER_RADIUS.toFixed(3)} * pow(outer / ${STREAK_INNER_RADIUS.toFixed(3)}, life);
    float r = head * (1.0 - aStreak.z * (1.0 - aCorner.x));
    vec2 dir = vec2(cos(aStreak.x), sin(aStreak.x));
    vec2 q = dir * r + vec2(-dir.y, dir.x) * aCorner.y * 0.005 * head;
    vCorner = aCorner;
    vLife = life;
    gl_Position = vec4(q.x / aspect, q.y, ${BEHIND_VIEWMODEL_CLIP_Z.toFixed(5)}, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vCorner;
  varying float vLife;
  void main() {
    float along = sin(3.14159265 * vCorner.x);
    float across = 1.0 - vCorner.y * vCorner.y;
    float fade = smoothstep(0.0, 0.3, vLife) * (1.0 - smoothstep(0.8, 1.0, vLife));
    gl_FragColor = vec4(vec3(0.85, 0.92, 1.0), uOpacity * along * across * fade);
  }
`

/** Caller disposes. */
export function createWindStreakMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  })
}
