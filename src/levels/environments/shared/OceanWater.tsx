import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { AtmosphereConfig } from '../atmosphere'
import { TERRAIN_MESH_SEGMENTS, type HeightFunction } from '@/utils/terrainNoise'
import { WATER_WAVE_GLSL } from './waterWaves'
import { valueNoiseGlsl } from './noiseGlsl'
import { HOLE_FADE, SEABED_MAX_Y, SEABED_MIN_Y, WATER_COLOURS, seabedHeightTexels, waterGridCoords } from './waterSurface'
import { useDispose } from './useDispose'
import type { ChainLight } from './chainLight.hot'
import { sceneSeconds } from '@/testing/e2eState'

/** 75-unit cells over the terrain, where the swell shows, then out past the camera's far plane (11000) to the horizon. */
const WATER_GRID = waterGridCoords(3000, 80, 12000, 10)
/** The far sea keeps some of its own colour under the fog, so a darker line divides it from the sky. */
const WATER_FOG_MAX = 0.6

const vertexHead = /* glsl */ `
uniform float uTime;
varying vec3 vWaterPos;
${WATER_WAVE_GLSL}
`

// The plane is rotated -PI/2 about X: local (x, y, z) is world (x, z, -y).
const vertexDisplace = /* glsl */ `
transformed.z += waterWave(vec2(transformed.x, -transformed.y), uTime);
`

const vertexWorld = /* glsl */ `
vWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
`

const fragmentHead = /* glsl */ `
uniform float uTime;
uniform sampler2D uSeabed;
uniform vec3 uSeabedGrid; // half size, cell size, texels per side
uniform vec3 uShallowColor;
uniform vec3 uMidColor;
uniform vec3 uDeepColor;
uniform vec3 uFoamColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHole;
uniform float uGlow;
varying vec3 vWaterPos;
${valueNoiseGlsl}

// One swell band's slope (xy) and height (z).
vec3 sl(vec2 p, vec2 dir, float k, float w, float a) {
  float ph = dot(dir, p) * k + uTime * w;
  return a * vec3(dir * k * cos(ph), sin(ph));
}

vec2 noiseSlope(vec2 q) {
  float c = vnoise(q);
  return vec2(vnoise(q + vec2(0.3, 0.0)) - c, vnoise(q + vec2(0.0, 0.3)) - c) / 0.3;
}
`

// Body colour by the depth of the seabed under this point: turquoise shallows, deep blue far out.
const fragmentColour = /* glsl */ `
vec2 waterXZ = vWaterPos.xz;
float holeR = distance(waterXZ, uHole.xy) / max(uHole.z, 1e-3);
if (holeR < 1.) discard;
float waterDist = length(cameraPosition - vWaterPos);
vec2 seabedCell = (waterXZ + uSeabedGrid.x) / uSeabedGrid.y;
float onSeabed = step(0., min(seabedCell.x, seabedCell.y)) * step(max(seabedCell.x, seabedCell.y), uSeabedGrid.z - 1.);
float seabedY = mix(${SEABED_MIN_Y.toFixed(1)}, ${SEABED_MAX_Y.toFixed(1)}, texture2D(uSeabed, (seabedCell + 0.5) / uSeabedGrid.z).r);
float waterDepth = mix(${(-SEABED_MIN_Y).toFixed(1)}, -seabedY, onSeabed);

vec3 waterColour = mix(uShallowColor, uMidColor, smoothstep(1., 24., waterDepth));
waterColour = mix(waterColour, uDeepColor, smoothstep(42., 60., waterDepth));
float farWater = smoothstep(400., 3000., waterDist);
waterColour = mix(waterColour, uDeepColor, farWater);
float waterAlpha = mix(0.35, 0.72, smoothstep(1., 40., waterDepth));
waterAlpha = mix(waterAlpha, 1., farWater);

// Lacy foam on the water's edge against the shore.
float shoreline = (1. - smoothstep(0.2, 2.2, waterDepth)) * onSeabed;
float lace = vnoise(waterXZ * 0.12 + vec2(uTime * 0.25, -uTime * 0.18));
float foam = shoreline * smoothstep(0.25, 0.65, lace);
diffuseColor.rgb = mix(waterColour, uFoamColor, foam);
diffuseColor.a = max(waterAlpha, foam);
`

// Swell ripples + two scrolling noise layers, each faded once its wavelength nears a pixel (no shimmer without MSAA).
const fragmentNormal = /* glsl */ `
vec3 waterView = (cameraPosition - vWaterPos) / waterDist;
float waterPx = length(fwidth(waterXZ));
vec3 sw = sl(waterXZ, vec2(0.8, 0.6), 0.09, 1.7, 0.9)
            + sl(waterXZ, vec2(-0.5, 0.866), 0.13, 2.3, 0.6)
            + sl(waterXZ, vec2(0.96, -0.28), 0.21, 3.1, 0.35)
            + sl(waterXZ, vec2(-0.894, -0.447), 0.33, 3.9, 0.2);
vec2 slope = sw.xy * (1. - smoothstep(6., 24., waterPx) * 0.85);
slope += noiseSlope(waterXZ * 0.05 + uTime * vec2(0.12, 0.05)) * 0.2 * (1. - smoothstep(2.5, 9., waterPx));
slope += noiseSlope(mat2(0.8, 0.6, -0.6, 0.8) * waterXZ * 0.13 - uTime * vec2(0.07, 0.17)) * 0.12
       * (1. - smoothstep(1., 3.5, waterPx));
vec3 waterNormal = normalize(vec3(-slope.x, 1., -slope.y));
normal = normalize((viewMatrix * vec4(waterNormal, 0.)).xyz);
// Whitecaps where the swells stack into a crest, broken up by the lace, gone before they'd shimmer.
float cap = smoothstep(1.9, 2.4, sw.z + lace) * (1. - smoothstep(2.5, 9., waterPx));
diffuseColor.rgb = mix(diffuseColor.rgb, uFoamColor, cap);
// Schlick, water's F0: grazing angles turn to mirrored sky, steep ones show the water body.
float waterFresnel = 0.02 + 0.98 * pow(1. - max(dot(waterNormal, waterView), 0.), 5.);
diffuseColor.a = mix(diffuseColor.a, 1., max(waterFresnel, cap));
`

// Its last line: round a hole the sea turns opaque, so the edge of the surface under it can't show, then fades out onto it.
const fragmentGlitter = /* glsl */ `
// Grazing angles mirror the sky's horizon (the fog's colour), so the far sea pales toward it.
#ifdef USE_FOG
  outgoingLight = mix(outgoingLight, fogColor, waterFresnel * .6);
#endif
float sunNH = max(dot(waterNormal, normalize(uSunDir + waterView)), 0.);
// Bright enough for bloom, not so bright the sun path out-shines a target in front of it.
float glint = pow(sunNH, 1500.) * 3.5 + pow(sunNH, 140.) * 0.15;
outgoingLight += uSunColor * glint;
// Plankton lit by the chain (#2619), out to uGlow from the rider: bright threads on a darker sea, so what swims there still stands out.
float lit = 1. - smoothstep(.6, 1., waterDist / max(uGlow, 1.));
outgoingLight *= 1. - .4 * lit;
lit *= (.2 + uGlow / 5200.) * pow(1. - abs(2. * vnoise(waterXZ * .035 + slope * 2. + uTime * .06) - 1.), 7.);
outgoingLight += vec3(.05, .7, .35) * lit;
diffuseColor.a = min(1., diffuseColor.a + glint + lit);
diffuseColor.a = max(diffuseColor.a, 1. - smoothstep(${HOLE_FADE}, ${(HOLE_FADE * 1.6).toFixed(2)}, holeR)) * smoothstep(1., ${HOLE_FADE}, holeR);
`

const fragmentFog = /* glsl */ `
#ifdef USE_FOG
  float waterFog = smoothstep(fogNear, fogFar, vFogDepth) * ${WATER_FOG_MAX.toFixed(2)};
  gl_FragColor.rgb = mix(gl_FragColor.rgb, aerialFogColor(waterFog, vAerial), waterFog);
#endif
`

/** A hole cut in the sea (x, z, radius; 0 none): where a biome's own water surface takes over (Ocean's Maelstrom, #1378). */
export const WATER_HOLE = { value: new THREE.Vector3() }

/** A long chain wakes the plankton: how far round the rider the sea glows, world units. */
export const chainLight: ChainLight = { lit: { value: 0 }, at: [0, 450, 900, 1600, 2600] }

const after = (source: string, chunk: string, extra: string) => source.replace(chunk, `${chunk}\n${extra}`)

function createWaterMaterial(atmosphere: AtmosphereConfig, seabed: THREE.Texture, terrainSize: number) {
  const uTime = { value: 0 }
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.2,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime,
      uSeabed: { value: seabed },
      uSeabedGrid: { value: new THREE.Vector3(terrainSize / 2, terrainSize / TERRAIN_MESH_SEGMENTS, TERRAIN_MESH_SEGMENTS + 1) },
      uShallowColor: { value: new THREE.Color(WATER_COLOURS.shallow) },
      uMidColor: { value: new THREE.Color(WATER_COLOURS.mid) },
      uDeepColor: { value: new THREE.Color(WATER_COLOURS.deep) },
      uFoamColor: { value: new THREE.Color(WATER_COLOURS.foam) },
      uSunDir: { value: new THREE.Vector3(...atmosphere.sunDirection).normalize() },
      uSunColor: { value: new THREE.Color(atmosphere.sunLightColor) },
      uHole: WATER_HOLE,
      uGlow: chainLight.lit,
    })
    shader.vertexShader = after(shader.vertexShader, '#include <common>', vertexHead)
    shader.vertexShader = after(shader.vertexShader, '#include <begin_vertex>', vertexDisplace)
    shader.vertexShader = after(shader.vertexShader, '#include <project_vertex>', vertexWorld)
    shader.fragmentShader = after(shader.fragmentShader, '#include <common>', fragmentHead)
    shader.fragmentShader = after(shader.fragmentShader, '#include <color_fragment>', fragmentColour)
    shader.fragmentShader = after(shader.fragmentShader, '#include <normal_fragment_maps>', fragmentNormal)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <opaque_fragment>', `${fragmentGlitter}\n#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', fragmentFog)
  }
  material.customProgramCacheKey = () => 'ocean-water'
  return { material, uTime }
}

/**
 * The sea at y = 0 (levels with `environment.hasWater`): one transparent Standard-material plane that reflects
 * the baked sky, coloured by the depth of the drawn seabed under it, rippled on the foam rings' clock.
 */
export default function OceanWater({
  atmosphere,
  groundFn,
  terrainSize,
}: {
  atmosphere: AtmosphereConfig
  groundFn: HeightFunction
  terrainSize: number
}) {
  const geometry = useMemo(() => {
    const cells = WATER_GRID.length - 1
    const geo = new THREE.PlaneGeometry(1, 1, cells, cells)
    const position = geo.attributes.position
    for (let iy = 0; iy <= cells; iy++) {
      for (let ix = 0; ix <= cells; ix++) position.setXY(iy * (cells + 1) + ix, WATER_GRID[ix], -WATER_GRID[iy])
    }
    geo.computeBoundingSphere()
    return geo
  }, [])
  const seabed = useMemo(() => {
    const n = TERRAIN_MESH_SEGMENTS + 1
    const texture = new THREE.DataTexture(
      seabedHeightTexels(groundFn, terrainSize, TERRAIN_MESH_SEGMENTS),
      n,
      n,
      THREE.RedFormat,
      THREE.UnsignedByteType,
    )
    texture.magFilter = THREE.LinearFilter
    texture.minFilter = THREE.LinearFilter
    texture.needsUpdate = true
    return texture
  }, [groundFn, terrainSize])
  const { material, uTime } = useMemo(
    () => createWaterMaterial(atmosphere, seabed, terrainSize),
    [atmosphere, seabed, terrainSize],
  )

  useDispose(geometry, seabed, material)

  useFrame(({ clock }) => {
    uTime.value = sceneSeconds(clock.elapsedTime)
  })

  return <mesh geometry={geometry} material={material} rotation={[-Math.PI / 2, 0, 0]} />
}
