import { BlendFunction, Effect } from 'postprocessing'
import { Uniform } from 'three'

/** Widths in CSS pixels: the light edge on the target's outline, then the dark line outside it. */
const LIGHT_PX = 2
const DARK_PX = 1.5

/** Draws the edge round what `installTargetMask` marked in the scene's alpha; after tone mapping, so no world's grade dims it. */
const EDGE = /* glsl */ `
uniform float cssPx;
// From a third solid on, a see-through target is all target: its edge is no fainter, and its middle stays clear.
float targetAt(const in vec2 at) {
  return smoothstep(0.1, 0.35, 1.0 - texture2D(inputBuffer, at).a);
}
float targetWithin(const in vec2 at, const in float px) {
  float most = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7853982;
    most = max(most, targetAt(at + vec2(cos(a), sin(a)) * texelSize * px * cssPx));
  }
  return most;
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float outside = 1.0 - targetAt(uv);
  vec3 c = mix(inputColor.rgb, vec3(0.0), outside * targetWithin(uv, ${(LIGHT_PX + DARK_PX).toFixed(1)}));
  outputColor = vec4(mix(c, vec3(1.0, 0.97, 0.86), outside * targetWithin(uv, ${LIGHT_PX.toFixed(1)})), 1.0);
}
`

export class StandOutEffect extends Effect {
  constructor(private readonly cssHeight: () => number) {
    super('StandOutEffect', EDGE, { blendFunction: BlendFunction.SRC, uniforms: new Map([['cssPx', new Uniform(1)]]) })
  }

  override setSize(_width: number, height: number) {
    this.uniforms.get('cssPx')!.value = height / this.cssHeight()
  }
}
