import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { UNUSED_SHADER_DEFINES, cutThreeJson, cutUnusedThree, foldUnusedDefines, nullSafeInfoLogs } from './threeCuts.mjs'
import { RE_DIRECT_CALL } from '../src/canvas/darkLightSkip'

const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n')
const src = files
  .filter((f) => f.startsWith('src/'))
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
  .map((f) => fs.readFileSync(f, 'utf8'))
  .join('\n')

/** The defines each glTF material key turns on through `GLTFLoader`, with no line in `src/`. */
const MODEL_DEFINES: Record<string, string[]> = {
  normalTexture: ['USE_NORMALMAP', 'USE_NORMALMAP_TANGENTSPACE'],
  occlusionTexture: ['USE_AOMAP'],
  metallicRoughnessTexture: ['USE_ROUGHNESSMAP', 'USE_METALNESSMAP'],
  bumpTexture: ['USE_BUMPMAP'],
  KHR_materials_clearcoat: ['USE_CLEARCOAT'],
  clearcoatTexture: ['USE_CLEARCOATMAP'],
  clearcoatRoughnessTexture: ['USE_CLEARCOAT_ROUGHNESSMAP'],
  clearcoatNormalTexture: ['USE_CLEARCOAT_NORMALMAP'],
  KHR_materials_sheen: ['USE_SHEEN'],
  sheenColorTexture: ['USE_SHEEN_COLORMAP'],
  sheenRoughnessTexture: ['USE_SHEEN_ROUGHNESSMAP'],
  KHR_materials_transmission: ['USE_TRANSMISSION'],
  transmissionTexture: ['USE_TRANSMISSIONMAP'],
  thicknessTexture: ['USE_THICKNESSMAP'],
  KHR_materials_dispersion: ['USE_DISPERSION'],
  KHR_materials_anisotropy: ['USE_ANISOTROPY'],
  anisotropyTexture: ['USE_ANISOTROPYMAP'],
  iridescenceTexture: ['USE_IRIDESCENCEMAP'],
  iridescenceThicknessTexture: ['USE_IRIDESCENCE_THICKNESSMAP'],
  specularTexture: ['USE_SPECULAR_INTENSITYMAP'],
  specularColorTexture: ['USE_SPECULAR_COLORMAP'],
}

/** A `.glb`'s JSON is its first chunk: a 12-byte header, the chunk's length and type, then the text. */
function modelJson(file: Buffer): { materials?: unknown[] } {
  const glb = file.toString('latin1', 0, 4) === 'glTF'
  return JSON.parse(glb ? file.toString('utf8', 20, 20 + file.readUInt32LE(12)) : file.toString('utf8'))
}

function cutKeys(model: { materials?: unknown[] }): string[] {
  const keys = new Set<string>()
  JSON.stringify(model.materials ?? [], (key, value) => {
    keys.add(key)
    return value
  })
  return [...keys].filter((key) => MODEL_DEFINES[key]?.some((define) => define in UNUSED_SHADER_DEFINES))
}

const three = fs.readFileSync(path.resolve('node_modules/three/build/three.module.js'), 'utf8')
const cut = cutUnusedThree(three)

const shaders = (code: string) =>
  new Map([...code.matchAll(/\n(?:const|var) ([\w$]+) = ("(?:[^"\\\n]|\\.)*");/g)].map((m) => [m[1], JSON.parse(m[2]) as string]))

/** The lines a GLSL compiler keeps under `defines`; a name with no value there counts as 0 in a comparison. */
function preprocess(glsl: string, defines: Record<string, number>): string[] {
  const holds = (expr: string) => {
    const js = expr
      .replace(/defined\s*\(\s*(\w+)\s*\)/g, (_m, name: string) => String(name in defines))
      .replace(/\b[A-Z]\w*\b/g, (name) => String(defines[name] ?? 0))
    return Boolean(new Function(`return (${js})`)())
  }
  const open: { live: boolean; done: boolean }[] = []
  return glsl.split('\n').filter((line) => {
    const [, directive, rest = ''] = /^\s*#\s*(ifdef|ifndef|if|elif|else|endif)\b(.*)$/.exec(line) ?? []
    if (!directive) return line.trim() !== '' && open.every((o) => o.live)
    if (directive === 'endif') open.pop()
    else if (directive.startsWith('if')) {
      const live = directive === 'if' ? holds(rest) : rest.trim() in defines === (directive === 'ifdef')
      open.push({ live, done: live })
    } else {
      const top = open[open.length - 1]
      top.live = !top.done && (directive === 'else' || holds(rest))
      top.done ||= top.live
    }
    return false
  })
}

describe('three cuts', () => {
  it.each(Object.entries(UNUSED_SHADER_DEFINES))('src/ never turns on %s: if it now does, take its line out of UNUSED_SHADER_DEFINES', (_define, use) => {
    expect(src.match(use)?.[0]).toBeUndefined()
  })

  it.each(files.filter((f) => /\.(glb|gltf)$/i.test(f)))('%s turns on nothing the build cuts', (file) => {
    const model = modelJson(fs.readFileSync(file))
    expect(model.materials?.length).toBeGreaterThan(0)
    expect(cutKeys(model)).toEqual([])
  })

  it('finds a cut feature in a model, as .gltf or .glb', () => {
    const json = Buffer.from(
      JSON.stringify({ materials: [{ normalTexture: { index: 0 }, extensions: { KHR_materials_sheen: {}, KHR_materials_ior: { ior: 1.4 } } }] }),
    )
    const header = Buffer.alloc(20)
    header.write('glTF')
    header.writeUInt32LE(json.length, 12)
    for (const file of [json, Buffer.concat([header, json, Buffer.from('binary chunk')])]) {
      expect(cutKeys(modelJson(file))).toEqual(['normalTexture', 'KHR_materials_sheen'])
    }
  })

  it('knows every map GLTFLoader can put on a material', () => {
    const loader = fs.readFileSync('node_modules/three/examples/jsm/loaders/GLTFLoader.js', 'utf8')
    const textures = [...loader.matchAll(/assignTexture\( materialParams, '\w+', [\w.]+\.(\w+)/g)].map((m) => m[1])
    expect(textures.length).toBeGreaterThan(15)
    expect(textures.filter((t) => !(t in MODEL_DEFINES) && t !== 'baseColorTexture' && t !== 'emissiveTexture')).toEqual([])
  })

  it('src/ never opens a WebXR session', () => {
    expect(src.match(/\.xr\b|navigator\.xr/)?.[0]).toBeUndefined()
  })

  it('src/ never gives a material a uniforms group, whose buffers the build cuts', () => {
    expect(src.match(/uniformsGroups|UniformsGroup/)?.[0]).toBeUndefined()
    expect(three).toContain('createBuffer( uniformsGroup )')
    expect(cut).not.toContain('createBuffer( uniformsGroup )')
  })

  it('cuts the compressed texture formats, which src/ and the models never use, and no other', () => {
    expect(src.match(/Compressed\w*Texture|KTX2|_(S3TC|PVRTC|ETC[12]|ASTC|BPTC|RGTC[12])_/)?.[0]).toBeUndefined()
    for (const file of files.filter((f) => /\.(glb|gltf)$/i.test(f))) expect(JSON.stringify(modelJson(fs.readFileSync(file))), file).not.toContain('KHR_texture_basisu')
    const formats = (code: string) => [...code.slice(code.indexOf('function WebGLUtils('), code.indexOf('return { convert: convert }')).matchAll(/p === (\w+)/g)].map((m) => m[1])
    expect(formats(three).length).toBeGreaterThan(40)
    expect(formats(cut)).toEqual(formats(three).filter((f) => !/_(S3TC|PVRTC|ETC[12]|ASTC|BPTC|RGTC[12])_/.test(f)))
  })

  it('leaves every shader the same program under the defines the game can have', () => {
    const before = shaders(three)
    const after = shaders(cut)
    const names = [...new Set([...before.values()].join('\n').match(/\b[A-Z][A-Z_\d]{2,}\b/g))].filter((n) => !(n in UNUSED_SHADER_DEFINES))
    const mixes = Array.from({ length: 42 }, (_, i) =>
      Object.fromEntries(names.filter((_n, j) => i === 0 || (i > 1 && (j * 7919 + i * 104729) % 97 < 48)).map((n) => [n, 1])),
    )
    let shorter = 0
    for (const [name, glsl] of before) {
      const folded = after.get(name)
      if (folded === undefined || folded === glsl) continue
      shorter++
      for (const defines of mixes) expect(preprocess(folded, defines), name).toEqual(preprocess(glsl, defines))
    }
    expect(shorter).toBeGreaterThan(40)
    expect(three.length - cut.length).toBeGreaterThan(60_000)
  })

  it("keeps the light loops the game's dark-light skip patches (src/canvas/darkLightSkip.ts, silent when they are gone)", () => {
    const loops = shaders(cut).get('lights_fragment_begin')!
    expect(loops.split(RE_DIRECT_CALL)).toHaveLength(4)
    expect(loops).toContain('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )')
    expect(loops).toContain('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )')
  })

  it('folds a condition it can settle and keeps one that turns on something else', () => {
    expect(foldUnusedDefines('#ifdef USE_SHEEN\na\n#else\nb\n#endif')).toBe('b')
    expect(foldUnusedDefines('#ifndef USE_SHEEN\na\n#endif')).toBe('a')
    expect(foldUnusedDefines('#if defined( USE_SHEEN ) && NUM_X > 0\na\n#endif\nb')).toBe('b')
    const kept = '#if defined( USE_SHEEN ) || defined( USE_MAP )\na\n#endif'
    expect(foldUnusedDefines(kept)).toBe(kept)
  })

  it("throws when three's build has moved", () => {
    expect(() => cutUnusedThree('')).toThrow('no shader chunks')
    expect(() => cutUnusedThree(three.replace('\nclass WebXRManager ', '\nclass XRManager '))).toThrow('WebXRManager')
  })
})

describe('cutThreeJson', () => {
  const core = fs.readFileSync(path.resolve('node_modules/three/build/three.core.js'), 'utf8')
  const cut = cutThreeJson(core)
  /** Every class member's heading, in order: a cut that ran past its method's end would lose the next one. */
  const members = (code: string) => code.match(/^(?:class \w+|\t(?:static )?(?:[gs]et )?\w+\(.*\) \{$)/gm) ?? []
  const isJson = (member: string) => /^\t(static )?(toJSON|fromJSON)\(/.test(member)

  it('src/ never saves or loads a three scene', () => {
    expect(src.match(/\b(toJSON|fromJSON|ObjectLoader|BufferGeometryLoader|MaterialLoader|AnimationLoader)\b/)?.[0]).toBeUndefined()
  })
  it("takes three's scene saving and nothing else", () => {
    expect(members(cut).filter((m) => !isJson(m))).toEqual(members(core).filter((m) => !isJson(m)))
    expect(members(cut).filter(isJson)).toHaveLength(2)
    expect(core.length - cut.length).toBeGreaterThan(20_000)
  })
  it('leaves a core that still runs, with Color and Quaternion as JSON had them', async () => {
    const core = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(cut)}`)) as typeof import('three')
    expect(JSON.stringify([new core.Color(0xff8800), new core.Quaternion()])).toBe('[16746496,[0,0,0,1]]')
    expect(new core.BoxGeometry().clone().getAttribute('position').count).toBe(24)
    expect('toJSON' in core.Object3D.prototype).toBe(false)
  })
  it('fails the build once three no longer has the methods', () => {
    expect(() => cutThreeJson('')).toThrow('no toJSON methods')
  })
})

describe('nullSafeInfoLogs', () => {
  const calls = (code: string) => [...code.matchAll(/gl\.get(?:Program|Shader)InfoLog\(.*/g)].map((m) => m[0])

  it('guards every info log three trims', () => {
    const safe = calls(nullSafeInfoLogs(three))
    expect(safe).toHaveLength(calls(three).length)
    for (const call of safe) expect(call).toMatch(/^gl\.get\w+InfoLog\( \w+ \) \|\| ''\)\.trim\(\);$/)
  })
  it('reads the null of a lost context as an empty log, and a real one as before', () => {
    const read = new Function('gl', 'program', nullSafeInfoLogs('return gl.getProgramInfoLog( program ).trim();'))
    expect(read({ getProgramInfoLog: () => null })).toBe('')
    expect(read({ getProgramInfoLog: () => ' link failed\n' })).toBe('link failed')
  })
  it('fails the build once three no longer has the text', () => {
    expect(() => nullSafeInfoLogs('const log = gl.getProgramInfoLog( program ) || "";')).toThrow(/no longer trims/)
  })
})
