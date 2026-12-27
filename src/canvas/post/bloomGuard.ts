/**
 * The bloom reads the whole frame down a mip chain, so one pixel that is NaN or infinite in the HDR buffer (a shader's
 * `normalize` of a zero vector, a `pow` of a negative) comes back as a black frame: the flashes on level 3's flyover
 * (26 Dec), from one sub-pixel jellyfish. This drops such a pixel where the bloom picks up the frame, in its luminance
 * pass, so no single bad pixel can take the screen with it. A comparison with NaN is false, which is the test.
 */
const TEXEL = /vec4 (\w+)\s*=\s*texture2D\(\s*inputBuffer\s*,\s*vUv\s*\);/

/** `source` (postprocessing's luminance fragment shader) with the guard after its read; throws if the read isn't found. */
export function guardLuminance(source: string): string {
  if (!TEXEL.test(source)) throw new Error('bloomGuard: the luminance shader no longer reads `inputBuffer` as expected')
  return source.replace(TEXEL, (read, texel: string) =>
    `${read}if(!(${texel}.r>=0.&&${texel}.g>=0.&&${texel}.b>=0.))${texel}=vec4(0.);${texel}.rgb=min(${texel}.rgb,vec3(64.));`)
}
