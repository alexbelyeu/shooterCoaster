import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { gameTime } from '@/core/gameClock'
import { valueNoiseGlsl } from '@/levels/environments/shared/noiseGlsl'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { feedbackSeconds } from '@/testing/e2eState'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { distanceToFall, easeSpray, sprayTarget } from './fallSpray'
import type { Waterfall } from './skyLayout'

const vertex = /* glsl */ `
varying vec2 vNdc;
void main() {
  gl_Position = vec4(vNdc = position.xy, 0.0, 1.0);
}
`

// The wet keeps to the frame's edges, heaviest on the fall's side, so the middle, where the rider aims, stays clear (#2726).
const fragment = /* glsl */ `
uniform float uStrength;
uniform vec3 uFrom;
uniform float uTime; // below 0 under reduced motion: half the haze, no drops
varying vec2 vNdc;

${valueNoiseGlsl}
float bead(vec2 q) {
  float d = length(q);
  return smoothstep(1.0, 0.8, d) * (0.1 + 0.4 * d * smoothstep(0.2, -1.0, q.y) + 0.5 * smoothstep(0.4, 0.1, length(q - vec2(-0.3, 0.4))));
}

void main() {
  float side = max(0.0, 1.0 - length((vNdc - clamp(uFrom.xy, -1.5, 1.5)) * vec2(0.5, 0.75)));
  float wet = smoothstep(0.3, 1.3, length(vNdc)) * (0.3 + 0.7 * side) * uStrength;
  float drop = 0.0;
  // Square on any frame: times its width over its height
  vec2 p = vNdc * vec2(dFdy(vNdc.y) / dFdx(vNdc.x), 1.0);
  for (float i = 4.0; i < 12.0; i += 5.3) {
    vec2 cell = floor(p * i);
    float h = hash(cell + i);
    float size = hash(cell + 1.7);
    drop += smoothstep(h, h + 0.1, wet) * bead((fract(p * i) - 0.3 - 0.4 * vec2(size, h)) / (0.07 + 0.2 * size * size));
  }
  // The runners: tall cells sliding down, each column at its own pace
  p.x *= 6.0;
  p.y += uTime * (0.2 + 0.4 * hash(floor(p.xx)));
  float h = hash(floor(p));
  p = (fract(p) - vec2(0.3 + 0.4 * h, 0.2)) * vec2(7.0, 42.0);
  drop += smoothstep(h, h + 0.1, wet) * (bead(p) + 0.12 * smoothstep(0.6, 0.0, abs(p.x)) * smoothstep(-1.0, 1.0, p.y));

  gl_FragColor = vec4(0.92, 0.94, 1.0, uTime < 0.0 ? 0.35 * wet : 0.7 * wet + drop);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/**
 * The waterfall near miss's spray on the lens (#1276), as heavy as the camera is close to `fall`'s sheet: in screen space,
 * so the camera never passes into it.
 */
export default function FallSpray({ fall }: { fall: Waterfall }) {
  const lens = useMemo(() => ({
    geometry: new THREE.PlaneGeometry(2, 2),
    material: new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uStrength: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uTime: { value: 0 } },
      transparent: true,
      depthTest: false,
    }),
  }), [])
  useDispose(lens)

  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ camera }, delta) => {
    const mesh = ref.current
    if (!mesh) return
    const { x, y, z } = camera.position
    const { uStrength, uFrom, uTime } = lens.material.uniforms
    uStrength.value = easeSpray(uStrength.value, sprayTarget(distanceToFall(x, y, z, fall)), Math.min(feedbackSeconds(delta), 0.1))
    mesh.visible = uStrength.value > 0.005
    // Where the fall is from the lens; the shader holds it just off the frame's edge
    uFrom.value.set(fall.x, y, fall.z).applyMatrix4(camera.matrixWorldInverse).setLength(2)
    uTime.value = prefersReducedMotion() ? -1 : gameTime()
  })

  return <mesh ref={ref} name="fall-spray" {...lens} visible={false} frustumCulled={false} renderOrder={11} />
}
