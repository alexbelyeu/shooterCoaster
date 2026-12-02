import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { distanceToFall, easeSpray, sprayTarget } from './fallSpray'
import type { Waterfall } from './skyLayout'

/** The spray's colour: the fall's foam in the dawn light. */
const SPRAY_COLOR = 0xf6f8ff
/** The spray's alpha at its heaviest, so the rider still sees and shoots through it. */
const MAX_ALPHA = 0.8

const vertex = /* glsl */ `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`

// A haze thickest towards the fall and round the frame's edges, and drops beading on the lens (at most one a cell) on the
// fall's side, more of them as the spray builds, each fading in and drying away on its own threshold.
const fragment = /* glsl */ `
uniform float uStrength;
uniform vec2 uFrom;
uniform float uAspect;
uniform vec3 uColor;
varying vec2 vNdc;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  float side = clamp(1.0 - length((vNdc - uFrom) * vec2(0.5, 0.75)), 0.0, 1.0);
  float edge = smoothstep(0.4, 1.4, length(vNdc));
  float haze = (0.75 * side + 0.25 * edge) * 0.85 * uStrength;

  vec2 p = vNdc * vec2(uAspect, 1.0) * 9.0;
  vec2 cell = floor(p);
  vec2 f = fract(p) - 0.5;
  vec2 c = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
  float r = 0.08 + 0.2 * hash(cell + 1.7);
  float d = length(f - c * 0.6) / r;
  float h = hash(cell);
  float shown = smoothstep(h, h + 0.2, uStrength * side * 1.1);
  float drop = shown * (0.12 * smoothstep(1.0, 0.7, d) + 0.3 * smoothstep(1.0, 0.85, d) * smoothstep(0.5, 0.85, d));

  gl_FragColor = vec4(uColor, min(${MAX_ALPHA.toFixed(2)}, haze + drop));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/**
 * The waterfall near miss's spray on the lens (#1276): a screen-space haze and drops (no depth, over everything, like the
 * desert's sun flare's ghosts), as heavy as the camera is close to `fall`'s sheet (`fallSpray.ts`), thickest on the
 * fall's side of the frame. It sits on the lens, so the camera never passes into it, and it is dry again ~2.5 s after.
 */
export default function FallSpray({ fall }: { fall: Waterfall }) {
  const geometry = useMemo(() => new THREE.PlaneGeometry(2, 2), [])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: {
          uStrength: { value: 0 },
          uFrom: { value: new THREE.Vector2() },
          uAspect: { value: 1 },
          uColor: { value: new THREE.Color(SPRAY_COLOR) },
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        fog: false,
      }),
    [],
  )
  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
  }, [geometry, material])

  const ref = useRef<THREE.Mesh>(null)
  const state = useMemo(() => ({ level: 0, toFall: new THREE.Vector3(), axis: new THREE.Vector3() }), [])
  const middle = fall.top - fall.length / 2
  useFrame(({ camera, size }, delta) => {
    const mesh = ref.current
    if (!mesh) return
    const { x, y, z } = camera.position
    state.level = easeSpray(state.level, sprayTarget(distanceToFall(x, y, z, fall)), Math.min(delta, 0.1))
    mesh.visible = state.level > 0.005
    if (!mesh.visible) return
    // Where the fall is from the lens: its side of the frame, or off the side edge once it is behind
    const { toFall, axis } = state
    toFall.set(fall.x - x, Math.min(Math.max(y, middle), fall.top) - y, fall.z - z).normalize()
    const across = toFall.dot(axis.set(1, 0, 0).applyQuaternion(camera.quaternion))
    const behind = toFall.dot(axis.set(0, 0, -1).applyQuaternion(camera.quaternion)) < 0
    const from = material.uniforms.uFrom.value as THREE.Vector2
    if (behind) from.set(Math.sign(across) * 1.5, 0)
    else from.set(THREE.MathUtils.clamp(across * 2, -1.5, 1.5), THREE.MathUtils.clamp(toFall.dot(axis.set(0, 1, 0).applyQuaternion(camera.quaternion)) * 2, -1.2, 1.2))
    material.uniforms.uStrength.value = state.level
    material.uniforms.uAspect.value = size.width / Math.max(1, size.height)
  })

  return <mesh ref={ref} name="fall-spray" geometry={geometry} material={material} visible={false} frustumCulled={false} renderOrder={11} />
}
