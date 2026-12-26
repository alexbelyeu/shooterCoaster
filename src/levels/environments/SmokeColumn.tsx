import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useFbmOctaves } from '@/canvas/useRenderBudget'
import { billboardGeometry, createBillboardMaterial } from './shared/billboards'
import { gradientNoiseGlsl } from './shared/noiseGlsl'
import { useDispose } from './shared/useDispose'
import { sceneSeconds } from '@/testing/e2eState'

interface Puff {
  y: number
  halfWidth: number
  halfHeight: number
}

const fragmentShader = /* glsl */ `
  uniform vec3 uSmokeColor;
  uniform vec3 uGlowColor;
  varying float vColumnT;

  ${gradientNoiseGlsl}

  void main() {
    float spin = (uTime * 0.025 + vSeed * 6.2831) * (vSeed > 0.5 ? 1.0 : -1.0);
    float c = cos(spin), s = sin(spin);
    vec2 q = mat2(c, s, -s, c) * (vCorner * vec2(1.6, 2.0)) + vec2(vSeed * 17.0, -uTime * 0.05);

    // Two layers of domain warping, as in the lava shader, so it billows instead of streaking
    vec2 w1 = vec2(fbm(q + vec2(1.7, 9.2)), fbm(q + vec2(8.3, 2.8)));
    vec2 w2 = vec2(fbm(q + 2.0 * w1 + vec2(3.1, uTime * 0.03)), fbm(q + 2.0 * w1 + vec2(5.8, 1.3)));
    float n = fbm(q + 1.6 * w2);

    float r = length(vCorner);
    float body = 1.0 - smoothstep(0.25, 1.0, r - n * 0.45);
    float density = body * clamp(0.75 + n * 1.5, 0.0, 1.0);

    // Lit from below by the crater, fading to ash grey above (kept under the Bloom threshold)
    vec3 col = mix(uGlowColor, uSmokeColor, smoothstep(0.05, 0.6, vColumnT));
    col *= 0.75 + 0.6 * n;

    gl_FragColor = vec4(col, density * uOpacity);
    #ifdef USE_FOG
      // Half the scene fog, so the distant column still stands out from the sky
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 0.5 * smoothstep(fogNear, fogFar, vFogDepth));
    #endif
  }
`

/** All puffs in one geometry, so the column is one draw call. */
function createColumnGeometry(puffs: readonly Puff[]): THREE.BufferGeometry {
  const bottom = Math.min(...puffs.map(p => p.y - p.halfHeight))
  const top = Math.max(...puffs.map(p => p.y + p.halfHeight))
  const geo = billboardGeometry(puffs.map(p => ({ x: 0, z: 0, ...p })), 0.21)
  const columnT = puffs.flatMap(p => [-1, -1, 1, 1].map(cy => (p.y + cy * p.halfHeight - bottom) / (top - bottom)))
  geo.setAttribute('aColumnT', new THREE.Float32BufferAttribute(columnT, 1))
  // Positions are puff centres; the billboards extend beyond them
  const reach = Math.max(...puffs.map(p => Math.hypot(p.halfWidth, p.halfHeight)))
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (top + bottom) / 2, 0), (top - bottom) / 2 + reach)
  return geo
}

interface SmokeColumnProps {
  puffs: readonly Puff[]
}

/** Billowing smoke column: camera-facing puffs with a domain-warped noise shader. */
export default function SmokeColumn({ puffs }: SmokeColumnProps) {
  const geometry = useMemo(() => createColumnGeometry(puffs), [puffs])
  const octaves = useFbmOctaves()
  const material = useMemo(() => createBillboardMaterial(
    'attribute float aColumnT;varying float vColumnT;',
    'vColumnT=aColumnT;',
    fragmentShader,
    0.95,
    { uSmokeColor: { value: new THREE.Color(0x4a3833) }, uGlowColor: { value: new THREE.Color(0xe0581c) } },
    // Five fbm per pixel on big billboards: one octave fewer on phones and low quality cuts the fill cost by a quarter
    { FBM_OCTAVES: octaves },
  ), [octaves])

  useDispose(geometry, material)

  useFrame(({ clock }) => {
    material.uniforms.uTime.value = sceneSeconds(clock.elapsedTime)
  })

  return <mesh geometry={geometry} material={material} />
}
