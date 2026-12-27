import { describe, expect, it } from 'vitest'
import { LuminanceMaterial } from 'postprocessing'
import { guardLuminance } from './bloomGuard'

describe('guardLuminance', () => {
  it("guards the library's own luminance shader, once, right after it reads the frame", () => {
    const source = new LuminanceMaterial(true).fragmentShader
    const guarded = guardLuminance(source)
    expect(guarded).toContain('texel=vec4(0.)')
    expect(guarded.indexOf('texel=vec4(0.)')).toBeLessThan(guarded.indexOf('luminance(texel.rgb)'))
    expect(guarded.split('vec4(0.)').length).toBe(2)
  })
  it('throws when the read it hangs on is gone, so a library upgrade cannot drop the guard silently', () => {
    expect(() => guardLuminance('void main(){gl_FragColor=vec4(1.);}')).toThrow()
  })
})
