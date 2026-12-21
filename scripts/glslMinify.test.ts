import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { RE_DIRECT_CALL } from '../src/canvas/darkLightSkip'
import { minifyGlsl, stripChunkIndent } from './glslMinify.mjs'

const glsl = (body: string) => 'const S = /* glsl */ `' + body + '`\n'

describe('minifyGlsl', () => {
  it('drops comments, indentation and empty lines, keeping one statement per line', () => {
    const src = glsl(`
      // the rim
      uniform float uRim; /* strength */
      void main() {

        gl_FragColor = vec4(1.0); // white
      }
    `)
    expect(minifyGlsl(src)).toBe(glsl('\nuniform float uRim;\nvoid main(){\ngl_FragColor=vec4(1.0);\n}\n'))
  })

  it('keeps preprocessor lines on their own line', () => {
    expect(minifyGlsl(glsl('\n  #ifdef A // a\n    #define B 2\n  #endif\n'))).toBe(glsl('\n#ifdef A\n#define B 2\n#endif\n'))
  })

  it('keeps the spaces and newlines that touch an interpolation', () => {
    const src = glsl('\n  float ${name} = 1.0;\n  ${chunk}\n  x += 1.0;  // c\n')
    expect(minifyGlsl(src)).toBe(glsl('\nfloat ${name} = 1.0;\n${chunk}\nx +=1.0;\n'))
  })

  it('leaves a literal alone when a comment runs into an interpolation or one nests a template', () => {
    const commented = glsl('\n  // was ${old}\n  x;\n')
    const nested = glsl('\n  ${list.map((v) => `float ${v};`).join("")}\n')
    expect(minifyGlsl(commented)).toBe(commented)
    expect(minifyGlsl(nested)).toBe(nested)
  })

  it('reads past quoted strings in an interpolation', () => {
    const src = glsl('\n  // pick one\n  #include <${v >= 154 ? "a}" : \'b\'}>\n')
    expect(minifyGlsl(src)).toBe(glsl('\n#include <${v >= 154 ? "a}" : \'b\'}>\n'))
  })

  it("strips three-stdlib's Sky, whose fragment shader picks an include by version (#2023)", () => {
    const out = minifyGlsl(fs.readFileSync(path.resolve('node_modules/three-stdlib/objects/Sky.js'), 'utf8'))
    expect(out).not.toMatch(/\/\/ (constants for atmospheric scattering|optical length)/)
  })

  it('drops the spaces around punctuation, never beside + - or on a preprocessor line', () => {
    const src = glsl('\n  #define F (x)\n  float d = max( a,  b ) * 2.0 / c;\n  y = a - -b + +c;\n  z = p < q ? r : s;\n')
    expect(minifyGlsl(src)).toBe(glsl('\n#define F (x)\nfloat d=max(a,b)*2.0/c;\ny=a - -b + +c;\nz=p<q?r:s;\n'))
  })

  it('touches only glsl-tagged literals', () => {
    const src = 'const a = `  keep  // this\n`\n' + glsl('\n  x;\n')
    expect(minifyGlsl(src)).toBe('const a = `  keep  // this\n`\n' + glsl('\nx;\n'))
  })

  it('strips every shader in src/ (none falls back to its text as written)', () => {
    const files = execSync('git grep -l "/\\* glsl \\*/" -- src', { encoding: 'utf8' }).trim().split('\n')
    const kept: string[] = []
    for (const file of files) {
      const code = fs.readFileSync(path.resolve(file), 'utf8')
      const out = minifyGlsl(code)
      // Any line still indented, or a `//` comment left, in a tagged literal: the minifier gave up on it (#1022).
      for (const [, body] of out.matchAll(/\/\* glsl \*\/\s*`([^`]*)`/g)) {
        if (/\n[ \t]+[^\s$]|^\s*\/\/|\n\s*\/\//.test(body)) kept.push(file)
      }
    }
    expect(kept).toEqual([])
  })
})

describe('minifyGlsl shortens locals', () => {
  const same = (body: string) => expect(minifyGlsl(glsl(body))).toBe(glsl(body))

  it("a function's parameters and locals, never a swizzle, a call or a global", () => {
    const src = '\nuniform float uTime;\nfloat wave(vec2 spot,out float crest){\nfloat phase=spot.x+uTime,xy=2.0;\ncrest=sin(phase)*xy;\nreturn crest*spot.xy.x;\n}\n'
    expect(minifyGlsl(glsl(src))).toBe(glsl('\nuniform float uTime;\nfloat wave(vec2 a,out float b){\nfloat c=a.x+uTime,d=2.0;\nb=sin(c)*d;\nreturn b*a.xy.x;\n}\n'))
  })

  it("a snippet's bare block, but not what it shares with the program round it", () => {
    expect(minifyGlsl(glsl('\nfloat shade=0.0;\n{\nfloat rim=vRim*${K.toFixed(1)};\nshade=rim;\n}\n'))).toContain('float shade=0.0;\n{\n')
    expect(minifyGlsl(glsl('\n{\nfloat rim=vRim;\nshade=rim;\n}\n'))).toBe(glsl('\n{\nfloat a=vRim;\nshade=a;\n}\n'))
  })

  it('takes no letter the function already uses', () => {
    expect(minifyGlsl(glsl('\n{\nfloat rim=a*b;\nc=rim;\n}\n'))).toBe(glsl('\n{\nfloat d=a*b;\nc=d;\n}\n'))
  })

  it.each([
    ['an outer name read in its own initialiser', '\n{\nfloat fog=fog*2.0;\nshade=fog;\n}\n'],
    ['an outer name used past the inner scope', '\n{\nif(on){\nfloat fog=1.0;\nshade=fog;\n}\nshade=fog;\n}\n'],
    ['a name that is also called', '\n{\nfloat noise=noise(vPos);\n}\n'],
    ['a name a preprocessor line uses', '\n#define LIT rim*2.0\n{\nfloat rim=1.0;\nshade=LIT;\n}\n'],
    ['an #include inside', '\nvoid main(){\nvec3 transformed=position;\n#include <project_vertex>\n}\n'],
    ['an interpolation that may be code', '\n{\nfloat rim=1.0;\n${body}\n}\n'],
  ])('leaves %s', (_, body) => same(body))
})

describe('stripChunkIndent', () => {
  it("drops the tabs after each newline escape of three's chunk strings, nothing else", () => {
    const src = 'var a = "\\n#ifdef A\\n\\tfloat x = f( y );\\n\\t\\t#include <b>\\n#endif";\nvar b = "\\\\n\\t";'
    expect(stripChunkIndent(src)).toBe('var a = "\\n#ifdef A\\nfloat x = f( y );\\n#include <b>\\n#endif";\nvar b = "\\\\n\\t";')
  })

  // `darkLightSkip.ts` and `aerialFog.ts` patch three's chunks by finding these lines.
  it("keeps every line the game's chunk patches look for", () => {
    const three = fs.readFileSync(path.resolve('node_modules/three/build/three.module.js'), 'utf8')
    const stripped = stripChunkIndent(three)
    for (const line of [RE_DIRECT_CALL, '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )', 'mix( gl_FragColor.rgb, fogColor, fogFactor )']) {
      expect(stripped.includes(JSON.stringify(line).slice(1, -1))).toBe(true)
    }
  })
})
