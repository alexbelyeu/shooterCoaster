import * as THREE from 'three'
import type { AtmosphereConfig } from '../../atmosphere'
import { RIDE_TOWERS, STREET_GRID } from './config'
import type { NeonSign } from './cityLayout'
import { NEON_RGB } from './cityNeon'
import { GRID_UNIFORMS, gridLitGlsl, LOCKDOWN_AGE, surgeGlsl } from './gridLights'
import { chainLight, DANCE } from './chainLight'
import { CROSSING_X, HIGHWAY } from './highwayLayout'
import { BAYS, PART, STOREY } from './towerMasses'
import { SUN_SHADE, sunlitGlsl } from './sunShade'
import { hashGlsl } from '../../shared/noiseGlsl'
import { patchShader } from '../../shared/patchShader'

/**
 * Neon Metropolis's two patched materials (#323), the towers' window grid and the wet asphalt with its street grid, and
 * the GLSL its other shaders share. Both materials work in world units from the fragment's world position, so every tower and street matches at any scale.
 */

/** A GLSL float. A method called on a constant object's field would keep the whole object in the build (#3328). */
// Named `f` so `glslMinify.mjs` (NUMBER_HELPERS) shortens the locals; a bare `${X}` in a template stops that.
const f = (n: number) => n.toFixed(1)
/** The windows' and shops' colours, and a shopfront's own hash: the towers draw the shops, the wet street mirrors them (#2357). */
const SHOPS = /* glsl */ `
${hashGlsl}
// Mostly warm, some cold as a television, a few pink
vec3 cityTint(float h) {
  return h < 0.62 ? vec3(1.0, 0.72, 0.42) : (h < 0.9 ? vec3(0.45, 0.8, 1.0) : vec3(1.0, 0.35, 0.8));
}
// The shop at p (in shops) along the face of normal n, 'into' the block (world units)
const float PITCH = ${f(STREET_GRID.pitch)};
float shopHash(float p, float into, float n) {
  return hash(vec2(floor(p), 2.0 * floor(into / PITCH + 0.5) + n));
}
`

// The normal and the tower are `flat`: they seed the window hashes, which turn interpolation's rounding into speckle (#2323).
const towerVaryings = /* glsl */ `
varying vec3 vCityPos;
flat varying vec3 vCityNormal;
flat varying vec4 vCityTower; // x: seed, y: base, z: top of this box, w: its look
varying float vCityAcross; // -0.5 to 0.5 across the face
varying float vGridLit;
`

/**
 * The lift's tower lights up by night, floor by floor from the street, as the car climbs past it: a picture of its own on a
 * phone (#2945). Its seed, over any hash's 1, then when (seconds before the lockdown) and how fast (units a second).
 */
const PARTY = { seed: 1.3, before: 9.9, speed: 400 } as const

// The towers are unit boxes scaled per instance in world space, their walls axis-aligned: the object normal names the face.
const towerVertexBody = /* glsl */ `
vCityPos = (instanceMatrix * vec4(transformed, 1.0)).xyz;
vCityNormal = normal;
vCityAcross = dot(transformed.zx, abs(normal.xz));
vCityTower = vec4(fract(sin(dot(aTower.xy, vec2(12.9898, 78.233))) * 43758.5453), aTower.z, instanceMatrix[3].y + instanceMatrix[1].y, aTower.w);
#ifndef CITY_SUNRISE
if (aTower.xy == vec2(${RIDE_TOWERS[0].x.toFixed(1)}, ${RIDE_TOWERS[0].z.toFixed(1)})) vCityTower.x = ${f(PARTY.seed)};
#endif
vGridLit = gridLit(aTower.xy);
`

/** By facade (`FACADE`): a window's cell in world units and its half size in it. Built out here: a nested template would ship unminified. */
const BAY_LIST = BAYS.map((bay) => `vec4(${bay})`).join()

const towerFragmentHead = /* glsl */ `
${SHOPS}
${surgeGlsl}
uniform float uDance;
uniform float uLockdownAge;
uniform float uBars;
// By facade: its windows, and the wall's colour by day
const vec4 BAYS[4] = vec4[4](${BAY_LIST});
const vec3 WALLS[4] = vec3[4](vec3(0.66, 0.53, 0.42), vec3(0.5, 0.47, 0.47), vec3(0.52, 0.23, 0.15), vec3(0.2, 0.26, 0.42));
// The street level, two storeys of shopfronts: p along the wall and up it, in shops (the lowest 0.15 is in the ground)
vec3 cityShops(vec2 p, float h) {
  float x = fract(p.x);
  vec3 sign = cityTint(0.3 + 0.7 * h);
  sign *= sign;
  // Goods on shelves in a warm window, a door to one side
  vec2 shelf = p * vec2(12.0, 6.0);
  float goods = step(fract(shelf.y), 0.25 + 0.5 * hash(floor(shelf))) * step(0.12, fract(shelf.x)) * step(p.y, 0.5);
  vec3 front = vec3(1.0, 0.72, 0.42) * (0.1 + 0.55 * p.y) * (1.0 - 0.55 * goods) * step(0.01, abs(abs(x - 0.8) - 0.1));
  // The striped awning, lit from under, and the sign over it
  front = mix(front, mix(sign, vec3(0.7), step(0.5, fract(x * 7.0))) * (1.0 - p.y), step(0.63, p.y));
  float letter = step(0.25, fract(p.x * 11.0)) * step(0.3, hash(floor(p.xx * 11.0))) * step(abs(x - 0.5), 0.36);
  front = mix(front, sign * (0.06 + 0.8 * letter * step(abs(p.y - 0.865), 0.047)), step(0.76, p.y));
  // Some shut for the night
  return front * step(abs(x - 0.5), 0.47) * (h < 0.8 ? 1.0 : 0.15);
}
`

// Lit windows by storey and bay, a share of them per tower; past a few pixels a window fades to the facade's average
// glow so the far towers shimmer neither in nor out. Some towers wear a cool rim at the roof line for the dark rule.
// Grid Down (#1406): the windows, lanterns and rim go out with the tower's block; on the generator (the hero tower) a few floors
// and the rim stay lit. In the dark (#2099) a moonlit roof line (never under 1.5 px, so the far skyline doesn't shimmer)
// and steady red aircraft lamps on tall towers' corners (faded before they go sub-pixel) keep it readable.
// Close up (#2323) a window is a room in a frame with a sill, or dark glass holding the sky, and the lowest two storeys
// are shopfronts; both fade by `fwidth` to the plain grid, and go out with the block, the shops
// first: their lettering is the finest detail.
const towerFragmentBody = /* glsl */ `
{
  float seed = fract(vCityTower.x);
  int facade = int(vCityTower.w) % int(${f(PART.trim)});
  float trim = step(${f(PART.trim)}, vCityTower.w);
  float lantern = step(${f(PART.lantern)}, vCityTower.w);
  float upright = 1.0 - step(0.5, abs(vCityNormal.y));
  float wall = upright * (1.0 - trim);
  // The face's own axes: along the wall, up, into it
  bool facesX = abs(vCityNormal.x) > 0.5;
  vec3 pos = facesX ? vCityPos.zyx : vCityPos;
  vec3 ray = pos - (facesX ? cameraPosition.zyx : cameraPosition);
  pos.y -= vCityTower.y;
  vec4 bay = BAYS[facade];
  vec2 cellUv = pos.xy / bay.xy;
  vec2 cell = floor(cellUv);
  vec2 f = fract(cellUv);
  // Brick has its windows in pairs
  if (facade == 2) f.x += 0.12 - 0.24 * mod(cell.x, 2.0);
  float pane = step(abs(f.x - 0.5), bay.z) * step(abs(f.y - 0.5), bay.w);
  float salt = seed * 113.0 + dot(vCityNormal.xz, vec2(12.9898, 78.233));
  // Offices light by the run of windows, homes by the window
  float h = hash((facade % 2 == 1 ? floor(cell / vec2(4.0, 1.0)) : cell) + salt);
  bool party = vCityTower.x > 1.0 && cell.y * bay.y < (uLockdownAge + ${f(PARTY.before)}) * ${f(PARTY.speed)};
  float litShare = party ? 1.0 : 0.18 + 0.4 * seed;
#ifdef CITY_SUNRISE
  litShare *= 0.5; // half of them gone home
#endif
  float lit = step(1.0 - litShare, h);
  vec3 tint = cityTint(fract(h * 91.0));
  // A long chain's level meters (#2619): twelve storeys each, a bar to a few bays, blue to violet: neither the drones' cyan nor the bots' pink
  vec2 meter = floor(pos.xy / vec2(22.0, ${STOREY.toFixed(1)}));
  float up = fract(meter.y / 12.0);
  float swing = 0.75 + 0.25 * cos(3.14159 * uDance + 6.2832 * hash(vec2(meter.x, salt)));
  float bar = smoothstep(0.0, 0.08, uBars * swing - up);
  vec3 dance = mix(vec3(0.12, 0.1, 1.0), vec3(0.5, 0.1, 1.0), up);
  float px = max(fwidth(cellUv.x), fwidth(cellUv.y));
  float aa = 1.0 - smoothstep(0.25, 0.6, px);
  float close = 1.0 - smoothstep(0.05, 0.14, px);
  // Glazing bars, in the meters' panes too: no pane of glass is wider than about 6% of the frame
  pane *= mix(1.0, smoothstep(0.01, 0.04, min(abs(f.x - 0.5), abs(f.y - 0.62))), close);
  vec3 stone = WALLS[facade] * (0.8 + 0.4 * fract(seed * 5.0));
  // The city's glow by the way a face looks, so a pier, a ledge and the wall behind them part
  vec3 wallTint = stone * vec3(0.12, 0.11, 0.2) * (0.95 + dot(vCityNormal, vec3(0.22, 0.4, 0.12)));
  float look = ray.y / bay.y / abs(ray.z);
  // Brighter towards the lamp on the back wall, a blind part way down
  float light = party ? 1.0 : mix(clamp(f.y + look * 9.0, 0.3, 1.0), 0.3, step(1.1 - fract(h * 37.0), f.y));
  vec3 room = mix(vec3(0.045, 0.05, 0.12) * f.y, tint * light, lit);
  vec3 windows = mix(vec3(1.0, 0.72, 0.42) * litShare * 0.33, pane * mix(tint * lit, room, close), aa);
  float below = vCityTower.z - vCityPos.y;
  float rim = wall * step(0.55, seed) * step(below, 2.5);
#ifdef CITY_GENERATOR
  windows *= mix(step(0.78, hash(vec2(cell.y, seed * 7.0))), 1.0, vGridLit);
#else
  windows *= vGridLit;
  rim *= vGridLit;
  float rowPx = fwidth(vCityPos.y);
  float roofLine = step(below, max(1.6, 1.5 * rowPx));
  float lamp = step(220.0, vCityTower.z - vCityTower.y) * step(0.43, abs(vCityAcross)) * step(abs(below - 3.5), 1.5) * (1.0 - smoothstep(0.8, 1.6, rowPx));
  totalEmissiveRadiance += (1.0 - vGridLit) * wall * (vec3(0.27, 0.342, 0.558) * roofLine + vec3(3.0, 0.18, 0.09) * lamp);
#endif
#ifdef CITY_SUNRISE
  windows *= 0.6;
  dance *= 0.3; // the long chain's meters show in dark glass by day
#endif
  // By torchlight in the blackout; the wall behind dims, so a target stands out as well as before
  windows = mix(windows, dance * mix(0.3, pane, aa) * mix(0.15, 0.6, vGridLit), bar);
  // The wall itself (#2104): dim round the panes, paler on the trim, so near windows and
  // the signs read as on a tower, not as pale panels floating against the night sky; dimmer in the blackout.
  // A roof is laid in sheets
  vec2 sheet = step(fract(vCityPos.xz / 17.0), vec2(0.06));
  float flatTop = 0.55 - 0.25 * max(sheet.x, sheet.y) * close;
  // Close up: a sill under each window, a line at each floor, all of it paler towards the lit street
  float sill = wall * step(abs(f.y - 0.48 + bay.w), 0.02) * step(abs(f.x - 0.5), bay.z + 0.04);
  vec3 glow = wallTint * mix(mix(flatTop, 0.3 + 0.7 * (1.0 - pane) * aa, upright), 1.5, trim) * (1.0 - 0.3 * bar * wall);
  glow *= mix(1.0, 0.65 + 0.7 * exp(-pos.y / 90.0) + 0.9 * sill - 0.5 * wall * step(f.y, 0.05), close);
#ifdef CITY_SUNRISE
  // By the sun the wall is its own colour round dark glass that holds the sky
  float glass = wall * pane * aa;
  diffuseColor.rgb = stone * mix(0.76, 1.0, max(aa, trim)) * (1.0 - 0.8 * glass);
  diffuseColor.rgb *= mix(1.0, 1.0 + 0.25 * sill - 0.3 * step(f.y, 0.05), wall * close);
  roughnessFactor = mix(0.85, 0.16, glass);
  glow = vec3(0.0);
#endif
  float pxShop = max(fwidth(pos.x), fwidth(pos.y)) / 12.0;
  vec2 shop = pos.xy / vec2(22.0, ${(2 * STOREY).toFixed(1)});
  float street = wall * step(shop.y, 1.0) * (1.0 - smoothstep(0.04, 0.12, pxShop)) * vGridLit;
  vec3 shops = cityShops(shop, shopHash(shop.x, pos.z, vCityNormal.x + vCityNormal.z));
  // A lantern is a cage of light, amber or pink
  float cage = mix(0.7, step(0.2, fract(pos.x / 5.0)), aa) * vGridLit * lantern;
  totalEmissiveRadiance += mix(glow * mix(0.8, 1.0, vGridLit) + wall * windows * 1.6, shops, street) + rim * vec3(0.35, 1.19, 1.4)
    + cage * mix(vec3(1.0, 0.5, 0.16), vec3(0.9, 0.2, 0.6), step(0.5, fract(seed * 9.0)))
    + surgeLight(vCityPos, vCityNormal) * (1.0 - 0.6 * pane * aa * wall);
}
`

/** At sunrise the sun's light stops where a tower's shade starts (`sunShade.ts`); `gain`: the light a grazed street throws back. */
const inTheSun = (at: string, normal: string, gain = 1) => /* glsl */ `
float inSun = sunlit(${at}, ${normal});
reflectedLight.directDiffuse *= inSun * ${gain.toFixed(1)};
reflectedLight.directSpecular *= inSun;
`

/**
 * The towers' facade: dark glossy glass that reflects the sky's haze, lit windows on the shared box, out in Grid Down's
 * blackout; `generator`: the hero tower's, which keeps a few floors and its rim lit through it; `sunrise`: by the sun, half the windows off.
 */
export function createTowerMaterial({ generator = false, sunrise = false } = {}): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: 0x1a1a26, roughness: 0.38, metalness: sunrise ? 0 : 0.55 })
  material.defines = { ...material.defines, ...(generator && { CITY_GENERATOR: '' }), ...(sunrise && { CITY_SUNRISE: '' }) }
  patchShader(material, `city-tower-${generator}-${sunrise}`, { ...GRID_UNIFORMS, ...(sunrise && SUN_SHADE), uLockdownAge: LOCKDOWN_AGE, uDance: DANCE, uBars: chainLight.lit }, {
    common: 'attribute vec4 aTower;' + towerVaryings + gridLitGlsl,
    begin_vertex: towerVertexBody,
  }, {
    common: towerVaryings + towerFragmentHead + (sunrise ? sunlitGlsl : ''),
    emissivemap_fragment: towerFragmentBody,
    ...(sunrise && { lights_fragment_begin: inTheSun('vCityPos', 'vCityNormal') }),
  })
  return material
}

/** The signs' map the asphalt mirrors, set by the city that hangs them (`Decorations.tsx`), and its side in texels. */
export const SIGN_MAP: { value: THREE.Texture | null } = { value: null }
const MAP = 128

/**
 * Where the neon hangs, for the street to mirror (#2357): a texel per half block, wrapping round the city's middle, the
 * faces across z half the map on from those across x, their axes swapped. Each holds a sign's colour and, in alpha, how
 * far along its half block it is. Caller disposes.
 */
export function signMap(signs: readonly NeonSign[]): THREE.DataTexture {
  const data = new Uint8Array(MAP * MAP * 4)
  const half = STREET_GRID.pitch / 2
  for (const s of signs) {
    const acrossX = Math.abs(Math.sin(s.yaw)) > 0.5
    const texel = (v: number) => (Math.floor(v / half) + (acrossX ? 0 : MAP / 2)) & (MAP - 1)
    const along = acrossX ? s.z : s.x
    const rgb = NEON_RGB[s.color]
    data.set([rgb >> 16, rgb >> 8, rgb, (along / half - Math.floor(along / half)) * 255], (texel(along) * MAP + texel(acrossX ? s.x : s.z)) * 4)
  }
  const map = new THREE.DataTexture(data, MAP, MAP)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  return map
}

const asphaltVertexHead = /* glsl */ `
varying vec3 vStreetPos;
varying float vGridLit;
${gridLitGlsl}
`

const asphaltVertexBody = /* glsl */ `
vStreetPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vGridLit = gridLit(vStreetPos.xz);
`

// The light the buildings throw on the street. `streetLight` is one pair of walls, those either side of the street that
// runs along p.y: a pool at the foot of each shop, and the shops and signs mirrored where the ray, turned up by the wet
// road, meets the wall, smeared up its height. Shops narrower than a few pixels fade to their average.
const asphaltFragmentHead = /* glsl */ `
varying vec3 vStreetPos;
varying float vGridLit;
uniform sampler2D uSigns;
uniform float uLockdownAge;
${SHOPS}
${surgeGlsl}
const float HALF = ${f(STREET_GRID.street / 2)};
const float WALL = HALF + 4.0;
// How far from a street's centre line, by side
vec2 fromStreet(vec2 p) {
  return mod(p, PITCH) - PITCH * 0.5;
}
// At p.y along the wall of the block at p.x, whose face looks along n; none where another street crosses
vec3 shopLight(vec2 p, float n) {
  float u = p.y / 22.0;
  float h = shopHash(u, p.x, n);
  vec3 sign = cityTint(0.3 + 0.7 * h);
  vec3 shop = (vec3(0.18, 0.1, 0.05) + sign * sign * 0.56) * (h < 0.8 ? 1.0 : 0.15) * smoothstep(0.5, 0.3, abs(fract(u) - 0.5));
  return mix(shop, vec3(0.3, 0.2, 0.24), smoothstep(0.2, 0.7, fwidth(u)));
}
vec3 streetLight(vec2 p, vec3 ray, float wet, float map) {
  float side = fromStreet(p).x;
  float n = ray.x < 0.0 ? -1.0 : 1.0;
  float t = (WALL * n - side) / (ray.x + 1e-4 * n);
  vec2 hit = p + ray.xz * t;
  float up = abs(ray.y * t);
  vec2 lot = hit / PITCH * 2.0;
  vec4 neon = texture2D(uSigns, (floor(lot) + 0.5) / ${MAP.toFixed(1)} + map);
  float width = 7.0 + fwidth(hit.y);
  float d = (fract(lot.y) - neon.a) * PITCH * 0.5 / width;
  vec2 block = smoothstep(HALF - 4.0, WALL, abs(fromStreet(vec2(p.y, hit.y))));
  return shopLight(p, -sign(side)) * exp(-abs(WALL - abs(side)) / 11.0) * block.x * 0.3
    + (shopLight(hit, -n) * exp(-up / 24.0) + neon.rgb * exp(-d * d) * 14.0 / width * exp(-up / 90.0)) * block.y * wet * step(abs(side), WALL);
}
`

// Streets run along x and z every pitch, offset half a pitch so the blocks centre on the grid points the towers use. The
// centre line is solid: dashes strobe under the rails. The light goes out with the block in Grid Down, and turns red
// round the highway in the lockdown (#2291); a sheen of the city's haze lies over it, and it is brighter from afar, so
// from above the streets are lines of light.
const asphaltColour = /* glsl */ `
float streetMask;
float puddle;
{
  vec2 p = vStreetPos.xz;
  vec2 fromCentre = abs(fromStreet(p));
  vec2 onBlock = step(vec2(HALF), fromCentre);
  streetMask = 1.0 - onBlock.x * onBlock.y;
  float aa = 1.0 - smoothstep(0.6, 2.0, fwidth(p.x) + fwidth(p.y));
  // A kerb band on the block side of each street, a crossing's bars at each corner, the amber centre line between them
  float kerb = (1.0 - streetMask) * step(min(fromCentre.x, fromCentre.y), HALF + 3.0);
  vec2 bars = step(abs(fromCentre.yx - HALF - 9.0), vec2(5.0)) * step(0.5, fract(p / 8.0)) * (1.0 - onBlock);
  vec2 line = step(abs(fromCentre - 1.6), vec2(0.6)) * step(vec2(HALF + 18.0), fromCentre.yx);
  float pale = max(kerb, max(bars.x, bars.y));
  float paint = max(pale, max(line.x, line.y)) * aa;
  puddle = smoothstep(0.1, 0.5, sin(p.x * 0.09 + 2.0 * sin(p.y * 0.05)) * sin(p.y * 0.07 + 2.0 * sin(p.x * 0.04)));
  diffuseColor.rgb *= mix(1.6, 0.75, streetMask) * mix(1.0, 0.85 + 0.3 * hash(floor(p / 3.0)), aa);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.6, 0.38, 0.08), vec3(0.3, 0.29, 0.34), pale), paint);
  vec3 ray = vStreetPos - cameraPosition;
  float far = length(ray);
  ray /= far;
  float wet = mix(0.35, 1.0, puddle) * (1.0 + 0.75 * ray.y);
  vec3 light = streetLight(p, ray, wet, 0.0) + streetLight(p.yx, ray.zyx, wet, 0.5);
  light = (light + vec3(0.065, 0.04, 0.105) * streetMask) * (1.0 + smoothstep(120.0, 500.0, far));
  float red = clamp(uLockdownAge / 0.6, 0.0, 1.0) * smoothstep(620.0, 200.0, distance(p, vec2(${CROSSING_X.toFixed(1)}, ${f(HIGHWAY.from.z)})));
  light = mix(light, vec3(1.0, 0.05, 0.03) * (0.1 * wet + dot(light, vec3(0.6))), red);
#ifdef CITY_SUNRISE
  diffuseColor.rgb *= mix(3.6, 2.4, streetMask);
  light *= 0.4;
#else
  // In the blackout the moon lies on the wet streets, less on the pavements
  totalEmissiveRadiance += (1.0 - vGridLit) * vec3(0.022, 0.034, 0.055) * (1.0 + 2.0 * wet * streetMask);
#endif
  totalEmissiveRadiance += light * (1.0 + paint) * vGridLit + surgeLight(vStreetPos, vec3(0.0, 1.0, 0.0));
}
`

/** The low sun only grazes the street: how much more of it the wet asphalt throws back. */
const STREET_SUN = 2.5

// Wet: the streets nearly a mirror for the sky's haze, the pavements rougher
const asphaltRoughness = /* glsl */ `roughnessFactor = mix(0.62, mix(0.22, 0.06, puddle), streetMask);`

/** The city's ground: wet asphalt streets that mirror the shops and signs, and pale pavement blocks, on the vertex-coloured terrain (`COLOR_RAMP`); at sunrise the sun down the avenues, between the towers' shadows. */
export function createAsphaltMaterial(atmosphere: Pick<AtmosphereConfig, 'sunlit'>): THREE.MeshStandardMaterial {
  const sunrise = !!atmosphere.sunlit
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: sunrise ? 0 : 0.35 })
  if (sunrise) material.defines = { ...material.defines, CITY_SUNRISE: '' }
  patchShader(material, `city-street-${sunrise}`, { ...(sunrise && SUN_SHADE), uSigns: SIGN_MAP, uLockdownAge: LOCKDOWN_AGE, ...GRID_UNIFORMS }, {
    common: asphaltVertexHead,
    begin_vertex: asphaltVertexBody,
  }, {
    common: asphaltFragmentHead + (sunrise ? sunlitGlsl : ''),
    color_fragment: asphaltColour,
    roughnessmap_fragment: asphaltRoughness,
    ...(sunrise && { lights_fragment_begin: inTheSun('vStreetPos', 'vec3(0.0)', STREET_SUN) }),
  })
  return material
}
