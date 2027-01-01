import type { ChainLight } from '../../shared/chainLight.hot'
import type { Color, Material } from 'three'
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

/** A GLSL float. */
// Named `f` so `glslMinify.mjs` (NUMBER_HELPERS) shortens the locals; a bare `${X}` in a template stops that.
const f = (n: number) => n.toFixed(1)

const beams = /* glsl */ `
{
  float turn = atan(beamAt.z - ${f(LIGHTHOUSE.z)}, beamAt.x - ${f(LIGHTHOUSE.x)}) * 1.90986 + 6.0 + uTurn * 0.15;
  float beam = clamp(uBeam - mod(floor(turn), 4.0), 0.0, 1.0) * smoothstep(0.4, 0.2, abs(fract(turn) - 0.5));
  beamLit = outgoingLight * mix(vec3(1.0 - 0.12 * uBeam), vec3(0.5, 1.1, 0.95), beam) + vec3(0.0, 0.12, 0.09) * beam;
}
`

const glowLit = /* glsl */ `
{
  float faceUp = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  outgoingLight = mix(outgoingLight + min(diffuseColor.rgb, 1.0) * uCloudGlow * (1.0 - smoothstep(-0.5, 0.1, faceUp)), beamLit, smoothstep(0.05, 0.3, faceUp));
}
`

/**
 * The beams over `material`, whose shader has its point in the world as the GLSL `at`. With `cloudGlow`, on a lit material: the
 * light the cloud sea throws up on what faces down, and the beams only on what faces up, so an island's rock keeps its colours (#3173).
 */
export function withBeams<T extends Material>(material: T, { at = 'cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz', cloudGlow }: { at?: string; cloudGlow?: Color } = {}): T {
  const before = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer)
    shader.uniforms.uBeam = chainLight.lit
    shader.uniforms.uTurn = BEAM_TURN
    if (cloudGlow) shader.uniforms.uCloudGlow = { value: cloudGlow }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uBeam, uTurn;${cloudGlow ? '\nuniform vec3 uCloudGlow;' : ''}`)
      .replace('#include <opaque_fragment>', `\nvec3 beamAt=${at},beamLit;${beams}${cloudGlow ? glowLit : 'outgoingLight=beamLit;'}\n#include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => `beam-${cloudGlow ? 'glow-' : ''}${key}`
  return material
}
