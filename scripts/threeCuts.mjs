/**
 * Build-time cuts to three (`vite.config.ts`, #2479): code the game can never run, which tree shaking can't see because
 * it hangs off a runtime value. Throws when three no longer has the text it cuts, so an upgrade fails the build instead
 * of shipping a broken renderer. `threeCuts.test.ts` holds `src/` and the model files to what is left.
 */

/**
 * The material and renderer features the game never turns on, by the define three compiles them in under, each with what
 * turning it on looks like in `src/`. A material that starts using one (a normal map, a clearcoat) takes its line out of
 * here; shadow maps also need `NO_SHADOW_MAP` out.
 */
export const UNUSED_SHADER_DEFINES = {
  USE_SHADOWMAP: /\bcastShadow\b|\breceiveShadow\b|<Canvas[^>]*\sshadows\b/,
  USE_CLEARCOAT: /\bclearcoat(Roughness)?\b/,
  USE_CLEARCOATMAP: /\bclearcoatMap\b/,
  USE_CLEARCOAT_NORMALMAP: /\bclearcoatNormalMap\b/,
  USE_CLEARCOAT_ROUGHNESSMAP: /\bclearcoatRoughnessMap\b/,
  USE_SHEEN: /\bsheen(Color|Roughness)\b|^\s*sheen: /m,
  USE_SHEEN_COLORMAP: /\bsheenColorMap\b/,
  USE_SHEEN_ROUGHNESSMAP: /\bsheenRoughnessMap\b/,
  USE_TRANSMISSION: /\btransmission\b/,
  USE_TRANSMISSIONMAP: /\btransmissionMap\b/,
  USE_THICKNESSMAP: /\bthicknessMap\b/,
  USE_DISPERSION: /\bdispersion\b/,
  USE_ANISOTROPY: /\banisotropyRotation\b/,
  USE_ANISOTROPYMAP: /\banisotropyMap\b/,
  USE_IRIDESCENCEMAP: /\biridescenceMap\b/,
  USE_IRIDESCENCE_THICKNESSMAP: /\biridescenceThicknessMap\b/,
  USE_SPECULARMAP: /\bspecularMap\b/,
  USE_SPECULAR_COLORMAP: /\bspecularColorMap\b/,
  USE_SPECULAR_INTENSITYMAP: /\bspecularIntensityMap\b/,
  USE_NORMALMAP: /\bnormalMap\b/,
  USE_NORMALMAP_TANGENTSPACE: /\bnormalMap\b/,
  USE_NORMALMAP_OBJECTSPACE: /\bObjectSpaceNormalMap\b/,
  USE_BUMPMAP: /\bbumpMap\b/,
  USE_DISPLACEMENTMAP: /\bdisplacementMap\b/,
  USE_ROUGHNESSMAP: /\broughnessMap\b/,
  USE_METALNESSMAP: /\bmetalnessMap\b/,
  USE_LIGHTMAP: /\blightMap\b/,
  USE_AOMAP: /\baoMap\b/,
  USE_ALPHAHASH: /\balphaHash\b/,
  ALPHA_TO_COVERAGE: /\balphaToCoverage\b/,
  USE_BATCHING: /\bBatchedMesh\b/,
  USE_BATCHING_COLOR: /\bBatchedMesh\b/,
  USE_INSTANCING_MORPH: /\bsetMorphAt\b/,
  USE_LIGHT_PROBES: /\bLightProbe\b/,
  USE_LOGDEPTHBUF: /\blogarithmicDepthBuffer\b/,
  USE_REVERSEDEPTHBUF: /\breverseDepthBuffer\b/,
  DECODE_VIDEO_TEXTURE: /\bVideoTexture\b/,
  DECODE_VIDEO_TEXTURE_EMISSIVE: /\bVideoTexture\b/,
}

/** What `#if <expr>` comes to with every unused define undefined: true, false, or null where it turns on something else. */
function evaluate(expr) {
  const tokens = expr.replace(/\s/g, '').match(/defined\(\w+\)|&&|\|\||!(?!=)|[()]|(?:[^()&|!]|!=)+/g)
  let at = 0
  const atom = () => {
    const t = tokens[at++]
    if (t === '!') {
      const v = atom()
      return v === null ? null : !v
    }
    if (t === '(') {
      const v = any()
      at++
      return v
    }
    const name = /^defined\((\w+)/.exec(t)?.[1]
    return name in UNUSED_SHADER_DEFINES ? false : null
  }
  const all = () => {
    let v = atom()
    while (tokens[at] === '&&') {
      at++
      const w = atom()
      v = v === false || w === false ? false : v && w
    }
    return v
  }
  const any = () => {
    let v = all()
    while (tokens[at] === '||') {
      at++
      const w = all()
      v = v === true || w === true ? true : v === false && w === false ? false : null
    }
    return v
  }
  return any()
}

/**
 * GLSL without the `#if` branches the unused defines never compile; an `#elif` chain is left whole.
 * @param {string} glsl
 * @returns {string}
 */
export function foldUnusedDefines(glsl) {
  const out = []
  /** @type {{ value: boolean | null, live: boolean }[]} */
  const open = []
  const lines = glsl.split('\n')
  const live = () => open.every((o) => o.live)
  for (const [i, line] of lines.entries()) {
    const [, directive, rest = ''] = /^\s*#\s*(ifdef|ifndef|if|elif|else|endif)\b(.*)$/.exec(line) ?? []
    if (directive?.startsWith('if')) {
      let value = null
      if (directive === 'if') value = hasElif(lines, i) ? null : evaluate(rest)
      else if (rest.trim() in UNUSED_SHADER_DEFINES && !hasElif(lines, i)) value = directive === 'ifndef'
      if (value === null && live()) out.push(line)
      open.push({ value, live: value !== false })
      continue
    }
    const top = open.at(-1)
    if (directive === 'endif') {
      open.pop()
      if (top.value === null && live()) out.push(line)
    } else if (directive === 'else' && top.value !== null) top.live = !top.value
    else if (live()) out.push(line)
  }
  return out.join('\n')
}

function hasElif(lines, from) {
  let depth = 0
  for (let i = from; i < lines.length; i++) {
    const directive = /^\s*#\s*(if|elif|endif)/.exec(lines[i])?.[1]
    if (directive === 'if') depth++
    else if (directive === 'elif' && depth === 1) return true
    else if (directive === 'endif' && --depth === 0) return false
  }
  throw new Error('foldUnusedDefines: an #if without its #endif')
}

/** What the renderer and r3f read of the manager when no session is open. */
const NO_XR = `class WebXRManager extends EventDispatcher {
	enabled = false;
	isPresenting = false;
	getEnvironmentBlendMode() {}
	setAnimationLoop() {}
	dispose() {}
}`

/** The shadow map as three has it switched off; r3f sets `enabled` and `type`. */
const NO_SHADOW_MAP = `function WebGLShadowMap() {
	this.enabled = false;
	this.autoUpdate = true;
	this.needsUpdate = false;
	this.type = PCFShadowMap;
	this.render = () => {};
}`

/** The uniform buffers of a shader material's `uniformsGroups`, always empty here; the renderer calls the rest per group. */
const NO_UNIFORMS_GROUPS = `function WebGLUniformsGroups() {
	this.dispose = () => {};
}`

const REPLACED = [
  ['class WebXRManager ', NO_XR],
  ['function WebGLShadowMap(', NO_SHADOW_MAP],
  ['function WebGLUniformsGroups(', NO_UNIFORMS_GROUPS],
]

export function cutUnusedThree(code) {
  const shaders = code.replace(/\n(const|var) ([\w$]+) = ("(?:[^"\\\n]|\\.)*");/g, (all, kind, name, literal) => {
    const glsl = JSON.parse(literal)
    return glsl.includes('#if') ? `\n${kind} ${name} = ${JSON.stringify(foldUnusedDefines(glsl))};` : all
  })
  if (shaders === code) throw new Error("cutUnusedThree: no shader chunks in three's build")
  return cutCompressedFormats(REPLACED.reduce((cut, [head, body]) => replaceTopLevel(cut, head, body), shaders))
}

/** three's texture format lookup without the GPU-compressed ones (S3TC, PVRTC, ETC, ASTC, BPTC, RGTC, #2922), whose textures come from files the game doesn't ship. */
function cutCompressedFormats(code) {
  const cut = code.replace(/\n\t\t\/\/ S3TC\n[\s\S]*?(?=\n\t\tif \( p === UnsignedInt248Type \))/, '')
  if (cut === code) throw new Error("cutUnusedThree: no compressed texture formats in three's build")
  return cut
}

/**
 * three's core without its classes' `toJSON` and `fromJSON`, which save and load scenes (the editor, `ObjectLoader`): methods,
 * so tree shaking keeps them. The two one-line ones (Quaternion's, Color's) stay: `JSON.stringify` of plain data can meet those.
 */
export function cutThreeJson(code) {
  const cut = code.replace(/\n\t(?:static )?(?:toJSON|fromJSON)\([^\n]*\) \{\n[\s\S]*?\n\t\}(?=\n)/g, (method) =>
    /\{\s*return this\.\w+\(\);\s*\}$/.test(method) ? method : '',
  )
  if (cut === code) throw new Error("cutThreeJson: no toJSON methods in three's build")
  return cut
}

/**
 * A lost WebGL context answers null for a shader's or program's log, and three r172 trims it: a program first used
 * between the loss and the lost-graphics board threw out of the frame (#1203). Three patches this text upstream too; an
 * upgrade that no longer has it fails the build, and this goes.
 */
export function nullSafeInfoLogs(code) {
  const safe = code.replace(/(gl\.get(?:Program|Shader)InfoLog\( \w+ \))\.trim\(\)/g, "($1 || '').trim()")
  if (safe === code) throw new Error("nullSafeInfoLogs: three's build no longer trims its info logs")
  return safe
}

function replaceTopLevel(code, head, body) {
  const start = code.indexOf(`\n${head}`) + 1
  const end = code.indexOf('\n}\n', start) + 2
  if (start === 0 || end === 1) throw new Error(`cutUnusedThree: no "${head}" in three's build`)
  return code.slice(0, start) + body + code.slice(end)
}
