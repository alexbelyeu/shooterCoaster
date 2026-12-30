import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { AtmosphereConfig } from './atmosphere'
import { valueNoiseGlsl } from './shared/noiseGlsl'
import { blendLight, createLiveLight, DUSK } from './shared/dusk'
import { ASH_STORM, strikeIndex, strikeLight, strikeRoll } from './shared/ashStorm.hot'
import { levelTime } from '@/store/useGameStore'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { sceneSeconds } from '@/testing/e2eState'

/**
 * Procedural per-biome sky dome, centred on the camera and drawn first with depth off
 * so the scene paints over it. The scene fog colour is the same `sky.horizon`, so
 * fogged terrain blends into the bottom of the dome without a seam.
 */

const vertexShader = /* glsl */ `
  varying vec3 vDir;
  void main() {
    // Dome is unrotated and centred on the camera, so the local position is the view ray
    vDir = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform float uHorizonFalloff;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunSize;
  uniform float uSunGlow;
  uniform float uCloudiness;
  uniform vec3 uCloudColor;
  uniform float uCloudStretch;
  uniform vec2 uCloudOffset;
  uniform float uStars;
  uniform vec3 uStormColor;
  uniform float uVeil;
  // A strike's compass direction (x, z), its shape's seed and its light
  uniform vec4 uStrike;

  varying vec3 vDir;

  ${valueNoiseGlsl}

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = p * 2.03 + vec2(17.1, 9.7);
      a *= 0.5;
    }
    return v;
  }

  const float STAR_GRID = 160.0;

  // Hash without sine (Dave Hoskins): stable on every GPU at these cell indices
  float starHash(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 dir = normalize(vDir);
    float y = dir.y;

    // Base gradient
    vec3 col;
    if (y >= 0.0) {
      float t = pow(clamp(y, 0.0, 1.0), uHorizonFalloff);
      col = mix(uHorizon, uZenith, t);
    } else {
      // Stay on the horizon colour just below the line (fogged terrain edge), then fade to ground
      col = mix(uHorizon, uGround, smoothstep(0.0, 0.35, -y));
    }

    // Stars: one in about 170 cells of a grid on the view ray, each a dot about a pixel and a half across whatever the
    // resolution (fwidth), so they neither alias nor swell; the clouds below cover them. fwidth is taken before any branch:
    // GLSL ES leaves derivatives undefined in non-uniform control flow (#1323).
    float px = length(fwidth(dir));
    if (uStars > 0.0 && y > 0.0) {
      vec3 cell = floor(dir * STAR_GRID);
      float pick = starHash(cell);
      if (pick > 0.994) {
        vec3 star = normalize(cell + 0.3 + 0.4 * vec3(starHash(cell + 7.1), starHash(cell + 3.3), starHash(cell + 5.9)));
        float spot = 1.0 - smoothstep(0.4 * px, 1.4 * px, length(dir - star));
        col += uStars * spot * (0.4 + 100.0 * (pick - 0.994)) * smoothstep(0.03, 0.3, y);
      }
    }

    // Clouds / ash: fbm on a plane at infinity, faded out near the horizon so the
    // fog line stays seamless.
    if (uCloudiness > 0.0 && y > 0.0) {
      vec2 p = dir.xz / (y + 0.12);
      p.x /= uCloudStretch;
      p = p * 1.6 + uCloudOffset;
      float n = fbm(p);
      float threshold = 1.0 - uCloudiness;
      float c = smoothstep(threshold * 0.75, threshold * 0.75 + 0.35, n);
      c *= smoothstep(0.02, 0.25, y);
      col = mix(col, uCloudColor, c * 0.85);

      // Lightning in the cloud: a glow behind it that shows its billows, and a fork with one branch.
      if (uStrike.w > 0.0 && dot(dir.xz, uStrike.xy) > 0.0) {
        float side = dir.z * uStrike.x - dir.x * uStrike.y;
        vec2 off = vec2(side, y - 0.3);
        float fork = side - 0.16 * (vnoise(vec2(y * 12.0, uStrike.z)) - 0.5) - 0.05 * (vnoise(vec2(y * 60.0, uStrike.z)) - 0.5);
        float branch = y < 0.3 ? abs(fork - (0.3 - y) * 0.6) + 0.002 : 1.0;
        float bolt = 0.0016 / (min(abs(fork), branch) + 0.0016) * smoothstep(0.05, 0.14, y) * (1.0 - smoothstep(0.34, 0.5, y));
        col += uStormColor * uStrike.w * (exp(-14.0 * dot(off, off)) * (0.15 + n * c) + 2.0 * bolt);
      }
    }

    // Sun disc + glow (additive, may exceed 1.0 so bloom picks up the disc)
    if (uSunSize > 0.0 || uSunGlow > 0.0) {
      float d = max(dot(dir, normalize(uSunDir)), 0.0);
      float ang = acos(clamp(d, -1.0, 1.0));
      // smoothstep is undefined when edge0 >= edge1, so skip the disc when it has no size (env bake)
      float disc = uSunSize > 0.0 ? 1.0 - smoothstep(uSunSize * 0.85, uSunSize, ang) : 0.0;
      float glow = pow(d, 64.0) * 0.6 + pow(d, 8.0) * 0.25;
      col += uSunColor * (disc * 1.5 + glow * uSunGlow);
    }

    gl_FragColor = vec4(mix(col, vec3(.6), uVeil), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** The whiteout over the dome, 0 to 1: fog alone leaves the sky dark over white ground (#3084). */
export const SKY_VEIL = { value: 0 }
/** The whiteout's colour, paler than any arctic sky, (the dome's shader holds it in linear light); `BiomeEnvironment` mixes the fog to it by `SKY_VEIL` too, or the terrain's edge would show against the dome (#3089). */
export const SKY_VEIL_COLOR = new THREE.Color(0xcccccc)

/** CoasterCamera's far plane is 11000; keep the dome just inside it. */
const DOME_RADIUS = 11000 * 0.9

export function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGround: { value: new THREE.Color() },
      uHorizonFalloff: { value: 0.5 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color() },
      uSunSize: { value: 0 },
      uSunGlow: { value: 0 },
      uCloudiness: { value: 0 },
      uCloudColor: { value: new THREE.Color() },
      uCloudStretch: { value: 1 },
      uCloudOffset: { value: new THREE.Vector2() },
      uStars: { value: 0 },
      uStormColor: { value: new THREE.Color() },
      uStrike: { value: new THREE.Vector4() },
      uVeil: SKY_VEIL,
    },
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  })
}

/** `sunDisc: false` keeps the glow but drops the disc and the stars, whose >1 values would sparkle in a baked env map. */
export function setSkyUniforms(
  material: THREE.ShaderMaterial,
  { sky, sunDirection, dusk }: AtmosphereConfig,
  sunDisc = true,
) {
  const u = material.uniforms
  ;(u.uZenith.value as THREE.Color).setHex(sky.zenith)
  ;(u.uHorizon.value as THREE.Color).setHex(sky.horizon)
  ;(u.uGround.value as THREE.Color).setHex(sky.ground)
  u.uHorizonFalloff.value = sky.horizonFalloff
  ;(u.uSunDir.value as THREE.Vector3).set(sunDirection[0], sunDirection[1], sunDirection[2]).normalize()
  ;(u.uSunColor.value as THREE.Color).setHex(sky.sunColor)
  u.uSunSize.value = sunDisc ? sky.sunSize : 0
  u.uSunGlow.value = sky.sunGlow
  u.uCloudiness.value = sky.cloudiness
  ;(u.uCloudColor.value as THREE.Color).setHex(sky.cloudColor)
  u.uCloudStretch.value = sky.cloudStretch
  u.uStars.value = sunDisc ? (sky.stars ?? 0) : 0
  ;(u.uStormColor.value as THREE.Color).setHex(dusk?.storm ?? 0)
}

export default function SkyDome({ atmosphere }: { atmosphere: AtmosphereConfig }) {
  const geometry = useMemo(() => new THREE.SphereGeometry(DOME_RADIUS, 32, 16), [])
  const material = useMemo(createSkyMaterial, [])

  const mesh = useMemo(() => {
    const m = new THREE.Mesh(geometry, material)
    m.renderOrder = -1000 // drawn before everything else
    m.frustumCulled = false
    m.name = 'SkyDome'
    return m
  }, [geometry, material])

  useEffect(() => setSkyUniforms(material, atmosphere), [material, atmosphere])

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  const speed = atmosphere.sky.cloudSpeed * 0.01
  // A biome's dusk (#1363) blends the sky in as `DUSK` moves; `shown` is the blend the uniforms hold.
  const dusk = useMemo(() => atmosphere.dusk && { live: createLiveLight(), shown: 0, strike: -1 }, [atmosphere])
  useFrame(({ camera, clock }) => {
    // Keep the dome centred on the camera so it never clips the far plane
    mesh.position.copy(camera.position)
    const t = sceneSeconds(clock.elapsedTime) * speed
    ;(material.uniforms.uCloudOffset.value as THREE.Vector2).set(t, t * 0.35)
    if (!dusk) return
    if (atmosphere.dusk?.storm) {
      const at = levelTime()
      const strike = material.uniforms.uStrike.value as THREE.Vector4
      strike.w = prefersReducedMotion() ? 0 : DUSK.value * strikeLight(at)
      const n = strikeIndex(at)
      if (n !== dusk.strike) {
        // Each strike lands near where the rider faces as its slot opens, and stays put in the sky.
        dusk.strike = n
        const e = camera.matrixWorld.elements
        const bearing = Math.atan2(-e[10], -e[8]) + ASH_STORM.spread * (2 * strikeRoll(n + 0.5) - 1)
        strike.set(Math.cos(bearing), Math.sin(bearing), n * 7.3, strike.w)
      }
    }
    if (dusk.shown === DUSK.value) return
    dusk.shown = DUSK.value
    const { live } = dusk
    blendLight(atmosphere, DUSK.value, live)
    const u = material.uniforms
    ;(u.uZenith.value as THREE.Color).setHex(live.zenith)
    ;(u.uHorizon.value as THREE.Color).setHex(live.horizon)
    ;(u.uGround.value as THREE.Color).setHex(live.ground)
    ;(u.uSunColor.value as THREE.Color).setHex(live.sunColor)
    ;(u.uCloudColor.value as THREE.Color).setHex(live.cloudColor)
    u.uSunGlow.value = live.sunGlow
    const [x, y, z] = live.sunDirection
    ;(u.uSunDir.value as THREE.Vector3).set(x, y, z).normalize()
  })

  return <primitive object={mesh} />
}
