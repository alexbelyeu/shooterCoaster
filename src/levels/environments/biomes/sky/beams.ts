import type { ChainLight } from '../../shared/chainLight.hot'
import type { Material } from 'three'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { LIGHTHOUSE } from './config'

/** Game seconds: the billows drift with it. */
export const CLOUD_TIME = { value: 0 }
/** The game seconds the beams turn by, held at 0 under reduced motion. */
const BEAM_TURN = { value: 0 }

/** Once a frame (`Features.tsx`), at `t` game seconds. */
export function setSkyTime(t: number): void {
  CLOUD_TIME.value = t
  BEAM_TURN.value = prefersReducedMotion() ? 0 : t
}

/** A long chain lights the lighthouse: twelve beams turning over the islands and the cloud sea, one in four with each milestone, the day dimmer between them. */
export const chainLight: ChainLight = { lit: { value: 0 }, at: [0, 1, 2, 3, 4] }

/** The beams over `material`, whose shader has its point in the world as the GLSL `at`. */
export function withBeams<T extends Material>(material: T, at = 'cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz'): T {
  const before = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer)
    shader.uniforms.uBeam = chainLight.lit
    shader.uniforms.uTurn = BEAM_TURN
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBeam, uTurn;')
      .replace('#include <opaque_fragment>', /* glsl */ `
vec3 beamAt = ${at};
float turn = atan(beamAt.z - ${LIGHTHOUSE.z}.0, beamAt.x - ${LIGHTHOUSE.x}.0) * 1.90986 + 6.0 + uTurn * 0.15;
float beam = clamp(uBeam - mod(floor(turn), 4.0), 0.0, 1.0) * smoothstep(0.4, 0.2, abs(fract(turn) - 0.5));
outgoingLight = outgoingLight * mix(vec3(1.0 - 0.12 * uBeam), vec3(0.5, 1.1, 0.95), beam) + vec3(0.0, 0.12, 0.09) * beam;
#include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => `beam-${key}`
  return material
}
