import { useEffect, useMemo, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { isCoarsePointer, useQualityProfile } from '@/canvas/useRenderBudget'
import { e2eParticles, isE2E, sceneSeconds } from '@/testing/e2eState'
import type { ParticleFieldPreset } from './types'
import { newBoostTrack, particleCounts, resetBoost, stepBoost } from './particlePresets'
import { useDispose } from './useDispose'

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uHalfHeightPx;
  uniform vec3 uBox;
  uniform float uSecondaryShare;
  uniform float uBoost;
  uniform vec3 uVelocity[2];
  uniform vec4 uShape[2]; // size, maxPixels, sway, flicker
  #ifdef ANCHORED
    // The box stays over one spot in the world (the Flame's embers) instead of following the camera
    uniform vec3 uAnchor;
    #define FIELD_CENTRE uAnchor
  #else
    #define FIELD_CENTRE cameraPosition
  #endif

  // [0, 1): always-on point; [1, 2): boost-only secondary point, shown with uBoost
  attribute float aRand;

  varying float vSecondary;
  varying float vAlpha;

  void main() {
    float boostOnly = step(1.0, aRand);
    if (boostOnly > 0.5 && uBoost <= 0.0) {
      // Outside the clip volume: draws nothing
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    float r = aRand - boostOnly;
    // A point's layer never changes, so its drift never jumps
    float secondary = max(step(r, uSecondaryShare), boostOnly);
    int layer = int(secondary + 0.5);
    vec4 shape = uShape[layer];
    float phase = r * 107.0;

    // position is a seed in [0, 1)^3; drift it, then wrap into the box around the camera (or the anchor)
    vec3 p = position * uBox + uVelocity[layer] * uTime * (0.7 + 0.6 * fract(r * 13.7));
    p.x += sin(uTime * 0.7 + phase) * shape.z;
    p.z += cos(uTime * 0.53 + phase * 1.3) * shape.z;
    vec3 rel = mod(p - FIELD_CENTRE, uBox) - 0.5 * uBox;

    vec4 mvPosition = viewMatrix * vec4(FIELD_CENTRE + rel, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float px = shape.x * projectionMatrix[1][1] * uHalfHeightPx / max(-mvPosition.z, 0.1);
    gl_PointSize = clamp(px, 1.0, shape.y);

    vec3 e = abs(rel) / (0.5 * uBox);
    float edgeFade = 1.0 - smoothstep(0.7, 1.0, max(max(e.x, e.y), e.z));
    float flick = mix(1.0, 0.5 + 0.5 * sin(uTime * (8.0 + r * 9.0) + phase), shape.w);
    // Sub-pixel points fade rather than staying 1px wide; boost-only points fade with the boost
    vAlpha = edgeFade * flick * min(px, 1.0) * mix(1.0, uBoost, boostOnly);
    vSecondary = secondary;
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 uColor[2];
  uniform vec2 uLook[2]; // opacity, additive
  uniform float uBoost;
  uniform float uDim;

  varying float vSecondary;
  varying float vAlpha;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r2 = dot(c, c) * 4.0;
    if (r2 > 1.0) discard;
    int layer = int(vSecondary + 0.5);
    vec2 look = uLook[layer];
    float a = look.x * vAlpha * (1.0 - r2) * uDim;
    vec3 col = uColor[layer] * (1.0 + uBoost * vSecondary);
    // Premultiplied output: additive layers write alpha 0, so they only add light
    gl_FragColor = vec4(col * a, a * (1.0 - look.y));
  }
`

/** Seeded so every run (and every smoke screenshot) looks the same. Boost-only points follow the always-on ones. */
function createSeeds(base: number, boost: number): THREE.BufferGeometry {
  let s = 0x9e3779b9
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  const count = base + boost
  const positions = new Float32Array(count * 3)
  const rands = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    positions[i * 3] = rand()
    positions[i * 3 + 1] = rand()
    positions[i * 3 + 2] = rand()
    rands[i] = rand() + (i < base ? 0 : 1)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('aRand', new THREE.BufferAttribute(rands, 1))
  return geo
}

function createMaterial(preset: ParticleFieldPreset, anchor?: Anchor, dim?: Dim): THREE.ShaderMaterial {
  const layers = [preset.primary, preset.secondary]
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    defines: anchor ? { ANCHORED: '' } : {},
    uniforms: {
      uAnchor: { value: new THREE.Vector3(...(anchor ?? [0, 0, 0])) },
      uTime: { value: 0 },
      uHalfHeightPx: { value: 360 },
      uBox: { value: new THREE.Vector3(...preset.box) },
      uSecondaryShare: { value: preset.secondaryShare },
      uBoost: { value: 0 },
      uDim: dim ?? { value: 1 },
      uVelocity: { value: layers.map(l => new THREE.Vector3(...l.velocity)) },
      uShape: { value: layers.map(l => new THREE.Vector4(l.size, l.maxPixels, l.sway, l.flicker)) },
      uColor: { value: layers.map(l => new THREE.Color(l.color)) },
      uLook: { value: layers.map(l => new THREE.Vector2(l.opacity, l.additive ? 1 : 0)) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  })
}

type Anchor = readonly [number, number, number]
type Dim = { value: number }

/**
 * Particles wrapping in a box around the camera (a biome's ambient air) or, given an `anchor` (a stable
 * array), round that world point, faded by a `dim` uniform when its owner passes one: one draw call, no per-frame
 * CPU work but uniforms.
 */
export default function ParticleField({ preset, anchor, dim }: { preset: ParticleFieldPreset; anchor?: Anchor; dim?: Dim }) {
  const { base, boost: boostCount } = particleCounts(preset, isCoarsePointer, useQualityProfile().particleScale)
  const geometry = useMemo(() => createSeeds(base, boostCount), [base, boostCount])
  const material = useMemo(() => createMaterial(preset, anchor, dim), [preset, anchor, dim])
  const halfHeightPx = useThree(s => s.size.height * s.viewport.dpr * 0.5)
  const [boostTrack] = useState(newBoostTrack)
  const runId = useGameStore((s) => s.runId)

  useEffect(() => {
    material.uniforms.uHalfHeightPx.value = halfHeightPx
  }, [material, halfHeightPx])

  useEffect(() => {
    // The test hook reports the biome's ambient field, not an anchored one beside it
    const report = isE2E && !anchor
    if (report) Object.assign(e2eParticles, { mounted: true, points: base, boostPoints: boostCount, boost: 0 })
    return () => {
      geometry.dispose()
      if (report) e2eParticles.mounted = false
    }
  }, [geometry, base, boostCount, anchor])
  useDispose(material)

  useEffect(() => {
    const event = preset.boost?.event
    if (!event) return
    const onBoost = () => { boostTrack.pending = true }
    eventBus.on(event, onBoost)
    return () => { eventBus.off(event, onBoost) }
  }, [preset, boostTrack])

  useEffect(() => {
    resetBoost(boostTrack)
    material.uniforms.uBoost.value = 0
    if (isE2E && !anchor) e2eParticles.boost = 0
  }, [runId, boostTrack, material, anchor])

  useFrame(({ clock }) => {
    const u = material.uniforms
    const t = sceneSeconds(clock.elapsedTime)
    u.uTime.value = t
    const boost = preset.boost
    if (!boost) return
    u.uBoost.value = stepBoost(boostTrack, boost, t, u.uBoost.value)
    if (isE2E) e2eParticles.boost = u.uBoost.value
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
