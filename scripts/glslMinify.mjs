/**
 * Build-time GLSL whitespace and comment stripping for the `/* glsl *\/` tagged template literals
 * in `src/` (vite.config.ts `minifyGlsl`). esbuild minifies the JS around a shader but keeps the
 * shader's text as written, indentation and comments included (~4.5 KB gz of the LevelScene chunk).
 *
 * Per line of shader text: drop `//` and `/* *\/` comments, the indentation and trailing spaces,
 * then the lines left empty. Newlines stay (preprocessor lines end at one). Text touching a
 * `${…}` keeps its spaces on that side (`float ${name}`), and a literal that can't be stripped
 * safely (a comment running into a `${…}`, a nested template literal) is left exactly as written.
 */

const TAG = /\/\*\s*glsl\s*\*\/\s*`/g

/**
 * Splits the template literal whose body starts at `start` (just past its opening backtick) into
 * its static parts and the `${…}` expressions between them. Returns null when it can't be sure
 * where an expression ends (a backtick inside one) or the literal never closes.
 * @param {string} code
 * @param {number} start
 * @returns {{ quasis: string[], exprs: string[], end: number } | null}
 */
function splitTemplate(code, start) {
  const quasis = []
  const exprs = []
  let text = ''
  let i = start
  while (i < code.length) {
    const c = code[i]
    if (c === '\\') {
      text += code.slice(i, i + 2)
      i += 2
    } else if (c === '`') {
      quasis.push(text)
      return { quasis, exprs, end: i + 1 }
    } else if (c === '$' && code[i + 1] === '{') {
      let depth = 1
      let j = i + 2
      while (j < code.length && depth > 0) {
        const d = code[j]
        if (d === '`') return null
        if (d === '"' || d === "'") {
          // A quoted string (three-stdlib's Sky picks its `#include` by version): skip to its closing quote.
          j++
          while (j < code.length && code[j] !== d) j += code[j] === '\\' ? 2 : 1
        } else if (d === '{') depth++
        else if (d === '}') depth--
        j++
      }
      if (depth > 0) return null
      quasis.push(text)
      exprs.push(code.slice(i, j))
      text = ''
      i = j
    } else {
      text += c
      i++
    }
  }
  return null
}

/**
 * Drops the spaces a GLSL statement doesn't need: runs of spaces become one, and none is left beside
 * `= , ; ( ) { } * / < > ? : && ||` (`float d = max( a, b ) * 2.0;` → `float d=max(a,b)*2.0;`). A binary `+` / `-` loses
 * its spaces only between two operands that aren't `+` / `-`, so `a - -b` never becomes a `--`. Preprocessor lines and lines touching a `${…}` aren't passed here: a space
 * there can carry meaning (`#define F (x)` is not `#define F(x)`).
 * @param {string} line
 * @returns {string}
 */
function tightenLine(line) {
  return line
    .replace(/ {2,}/g, ' ')
    .replace(/ ?([=,;(){}*/<>?:]|&&|\|\|) ?/g, '$1')
    .replace(/([^+\- ]) ([+-]) (?=[^+\- ])/g, '$1$2')
}

/**
 * One static part of a shader. `afterExpr` / `beforeExpr`: a `${…}` touches its start / end, so
 * that edge keeps its spaces. Null when a comment would swallow the expression that follows.
 * @param {string} text
 * @param {boolean} afterExpr
 * @param {boolean} beforeExpr
 * @returns {string | null}
 */
function minifyPart(text, afterExpr, beforeExpr) {
  const blocks = text.replace(/\/\*[\s\S]*?\*\//g, ' ')
  if (blocks.includes('/*')) return null
  const lines = blocks.split('\n')
  if (beforeExpr && lines[lines.length - 1].includes('//')) return null
  const last = lines.length - 1
  const out = []
  lines.forEach((raw, k) => {
    let line = raw.replace(/\/\/.*$/, '')
    if (!(k === 0 && afterExpr)) line = line.trimStart()
    if (!(k === last && beforeExpr)) line = line.trimEnd()
    if (!line.startsWith('#') && !(k === 0 && afterExpr) && !(k === last && beforeExpr)) line = tightenLine(line)
    // The first and last line border the backtick or an expression: keep them, even empty, so
    // the newline after a `${…}` stays. Only the inner lines left empty go.
    if (line !== '' || k === 0 || k === last) out.push(line)
  })
  return out.join('\n')
}

/**
 * Strips the GLSL in every `/* glsl *\/` template literal of a module's source.
 * @param {string} code
 * @returns {string}
 */
export function minifyGlsl(code) {
  let out = ''
  let from = 0
  TAG.lastIndex = 0
  let m
  while ((m = TAG.exec(code))) {
    const bodyStart = m.index + m[0].length
    const parts = splitTemplate(code, bodyStart)
    if (!parts) continue
    const { quasis, exprs, end } = parts
    const mini = quasis.map((q, k) => minifyPart(q, k > 0, k < exprs.length))
    TAG.lastIndex = end
    if (mini.some((q) => q === null)) continue
    let body = mini[0]
    exprs.forEach((e, k) => {
      body += e + mini[k + 1]
    })
    out += code.slice(from, bodyStart) + body + '`'
    from = end
  }
  return out + code.slice(from)
}

/**
 * Drops the indentation from three's built shader chunks (`var lights_fragment_begin = "\n…\n\tfloat…"`), which ship
 * as plain strings, not `/* glsl *\/` literals: every `\n\t…` escape becomes `\n`. Only the leading tabs go, so a
 * game patch that finds a line of a chunk by its text (`darkLightSkip.ts`, `aerialFog.ts`) still matches it.
 * @param {string} code three's `build/three.module.js` or `build/three.core.js`
 * @returns {string}
 */
export function stripChunkIndent(code) {
  return code.replace(/(?<!\\)\\n(?:\\t)+/g, '\\n')
}

/**
 * Three's built-in programs the game never draws with: toon, matcap, normal, dashed line, sprite and shadow-catcher
 * materials. WebGLPrograms keeps every ShaderLib entry, so their GLSL ships unless cut here (~2 KB gz of shared JS,
 * #2204). `shaderCuts.test.ts` fails if `src/` starts using one of these materials.
 */
export const UNUSED_THREE_CHUNKS = [
  'meshtoon_vert', 'meshtoon_frag', 'lights_toon_fragment', 'lights_toon_pars_fragment', 'gradientmap_pars_fragment',
  'meshmatcap_vert', 'meshmatcap_frag', 'meshnormal_vert', 'meshnormal_frag', 'linedashed_vert', 'linedashed_frag',
  'sprite_vert', 'sprite_frag', 'shadow_vert', 'shadow_frag',
]

/**
 * Empties the GLSL of `UNUSED_THREE_CHUNKS` in three's `build/three.module.js`: finds each in the `ShaderChunk` table
 * (`\tmeshtoon_vert: vertex$4,`) and blanks the string its variable holds. Throws when a chunk or its string is not
 * where three 0.172 puts it, so a three upgrade that moves them fails the build instead of shipping the text.
 * @param {string} code
 * @returns {string}
 */
export function dropUnusedThreeChunks(code) {
  let out = code
  for (const name of UNUSED_THREE_CHUNKS) {
    const ident = new RegExp(`\\n\\t${name}: ([\\w$]+),?\\n`).exec(out)?.[1]
    const decl = ident && new RegExp(`\\n(?:const|var) ${ident.replace(/\$/g, '\\$')} = "(?:[^"\\\\]|\\\\.)*";`).exec(out)
    if (!decl) throw new Error(`dropUnusedThreeChunks: no ShaderChunk.${name} in three's build`)
    out = out.slice(0, decl.index) + decl[0].replace(/"[\s\S]*"/, '""') + out.slice(decl.index + decl[0].length)
  }
  return out
}

/** The postprocessing blend functions the game composites with: bloom adds, tone mapping replaces, the grade and heat
 * shimmer effects take `Effect`'s default, NORMAL. `shaderCuts.test.ts` holds `src/` to these. */
export const USED_BLEND_FUNCTIONS = ['ADD', 'NORMAL', 'SRC']

/**
 * Empties the GLSL of every other blend function in postprocessing's `build/index.js` (~30 of them, kept by its
 * `blendFunctions` map whatever the game picks, #2204). Throws when the map isn't where postprocessing 6.38 puts it.
 * @param {string} code
 * @returns {string}
 */
export function dropUnusedBlendFunctions(code) {
  const map = /\nvar blendFunctions = [^\n]*new Map\(\[\n([\s\S]*?)\n\]\);/.exec(code)
  if (!map) throw new Error("dropUnusedBlendFunctions: no blendFunctions map in postprocessing's build")
  let out = code
  for (const [, fn, ident] of map[1].matchAll(/\[BlendFunction\.(\w+), (\w+)\]/g)) {
    if (USED_BLEND_FUNCTIONS.includes(fn) || ident === 'null') continue
    const decl = new RegExp(`\\nvar ${ident} = \`[^\`]*\`;`).exec(out)
    if (!decl) throw new Error(`dropUnusedBlendFunctions: no ${ident} in postprocessing's build`)
    out = out.slice(0, decl.index) + `\nvar ${ident} = \`\`;` + out.slice(decl.index + decl[0].length)
  }
  return out
}
