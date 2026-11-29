import * as THREE from 'three'

/** Three's direct-light call in each light loop of `lights_fragment_begin`. */
export const RE_DIRECT_CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'
const SKIPPED_CALL = `if ( directLight.visible ) ${RE_DIRECT_CALL}`
/** The point and spot loops sit between these two lines; the directional loop after them always lights. */
const FROM = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'
const TO = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'

/**
 * Skips a point or spot light's BRDF on a pixel it doesn't reach (#1156). The game keeps two lights at intensity 0 most
 * of the time, `ParticleExplosion`'s death flash (every level) and `DarkSections`' muzzle flash, so that the light count,
 * and with it every lit material's program, stays fixed through a level; three still ran the full BRDF for each on
 * every lit pixel. `getPointLightInfo` / `getSpotLightInfo` already set `directLight.visible` false where the light's
 * colour is black (intensity 0), past its distance or outside its cone, and the BRDF of a black light adds nothing, so
 * skipping it changes no pixel. Patches three's chunk once at startup, before any program compiles; idempotent.
 */
export function installDarkLightSkip(): void {
  const chunks = THREE.ShaderChunk as Record<string, string>
  const source = chunks.lights_fragment_begin
  const from = source.indexOf(FROM)
  const to = source.indexOf(TO)
  if (from < 0 || to < from) return
  const loops = source.slice(from, to)
  if (!loops.includes(RE_DIRECT_CALL) || loops.includes(SKIPPED_CALL)) return
  chunks.lights_fragment_begin = source.slice(0, from) + loops.split(RE_DIRECT_CALL).join(SKIPPED_CALL) + source.slice(to)
}
