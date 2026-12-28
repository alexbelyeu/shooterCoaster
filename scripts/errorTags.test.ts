import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import { FIBER_FILE, shortFiberErrors, shortThreeErrors, tagScoreErrors, tagThrows } from './errorTags.mjs'

describe('tagThrows', () => {
  it('swaps each literal thrown message for its file and line', () => {
    const src = [
      'export function check(n: number): void {',
      "  if (n < 0) throw new Error('n: must be positive')",
      '  if (n > 9) throw new Error("n: at most 9")',
      '  if (n === 5) throw new Error(`n ${n}: not five`)',
      '  if (n === 6)',
      '    throw new Error(',
      "      'n: not six',",
      '    )',
      '}',
    ].join('\n')
    const out = tagThrows(src, 'check').split('\n')
    expect(out[1]).toBe('  if (n < 0) throw new Error("check:2")')
    expect(out[2]).toBe('  if (n > 9) throw new Error("check:3")')
    expect(out[3]).toBe('  if (n === 5) throw new Error("check:4")')
    expect(out.slice(4).join('\n')).toBe('  if (n === 6)\n    throw new Error("check:6")\n}')
  })

  it('leaves a message that is not one literal, and an Error that is not thrown', () => {
    const src = [
      'throw new Error(why)',
      "throw new Error('a: ' + why)",
      'throw new Error(`a ${`b`}`)',
      "reject(new Error('no audio'))",
      "throw new Error('it\\'s quoted')",
    ].join('\n')
    expect(tagThrows(src, 'f')).toBe(src.replace("throw new Error('it\\'s quoted')", 'throw new Error("f:5")'))
  })
})

describe('tagScoreErrors', () => {
  it('swaps a complaint about a line for its position and one about a bar for the bar', () => {
    const src = ["if (!kv) err(ln, `no \"${opt}\"`)", "err(lines[0].ln, 'can\\'t')", 'ctx.err(`% in ${where}`)', 'err(at, m)'].join('\n')
    expect(tagScoreErrors(src)).toBe(["if (!kv) err(ln, 'score:1')", "err(lines[0].ln, 'score:2')", 'ctx.err(where)', 'err(at, m)'].join('\n'))
  })

  it('finds them in the score compiler', () => {
    const src = fs.readFileSync('src/audio/scrim/score.ts', 'utf8')
    expect(tagScoreErrors(src).length).toBeLessThan(src.length - 1300)
    expect(tagScoreErrors(src)).not.toMatch(/ctx\.err\((?!where\))/)
  })
})

describe('shortThreeErrors', () => {
  it('keeps who complains and drops the prose', () => {
    expect(shortThreeErrors(`console.error( 'THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index ' + i + '. Make sure.' );`))
      .toBe(`console.error('THREE.BufferGeometryUtils: .mergeGeometries()');`)
    expect(shortThreeErrors(`console.error( 'THREE.Raycaster: Unsupported camera type: ' + camera.type );`)).toBe(`console.error('THREE.Raycaster:');`)
  })

  it('drops the one value logged after the prose', () => {
    expect(shortThreeErrors(`console.error( 'THREE.WebGLState: Invalid blending: ', blending );`)).toBe(`console.error('THREE.WebGLState:');`)
  })

  it('keeps the throw of a thrown one', () => {
    expect(shortThreeErrors(`throw new Error( 'THREE.Matrix4.makePerspective(): Invalid coordinate system: ' + coordinateSystem );`))
      .toBe(`throw new Error('THREE.Matrix4.makePerspective():');`)
  })

  it("names only the class in the installed build's depth texture throws", () => {
    const short = ['core', 'module'].map((f) => shortThreeErrors(fs.readFileSync(`node_modules/three/build/three.${f}.js`, 'utf8'))).join('')
    expect(short.match(/throw new Error\('THREE\.DepthTexture'\)/g)).toHaveLength(6)
    expect(short).not.toContain('Attached DepthTexture')
  })

  it('leaves what a player\'s machine can cause', () => {
    for (const code of [
      `console.error( 'THREE.WebGLRenderer: A WebGL context could not be created. Reason: ' + why );`,
      `console.error( 'THREE.WebGLProgram: Shader Error ' + gl.getError() );`,
      `throw new Error( 'THREE.WebGLRenderer: WebGL 1 is not supported since r163.' );`,
    ]) expect(shortThreeErrors(code)).toBe(code)
  })
})

describe('shortFiberErrors', () => {
  it("keeps each R3F error's first sentence in the installed build, and drops the advice", () => {
    const dir = 'node_modules/@react-three/fiber/dist/'
    const file = fs.readdirSync(dir).find((f) => f.endsWith('.esm.js') && FIBER_FILE.test(`/${dir}${f}`))!
    const short = shortFiberErrors(fs.readFileSync(dir + file, 'utf8'))
    expect(short).toContain('Error(`R3F: Cannot set "${prop}".`)')
    expect(short).toContain('is not part of the THREE namespace!`)')
    expect(short).toContain("'R3F: Hooks can only be used within the Canvas component!'")
    expect(short).not.toContain('using-3rd-party-objects-declaratively')
  })

  it('does the same to the messages of react-use-measure, react-dom and react', () => {
    const read = (file: string) => {
      expect(FIBER_FILE.test(`/${file}`)).toBe(true)
      return shortFiberErrors(fs.readFileSync(file, 'utf8'))
    }
    expect(read('node_modules/react-use-measure/dist/index.js')).toContain('Error("This browser does not support ResizeObserver out of the box.")')
    expect(read('node_modules/react-dom/cjs/react-dom-client.production.js')).toContain(`"javascript:throw new Error('A React form was unexpectedly submitted.')"`)
    const react = read('node_modules/react/cjs/react.production.js')
    expect(react).toContain('"takes an object of state variables."')
    expect(react).toMatch(/: array\) \+\s*"\)\."/)
  })
})
