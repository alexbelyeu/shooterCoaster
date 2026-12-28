import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import ts from 'typescript'
import { RE_DIRECT_CALL } from '../src/canvas/darkLightSkip'
import { joinGlslLines, minifyGlsl, NUMBER_HELPERS, stripChunkIndent } from './glslMinify.mjs'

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
    expect(minifyGlsl(src)).toBe(glsl('\nuniform float uRim;\nvoid main(){\ngl_FragColor=vec4(1.);\n}\n'))
  })

  it('keeps preprocessor lines on their own line', () => {
    expect(minifyGlsl(glsl('\n  #ifdef A // a\n    #define B 2\n  #endif\n'))).toBe(glsl('\n#ifdef A\n#define B 2\n#endif\n'))
  })

  it('keeps the spaces and newlines that touch an interpolation', () => {
    const src = glsl('\n  float ${name} = 1.0;\n  ${chunk}\n  x += 1.0;  // c\n')
    expect(minifyGlsl(src)).toBe(glsl('\nfloat ${name} = 1.;\n${chunk}\nx +=1.;\n'))
  })

  it('tightens a line up to its interpolation, not beside it nor in a preprocessor line', () => {
    const src = glsl('\n  a = max( b, c ) - ${n} * 2.0;\n  #define F (x) ${n}\n')
    expect(minifyGlsl(src)).toBe(glsl('\na=max(b,c)- ${n} * 2.;\n#define F (x) ${n}\n'))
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
    expect(minifyGlsl(src)).toBe(glsl('\n#define F (x)\nfloat d=max(a,b)*2./c;\ny=a - -b + +c;\nz=p<q?r:s;\n'))
  })

  it("drops a number's idle zeros, but not where an interpolation may go on with it", () => {
    const src = glsl('\n  a = vec4(0.25, 10.0, 0.0, 1.05) - (b + 20.5) + c.x0;\n  d = 1.0${more};\n')
    expect(minifyGlsl(src)).toBe(glsl('\na=vec4(.25,10.,.0,1.05)-(b+20.5)+c.x0;\nd=1.0${more};\n'))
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
    const src = '\nuniform float uTime;\nfloat wave(vec2 spot,out float crest){\nfloat phase=spot.x+uTime,xy=2.;\ncrest=sin(phase)*xy;\nreturn crest*spot.xy.x;\n}\n'
    expect(minifyGlsl(glsl(src))).toBe(glsl('\nuniform float uTime;\nfloat wave(vec2 a,out float b){\nfloat c=a.x+uTime,d=2.;\nb=sin(c)*d;\nreturn b*a.xy.x;\n}\n'))
  })

  it("a snippet's bare block, but not what it shares with the program round it", () => {
    expect(minifyGlsl(glsl('\nfloat shade=0.;\n{\nfloat rim=vRim*${K.toFixed(1)};\nshade=rim;\n}\n'))).toContain('float shade=0.;\n{\n')
    expect(minifyGlsl(glsl('\n{\nfloat rim=vRim;\nshade=rim;\n}\n'))).toBe(glsl('\n{\nfloat a=vRim;\nshade=a;\n}\n'))
  })

  it('takes no letter the function already uses', () => {
    expect(minifyGlsl(glsl('\n{\nfloat rim=a*b;\nc=rim;\n}\n'))).toBe(glsl('\n{\nfloat d=a*b;\nc=d;\n}\n'))
  })

  it('takes no parameter from `(void)`, nor an unnamed one', () => {
    expect(minifyGlsl(glsl('\nvoid main(void){\nfloat rim=1.;\ngl_FragColor=vec4(rim);\n}\n'))).toBe(glsl('\nvoid main(void){\nfloat a=1.;\ngl_FragColor=vec4(a);\n}\n'))
    same('\nfloat one(vec2){\nreturn 1.;\n}\n')
  })

  it.each(['x.toFixed(2)', '(A * (b[0] + 1)).toFixed(3)', '(-Math.sin(A)).toFixed(4)', 'P[1].toFixed()', 'f((2 * A) / B)', 'glslVec3([A.x, A.y, 1])', 'glslColor(P.mat)'])(
    'past the number ${%s}',
    (expr) => expect(minifyGlsl(glsl('\n{\nfloat rim=${' + expr + '};\nshade=rim;\n}\n'))).toBe(glsl('\n{\nfloat a=${' + expr + '};\nshade=a;\n}\n')),
  )

  it('drops the spaces between a number `${…}` and its operators, never making a `--` of a negative one (#2655)', () => {
    const src = glsl('\na = b * ${f(x)} * (c - d), ${f(y)} + ${f(x)} - d;\ne = b - ${f(x)} - ${f(y)} - -c;\ng = b * ${code} * c;\n')
    expect(minifyGlsl(src)).toBe(glsl('\na=b*${f(x)}*(c-d),${f(y)}+${f(x)}-d;\ne=b - ${f(x)} - ${f(y)} - -c;\ng=b* ${code} * c;\n'))
  })

  it.each(['f(x) + code(y)', 'code(y) + f(x)', 'f(x) + f(y)', 'code(y) + x.toFixed(2)', 'x.toFixed(2) + code(y)', 'on ? code(y) : x.toFixed(2)', 'code(f(x))', 'half(x)'])(
    'never past ${%s}, which may be code',
    (expr) => same('\n{\nfloat rim=1.;\nshade=${' + expr + '};\n}\n'),
  )

  it.each([
    ['an outer name read in its own initialiser', '\n{\nfloat fog=fog*2.;\nshade=fog;\n}\n'],
    ['an outer name used past the inner scope', '\n{\nif(on){\nfloat fog=1.;\nshade=fog;\n}\nshade=fog;\n}\n'],
    ['a name that is also called', '\n{\nfloat noise=noise(vPos);\n}\n'],
    ['a name a preprocessor line uses', '\n#define LIT rim*2.\n{\nfloat rim=1.;\nshade=LIT;\n}\n'],
    ['an #include inside', '\nvoid main(){\nvec3 transformed=position;\n#include <project_vertex>\n}\n'],
    ['an interpolation that may be code', '\n{\nfloat rim=1.;\n${body}\n}\n'],
  ])('leaves %s', (_, body) => same(body))

  it("shortens past the chunks that end a fragment shader, but for the names they use (#2520)", () => {
    const body = (rim: string) => `\nvoid main(){\nfloat ${rim}=1.;\nfloat fogFactor=${rim};\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}\n`
    expect(minifyGlsl(glsl(body('rim')))).toBe(glsl(body('a')))
  })

  it("shortens past the chunk that ends a vertex shader, but for the names it uses (#2655)", () => {
    const body = (at: string) => `\nvoid main(){\nvec3 ${at}=position*2.;\nvec4 mvPosition=viewMatrix*vec4(${at},1.);\ngl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}\n`
    expect(minifyGlsl(glsl(body('head')))).toBe(glsl(body('a')))
  })
})

describe('joinGlslLines (#2520)', () => {
  it('joins statements, never onto a preprocessor line or across a `${…}` that may be one', () => {
    const src = glsl('\nuniform float a;\nvoid main(){\n#ifdef A\nb=1.;\n#endif\nc=a\n+b;\n${chunk}\nd=1.;\ne=2.;\n}\n')
    expect(joinGlslLines(src)).toBe(glsl('\nuniform float a;void main(){\n#ifdef A\nb=1.;\n#endif\nc=a\n+b;\n${chunk}\nd=1.;e=2.;}\n'))
  })

  it('declares neighbours of one type together, never across a type, a function or a `${…}`', () => {
    const src = glsl('\nuniform float uA;\nuniform float uB[2];\nuniform vec3 uC;\nvarying vec3 vD;\nfloat f(float a){\nfloat b=max(a,1.);\nfloat c=b;\nvec2 d;\nfloat e=${N};\nfloat g;\nreturn a;\n}\n')
    expect(joinGlslLines(src)).toBe(glsl('\nuniform float uA,uB[2];uniform vec3 uC;varying vec3 vD;float f(float a){float b=max(a,1.),c=b;vec2 d;float e=${N};\nfloat g;return a;}\n'))
  })

  it("joins a literal's first and last lines, and a line whose `${…}` are numbers", () => {
    expect(joinGlslLines(glsl('float a;\nfloat b=${N.toFixed(1)};\nfloat c;\nd=${chunk};\ne=1.;'))).toBe(glsl('float a;float b=${N.toFixed(1)};float c;d=${chunk};\ne=1.;'))
    expect(joinGlslLines(glsl('a;\n#define N ${f(n)};\nb;\n#endif'))).toBe(glsl('a;\n#define N ${f(n)};\nb;\n#endif'))
  })

  it('leaves a macro that ends in a brace alone', () => {
    const src = glsl('\n#define OPEN {\nfloat a;\n#define B 2\n')
    expect(joinGlslLines(src)).toBe(src)
  })
})

/** What `NUMBER_HELPERS` may be in `src/`, whitespace and `toFixed`'s digits aside. Add one only if all it returns is numbers. */
const KNOWN_HELPERS = [
  'f = (n: number) => n.toFixed(N)',
  "glslVec3 = (v: readonly number[]) => `vec3(${v.map((n) => n.toFixed(N)).join(', ')})`",
  'glslColor = (hex: string) => { const c = new THREE.Color(hex) return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})` }',
  'function glslLinear(hex: string): string { const c = new THREE.Color(hex) return `vec3(${c.r.toFixed(N)}, ${c.g.toFixed(N)}, ${c.b.toFixed(N)})` }',
]

/** The unknown declarations (or imports) in a module of the `NUMBER_HELPERS` its template literals call. */
function unknownHelpers(code: string): string[] {
  const called = new Set(NUMBER_HELPERS.filter((name) => code.includes('${' + name + '(')))
  if (!called.size) return []
  const unknown: string[] = []
  const source = ts.createSourceFile('module.tsx', code, ts.ScriptTarget.Latest, true)
  const visit = (node: ts.Node) => {
    const declares =
      ts.isVariableDeclaration(node) || ts.isFunctionDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node) || ts.isImportSpecifier(node) || ts.isImportClause(node)
    if (declares && node.name && ts.isIdentifier(node.name) && called.has(node.name.text)) {
      const text = node.getText(source).replace(/\s+/g, ' ').replace(/toFixed\(\d*\)/g, 'toFixed(N)')
      if (!KNOWN_HELPERS.includes(text)) unknown.push(text)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return unknown
}

describe('the number helpers the minifier trusts by name', () => {
  it('are plain number or colour formatters everywhere in src/', () => {
    const files = execSync('git ls-files -co --exclude-standard -- "src/*.ts" "src/*.tsx"', { encoding: 'utf8' }).trim().split('\n')
    const unknown = files.filter((file) => fs.existsSync(file)).flatMap((file) => unknownHelpers(fs.readFileSync(file, 'utf8')).map((text) => `${file}: ${text}`))
    expect(unknown).toEqual([])
  })

  it.each([
    ['a helper returning shader code', 'const f = (n: number) => `rim * ${n}`'],
    ['a function returning shader code', 'function glslColor(hex: string) { return `rim * ${hex}` }'],
    ['an imported one', "import { f } from './code'"],
    ['a parameter', 'const patch = (f: (n: number) => string) => f(1)'],
  ])('would fail on %s', (_, declaration) => {
    const name = declaration.includes('glslColor') ? 'glslColor' : 'f'
    expect(unknownHelpers(declaration + '\nconst S = `shade=${' + name + '(1)};`\n')).toHaveLength(1)
    expect(unknownHelpers(declaration)).toEqual([])
  })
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
