import { BlendFunction, Effect } from 'postprocessing'
import type { Uniform, WebGLRenderer } from 'three'

/**
 * Stand-out targets (#2770): round what `installTargetMask` marked in the scene's alpha, a light edge 2 CSS pixels wide
 * and a dark line 1.5 wide outside it. It runs after tone mapping, so no world's grade dims it. From a third solid on, a
 * see-through target is all target: its edge is no fainter, and its middle stays clear.
 */
const EDGE = /* glsl */ `
uniform float cssPx;
float target(const in vec2 at) {
  return smoothstep(0.1, 0.35, 1.0 - texture2D(inputBuffer, at).a);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 near = vec2(0.0);
  for (float a = 0.0; a < 6.0; a += 0.7854) {
    vec2 d = vec2(cos(a), sin(a)) * texelSize * cssPx;
    near = max(near, vec2(target(uv + d * 2.0), target(uv + d * 3.5)));
  }
  near *= 1.0 - target(uv);
  outputColor = vec4(mix(inputColor.rgb * (1.0 - near.y), vec3(1.0, 0.97, 0.86), near.x), 1.0);
}
`

export const standOutEffect = (gl: WebGLRenderer) =>
  new Effect('StandOutEffect', EDGE, {
    blendFunction: BlendFunction.SRC,
    // Read at each draw, so the edge keeps its width as the resolution adapts.
    uniforms: new Map([['cssPx', { get value() { return gl.getPixelRatio() } } as Uniform]]),
  })
