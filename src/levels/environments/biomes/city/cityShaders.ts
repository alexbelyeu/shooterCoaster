import * as THREE from 'three'
import { STREET_GRID } from './config'
import { GRID_UNIFORMS, gridLitGlsl } from './gridLights'
import { patchShader } from '../../shared/patchShader'

/**
 * Neon Metropolis's two patched materials (#323), the towers' window grid and the wet asphalt with its street grid, and
 * the GLSL its other shaders share. Both materials work in world units from the fragment's world position, so every tower and street matches at any scale.
 */

export const HASH = /* glsl */ `
float cityHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
`

/** A quad with its `vUv`: the Big Screen's and Grid Down's arc's. */
export const quadVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

// The normal and the tower are `flat`: they seed the window hashes, which turn interpolation's rounding into speckle (#2323).
const towerVaryings = /* glsl */ `
varying vec3 vCityPos;
flat varying vec3 vCityNormal;
flat varying vec3 vCityTower; // x: seed, y: base, z: top
varying float vCityAcross; // -0.5 to 0.5 across the face
varying float vGridLit;
`

// The towers are an axis-aligned unit box scaled per instance in world space: the object normal names the face.
const towerVertexBody = /* glsl */ `
vCityPos = (instanceMatrix * vec4(transformed, 1.0)).xyz;
vCityNormal = normal;
vCityAcross = dot(transformed.zx, abs(normal.xz));
vCityTower = vec3(
  fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453),
  instanceMatrix[3].y,
  instanceMatrix[3].y + instanceMatrix[1].y
);
vGridLit = gridLit(instanceMatrix[3].xz);
`

const towerFragmentHead = /* glsl */ `
${HASH}
// A window bay's width and a storey's height (world units)
const vec2 BAY = vec2(11.0, 13.0);
// Mostly warm, some cold as a television, a few pink
vec3 cityTint(float h) {
  return h < 0.62 ? vec3(1.0, 0.72, 0.42) : (h < 0.9 ? vec3(0.45, 0.8, 1.0) : vec3(1.0, 0.35, 0.8));
}
// The street level, two storeys of shopfronts: p along the wall and up it, in shops (the lowest 0.15 is in the ground)
vec3 cityShops(vec2 p, float salt) {
  float x = fract(p.x);
  float h = cityHash(vec2(floor(p.x), salt));
  vec3 sign = cityTint(0.3 + 0.7 * h);
  sign *= sign;
  // Goods on shelves in a warm window, a door to one side
  vec2 shelf = p * vec2(12.0, 6.0);
  float goods = step(fract(shelf.y), 0.25 + 0.5 * cityHash(floor(shelf))) * step(0.12, fract(shelf.x)) * step(p.y, 0.5);
  vec3 front = vec3(1.0, 0.72, 0.42) * (0.1 + 0.55 * p.y) * (1.0 - 0.55 * goods) * step(0.01, abs(abs(x - 0.8) - 0.1));
  // The striped awning, lit from under, and the sign over it
  front = mix(front, mix(sign, vec3(0.7), step(0.5, fract(x * 7.0))) * (1.0 - p.y), step(0.63, p.y));
  float letter = step(0.25, fract(p.x * 11.0)) * step(0.3, cityHash(floor(p.xx * 11.0))) * step(abs(x - 0.5), 0.36);
  front = mix(front, sign * (0.06 + 0.8 * letter * step(abs(p.y - 0.865), 0.047)), step(0.76, p.y));
  // Some shut for the night
  return front * step(abs(x - 0.5), 0.47) * (h < 0.8 ? 1.0 : 0.15);
}
`

// Lit windows by storey and bay, a share of them per tower; past a few pixels a window fades to the facade's average
// glow so the far towers shimmer neither in nor out. Some towers wear a cool rim at the roof line for the dark rule.
// Grid Down (#1406): the windows and rim go out with the tower's block; on the generator (the hero tower) a few floors
// and the rim stay lit. In the dark (#2099) a moonlit roof line (never under 1.5 px, so the far skyline doesn't shimmer)
// and steady red aircraft lamps on tall towers' corners (faded before they go sub-pixel) keep it readable.
// Close up (#2323) a window is a room in a frame with a sill, or dark glass holding the sky, and the lowest two storeys
// are shopfronts; both fade by `fwidth` to the plain grid, and go out with the block, the shops
// first: their lettering is the finest detail.
const towerFragmentBody = /* glsl */ `
{
  float seed = vCityTower.x;
  float wall = 1.0 - step(0.5, abs(vCityNormal.y));
  // The face's own axes: along the wall, up, into it
  bool facesX = abs(vCityNormal.x) > 0.5;
  vec3 pos = facesX ? vCityPos.zyx : vCityPos;
  vec3 ray = pos - (facesX ? cameraPosition.zyx : cameraPosition);
  pos.y -= vCityTower.y;
  vec2 cellUv = pos.xy / BAY;
  vec2 cell = floor(cellUv);
  vec2 f = fract(cellUv);
  float pane = step(abs(f.x - 0.5), 0.32) * step(abs(f.y - 0.53), 0.25);
  float salt = seed * 113.0 + dot(vCityNormal.xz, vec2(12.9898, 78.233));
  float h = cityHash(cell + salt);
  float litShare = 0.18 + 0.4 * seed;
  float lit = step(1.0 - litShare, h);
  vec3 tint = cityTint(cityHash(cell.yx + seed * 71.0));
  float px = max(fwidth(cellUv.x), fwidth(cellUv.y));
  float aa = 1.0 - smoothstep(0.25, 0.6, px);
  float close = 1.0 - smoothstep(0.05, 0.14, px);
  float pick = fract(h * 37.0);
  const vec3 wallTint = vec3(0.045, 0.05, 0.12);
  vec2 look = ray.xy / BAY / abs(ray.z);
  // The lamp on the back wall, someone at home halfway in (in some), a blind part way down
  vec2 back = clamp(f + look * 9.0, 0.0, 1.0) - vec2(0.5, 0.95);
  vec2 who = f + look * 4.0 - vec2(2.0 * pick, 0.56);
  float body = max(step(length(who), 0.08), step(abs(who.x), 0.12) * step(who.y, -0.08));
  float light = mix((0.16 + 0.95 / (1.0 + 9.0 * dot(back, back))) * (1.0 - 0.85 * body), 0.3, step(1.1 - pick, f.y));
  vec3 room = mix(wallTint * f.y, tint * light, lit) * smoothstep(0.01, 0.04, min(abs(f.x - 0.5), abs(f.y - 0.62)));
  vec3 windows = mix(vec3(1.0, 0.72, 0.42) * litShare * 0.33, pane * mix(tint * lit, room, close), aa);
  float below = vCityTower.z - vCityPos.y;
  float rim = step(0.55, seed) * step(below, 2.5);
  float edge = abs(vCityAcross);
#ifdef CITY_GENERATOR
  windows *= mix(step(0.78, cityHash(vec2(cell.y, seed * 7.0))), 1.0, vGridLit);
#else
  windows *= vGridLit;
  rim *= vGridLit;
  float rowPx = fwidth(vCityPos.y);
  float roofLine = step(below, max(1.6, 1.5 * rowPx));
  float lamp = step(220.0, vCityTower.z - vCityTower.y) * step(0.43, edge) * step(abs(below - 3.5), 1.5) * (1.0 - smoothstep(0.8, 1.6, rowPx));
  totalEmissiveRadiance += (1.0 - vGridLit) * wall * (vec3(0.27, 0.342, 0.558) * roofLine + vec3(3.0, 0.18, 0.09) * lamp);
#endif
  // The wall itself (#2104): a dim frame round the panes and lit corners (never under 1.5 px), so near windows and the
  // signs read as on a tower, not as pale panels floating against the night sky; dimmer in the blackout.
  float edgePx = fwidth(edge);
  float cornerW = 0.5 - max(0.012, 1.5 * edgePx);
  float corner = smoothstep(cornerW - edgePx, cornerW, edge);
  vec3 facade = wallTint * (0.3 + 0.7 * (1.0 - pane) * aa + 2.0 * corner);
  // Close up: a sill under each window, a line at each floor, the wall paler towards the lit street
  float sill = step(abs(f.y - 0.25), 0.02) * step(abs(f.x - 0.5), 0.36);
  facade *= mix(1.0, 0.65 + 0.7 * exp(-pos.y / 90.0) + 0.9 * sill - 0.5 * step(f.y, 0.05), close);
  float street = step(cell.y, 1.0) * (1.0 - smoothstep(0.04, 0.12, px)) * vGridLit;
  vec3 shops = cityShops(cellUv * 0.5, salt);
  totalEmissiveRadiance += wall * (mix(facade * mix(0.35, 1.0, vGridLit) + windows * 1.6, shops, street) + rim * vec3(0.35, 1.19, 1.4));
}
`

/**
 * The towers' facade: dark glossy glass that reflects the sky's haze, lit windows on the shared box, out in Grid Down's
 * blackout; `generator`: the hero tower's, which keeps a few floors and its rim lit through it.
 */
export function createTowerMaterial({ generator = false } = {}): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: 0x1a1a26, roughness: 0.38, metalness: 0.55 })
  if (generator) material.defines = { CITY_GENERATOR: '' }
  patchShader(material, `city-tower-${generator}`, GRID_UNIFORMS, {
    common: towerVaryings + gridLitGlsl,
    begin_vertex: towerVertexBody,
  }, {
    common: towerVaryings + towerFragmentHead,
    emissivemap_fragment: towerFragmentBody,
  })
  return material
}

const asphaltVertexHead = /* glsl */ `
varying vec3 vStreetPos;
`

const asphaltVertexBody = /* glsl */ `
vStreetPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
`

const asphaltFragmentHead = /* glsl */ `
varying vec3 vStreetPos;
${HASH}
`

// Distance from the nearest street's centre line, per axis: streets run along x and z every pitch, offset half a
// pitch so the blocks centre on the grid points the towers use.
const asphaltColour = /* glsl */ `
float streetMask = 0.0;
{
  const float PITCH = ${STREET_GRID.pitch.toFixed(1)};
  const float HALF = ${(STREET_GRID.street / 2).toFixed(1)};
  vec2 fromCentre = abs(mod(vStreetPos.xz, PITCH) - PITCH * 0.5); // 0 on a street's centre line
  // A kerb band on the block side of each street, the dashed amber centre line down the middle
  vec2 onBlock = step(vec2(HALF), fromCentre);
  streetMask = 1.0 - onBlock.x * onBlock.y;
  float kerb = (1.0 - streetMask) * step(min(fromCentre.x, fromCentre.y), HALF + 4.0);
  // A dash only where the other street isn't crossing
  vec2 dash = step(fromCentre, vec2(1.2)) * step(0.5, fract(vStreetPos.zx / 24.0)) * onBlock.yx;
  float aa = 1.0 - smoothstep(0.6, 2.0, fwidth(vStreetPos.x) + fwidth(vStreetPos.z));
  float grit = 0.85 + 0.3 * cityHash(floor(vStreetPos.xz / 3.0));
  diffuseColor.rgb *= mix(1.6, 0.75, streetMask) * grit;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.18, 0.17, 0.2), kerb * aa);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.38, 0.08), max(dash.x, dash.y) * aa);
}
`

// Wet: the streets nearly a mirror for the sky's haze, the pavements rougher, puddles in the low cells
const asphaltRoughness = /* glsl */ `
{
  float puddle = smoothstep(0.55, 0.7, cityHash(floor(vStreetPos.xz / 40.0)));
  roughnessFactor = mix(0.62, mix(0.22, 0.06, puddle), streetMask);
}
`

/** The city's ground: wet asphalt streets and pale pavement blocks on the vertex-coloured terrain (`COLOR_RAMP`). */
export function createAsphaltMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.35 })
  patchShader(material, 'city-street', {}, {
    common: asphaltVertexHead,
    begin_vertex: asphaltVertexBody,
  }, {
    common: asphaltFragmentHead,
    color_fragment: asphaltColour,
    roughnessmap_fragment: asphaltRoughness,
  })
  return material
}
