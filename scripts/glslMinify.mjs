/**
 * Build-time GLSL whitespace and comment stripping for the `/* glsl *\/` tagged template literals
 * in `src/` (vite.config.ts `minifyGlsl`). esbuild minifies the JS around a shader but keeps the
 * shader's text as written, indentation and comments included (~4.5 KB gz of the LevelScene chunk).
 *
 * Per line of shader text: drop `//` and `/* *\/` comments, the indentation and trailing spaces,
 * then the lines left empty. Then the functions' own names go down to one letter (`shortenLocals`).
 * Newlines stay (preprocessor lines end at one). Text touching a `${…}` keeps its spaces on that
 * side (`float ${name}`) unless it is a number (`tightenAfterNumber`), and a literal that can't be stripped safely (a comment running into a
 * `${…}`, a nested template literal) is left exactly as written.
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
 * its spaces only between two operands that aren't `+` / `-`, so `a - -b` never becomes a `--`. Preprocessor lines and what follows a `${…}` on its line aren't passed here: a space
 * there can carry meaning (`#define F (x)` is not `#define F(x)`).
 * @param {string} line
 * @returns {string}
 */
function tightenLine(line) {
  return line
    .replace(/ {2,}/g, ' ')
    // Before the brackets lose theirs: `) + (` has a space each side only till then
    .replace(/([^+\- ]) ([+-]) (?=[^+\- ])/g, '$1$2')
    .replace(/ ?([=,;(){}*/<>?:]|&&|\|\|) ?/g, '$1')
}

/** `tightenLine` for what follows a `${…}` that is a number: the `0` stands in for it. @param {string} line */
const tightenAfterNumber = (line) => tightenLine(`0${line}`).slice(1)

/**
 * One static part of a shader. `afterExpr` / `beforeExpr`: a `${…}` touches its start / end, so
 * that edge keeps its spaces, but beside a number (`afterNumber` / `beforeNumber`), which may be negative: a `-` before one
 * keeps them, so `a - ${n}` never becomes a `--`. Null when a comment would swallow the expression that follows.
 * @param {string} text
 * @param {boolean} afterExpr
 * @param {boolean} beforeExpr
 * @param {boolean} afterNumber
 * @param {boolean} beforeNumber
 * @returns {string | null}
 */
function minifyPart(text, afterExpr, beforeExpr, afterNumber, beforeNumber) {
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
    if (!line.startsWith('#') && !(k === 0 && afterExpr)) {
      const edge = k === last && beforeExpr ? /\s*$/.exec(line)[0] : ''
      line = tightenLine(line.slice(0, line.length - edge.length)) + edge
    } else if (k === 0 && afterNumber) line = tightenAfterNumber(line)
    if (k === last && beforeNumber && !line.startsWith('#')) line = line.replace(/([=,(*/<>?:]) $/, '$1').replace(/(^|[^+\- ]) \+ $/, '$1+')
    // The first and last line border the backtick or an expression: keep them, even empty, so
    // the newline after a `${…}` stays. Only the inner lines left empty go.
    if (line !== '' || k === 0 || k === last) out.push(line)
  })
  return shortenNumbers(out.join('\n'), beforeExpr)
}

/** `0.25` → `.25` and `1.0` → `1.`, which GLSL reads the same. A number touching the `${…}` after it may go on there: it stays. @param {string} text @param {boolean} beforeExpr */
function shortenNumbers(text, beforeExpr) {
  const end = beforeExpr ? '(?![\\w.]|$)' : '(?![\\w.])'
  return text.replace(/(?<![\w.])0(?=\.\d)/g, '').replace(new RegExp(`(?<![\\w.])(\\d+\\.)0${end}`, 'g'), '$1')
}

const TYPE = '(?:float|u?int|bool|[biu]?vec[234]|mat[234])'
/** A function's head, or a snippet's bare block (`{ float d=…; }`, patched into one of three's programs). */
const SCOPE = new RegExp(`(?<![\\w.])(?:void|${TYPE}) \\w+\\([^(){};]*\\)\\s*\\{|(?<=^|[;}\\n]\\s*)\\{`, 'g')
const DECLARATION = new RegExp(`(?<=^|[;{}(\\n])(?:const )?(?:(?:high|medium|low)p )?${TYPE} (?=\\w+(?:[=;,[]|$))`, 'gm')
/** The shaders' formatters, trusted by name to return a plain number or colour: `glslMinify.test.ts` holds their definitions in `src/` to known ones. */
export const NUMBER_HELPERS = ['f', 'glslVec3', 'glslColor', 'glslLinear']
/** One balanced `(…)`, up to three deep; deeper, or with a quote in it, doesn't match, which only leaves the names long. */
const PARENS = '\\([^()`\'"]*(?:\\([^()`\'"]*(?:\\([^()`\'"]*\\)[^()`\'"]*)*\\)[^()`\'"]*)*\\)'
/** A `${…}` that can only be a number or a colour: one `….toFixed(n)` or `NUMBER_HELPERS` call with nothing beside it. */
const NUMBER_EXPR = new RegExp(`^\\$\\{(?:(?:[\\w.]|\\[[^\\][()\`'"]*\\]|${PARENS})+\\.toFixed\\(\\d*\\)|(?:${NUMBER_HELPERS.join('|')})${PARENS})\\}$`)
/** Lower case only: postprocessing's tone mapping defines `A` to `F` as macros. */
const LETTERS = 'abcdefghijklmnopqrstuvwxyz'

/** Index just past the `}` closing the block open at `from`, or -1. @param {string} text @param {number} from */
function blockEnd(text, from) {
  let depth = 1
  for (let i = from; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return i + 1
  }
  return -1
}

/** The names a declaration's list gives from `at` (`a=f(x,y),b;` → a, b): where each stands, and where its initialiser ends. @param {string} text @param {number} at */
function declared(text, at) {
  const names = []
  let depth = 0
  let expectName = true
  for (let i = at; i < text.length; i++) {
    const c = text[i]
    if (expectName) {
      const name = /^\s*(\w+)/.exec(text.slice(i, i + 80))
      if (!name) break
      i += name[0].length - 1
      names.push({ name: name[1], at: i + 1 - name[1].length, until: i + 1 })
      expectName = false
      continue
    }
    names[names.length - 1].until = i
    if ('(['.includes(c)) depth++
    else if (')]'.includes(c)) {
      if (--depth < 0) break
    } else if (c === ';' || c === '{') break
    else if (c === ',' && depth === 0) expectName = true
  }
  return names
}

/**
 * Gives one function's parameters and locals one-letter names. A name keeps its text when anything but this function's own
 * code could mean it: used outside the scope that declares it (a uniform or varying of that name) or in its own initialiser
 * (`float fog=fog*2.0;` reads an outer one), called, or in `reserved`.
 * @param {string} fn from its `(` to its closing `}`
 * @param {number} bodyAt where its body starts in `fn`
 * @param {Set<string>} reserved
 */
function shortenFunction(fn, bodyAt, reserved) {
  /** Each name's declarations as [where it stands, from where its scope can use it, the scope's end]. @type {Map<string, [number, number, number][]>} */
  const scopes = new Map()
  const add = (name, at, from, to) => scopes.set(name, [...(scopes.get(name) ?? []), [at, from, to]])
  // Only a word after its type is a parameter's name: `(void)` declares none
  for (const m of fn.slice(1, bodyAt).matchAll(/(?<=[\w\]]\s+)(\w+)(?=(?:\[\w+\])?\s*[,)])/g)) add(m[1], 0, 0, fn.length)
  DECLARATION.lastIndex = bodyAt
  for (let m; (m = DECLARATION.exec(fn)); ) {
    const to = blockEnd(fn, m.index)
    for (const { name, at, until } of declared(fn, m.index + m[0].length)) add(name, at, until, to)
  }
  const used = new Set([...(fn.match(/[A-Za-z_]\w*/g) ?? []), ...reserved])
  const free = [...LETTERS].filter((l) => !used.has(l))
  const short = new Map()
  for (const [name, spans] of scopes) {
    if (name.length < 2 || reserved.has(name) || !free.length) continue
    const uses = [...fn.matchAll(new RegExp(`(?<![\\w.])${name}(?!\\w)(\\()?`, 'g'))]
    if (uses.every((u) => !u[1] && spans.some(([at, from, to]) => u.index === at || (u.index >= from && u.index < to)))) short.set(name, free.shift())
  }
  return fn.replace(/(?<![\w.])[A-Za-z_]\w*/g, (name) => short.get(name) ?? name)
}

/** Three's chunks at the end of a shader, and every name of a shader's own they read or declare (the fog's as `aerialFog.ts` patches them). */
export const OUTPUT_CHUNKS = {
  tonemapping_fragment: [],
  colorspace_fragment: [],
  fog_vertex: ['mvPosition', 'vFogDepth', 'vAerial', 'uAerialSun', 'viewMatrix'],
  fog_fragment: ['fogFactor', 'fogColor', 'fogDensity', 'fogNear', 'fogFar', 'vFogDepth', 'vAerial'],
}
const OUTPUT_INCLUDE = new RegExp(`#include <(?:${Object.keys(OUTPUT_CHUNKS).join('|')})>`, 'g')

/**
 * Shortens the parameters and locals of the functions written whole in one shader literal (#2222). A function is left as it is
 * when text from elsewhere may land in it and name a local: an `#include` (but for `OUTPUT_CHUNKS`, whose names are known), a `#define`, or a `${…}` that isn't a number (`NUMBER_EXPR`).
 * @param {string[]} quasis
 * @param {string[]} exprs
 * @returns {string[]}
 */
function shortenLocals(quasis, exprs) {
  // Each `${…}` stands as one private-use character, which no identifier pattern matches
  const HOLE = '\uE000'
  const text = quasis.join(HOLE)
  const holeAt = (at) => text.slice(0, at).split(HOLE).length - 1
  const reserved = new Set((text.match(/^\s*#.*$/gm) ?? []).join(' ').match(/[A-Za-z_]\w*/g) ?? [])
  for (const name of Object.values(OUTPUT_CHUNKS).flat()) reserved.add(name)
  let out = ''
  let from = 0
  SCOPE.lastIndex = 0
  for (let m; (m = SCOPE.exec(text)); ) {
    const end = blockEnd(text, SCOPE.lastIndex)
    if (end < 0) break
    const start = m.index + Math.max(0, m[0].indexOf('('))
    const fn = text.slice(start, end)
    const bodyAt = SCOPE.lastIndex - start
    SCOPE.lastIndex = end
    if (/#\s*(?:include|define)/.test(fn.replace(OUTPUT_INCLUDE, '')) || exprs.slice(holeAt(start), holeAt(end)).some((e) => !NUMBER_EXPR.test(e))) continue
    out += text.slice(from, start) + shortenFunction(fn, bodyAt, reserved)
    from = end
  }
  return (out + text.slice(from)).split(HOLE)
}

/**
 * Strips the GLSL in every `/* glsl *\/` template literal of a module's source, and renames its functions' parameters
 * and locals to one letter (`shortenLocals`).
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
    const mini = quasis.map((q, k) => minifyPart(q, k > 0, k < exprs.length, NUMBER_EXPR.test(exprs[k - 1] ?? ''), NUMBER_EXPR.test(exprs[k] ?? '')))
    TAG.lastIndex = end
    if (mini.some((q) => q === null)) continue
    const short = shortenLocals(mini, exprs)
    let body = short[0]
    exprs.forEach((e, k) => {
      body += e + short[k + 1]
    })
    out += code.slice(from, bodyStart) + body + '`'
    from = end
  }
  return out + code.slice(from)
}

/** Two declarations in a row of the same type, whole, after a statement's end or a line's. */
const TWIN_DECLARATIONS = new RegExp(`((?<=[;{}\\n])((?:uniform |varying |attribute )?(?:${TYPE}|sampler2D) )\\w+(?:=[^;{}]*|\\[\\d+\\]|,\\w+)*);\\2(?=\\w+[=;,[])`, 'g')

/** `float a=1.;float b=2.;` → `float a=1.,b=2.;` (#2943). @param {string} text */
function mergeDeclarations(text) {
  for (let before; before !== text; ) {
    before = text
    text = text.replace(TWIN_DECLARATIONS, '$1,')
  }
  return text
}

/**
 * Joins `minifyGlsl`'s lines, and their neighbouring declarations of one type, where one ends in `;`, `{`, `}` or `,`: GLSL reads no line but a preprocessor's. A line that
 * holds a `${…}` joins the next only when each is a plain number (`NUMBER_EXPR`), as other text may bring such a line; an
 * empty first or last line stays, keeping the literal apart from what it is put into.
 * @param {string} code
 * @returns {string}
 */
export function joinGlslLines(code) {
  let out = ''
  let from = 0
  TAG.lastIndex = 0
  for (let m; (m = TAG.exec(code)); ) {
    const bodyStart = m.index + m[0].length
    const parts = splitTemplate(code, bodyStart)
    if (!parts) continue
    out += code.slice(from, bodyStart) + joinParts(parts.quasis, parts.exprs)
    from = parts.end - 1
    TAG.lastIndex = parts.end
  }
  return out + code.slice(from)
}

/** @param {string[]} quasis @param {string[]} exprs */
function joinParts(quasis, exprs) {
  let out = ''
  // Whether the line so far may be a preprocessor's
  let held = false
  quasis.forEach((text, part) => {
    const lines = text.split('\n')
    let joined = ''
    lines.forEach((line, k) => {
      if (k > 0 || part === 0) held = /^\s*#/.test(line)
      joined += line
      if (k === lines.length - 1) return
      const joins = !held && /[;{},]$/.test(line) && /^\s*[^\s#]/.test(lines[k + 1])
      if (!joins) joined += '\n'
    })
    out += mergeDeclarations(joined)
    if (part === exprs.length) return
    out += exprs[part]
    held ||= !NUMBER_EXPR.test(exprs[part])
  })
  return out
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

/** Where `BloomEffect` builds the blur it draws only with `mipmapBlur: false`. */
const BLOOM_KAWASE = /(this\.renderTarget\.texture\.name = "Bloom\.Target";\n\s*this\.blurPass = )new KawaseBlurPass\(\{ kernelSize \}\)/

/**
 * Leaves postprocessing's Kawase blur (pass, material and shaders) out of the bundle: `BloomEffect` builds one whatever
 * its options, and never draws it with `mipmapBlur`, which the game's bloom uses (`shaderCuts.test.ts` holds `src/` to it,
 * #2597). A stub takes the two calls it still makes. Throws when the line isn't where postprocessing 6.38 puts it.
 * @param {string} code
 * @returns {string}
 */
export function dropBloomKawaseBlur(code) {
  if (!BLOOM_KAWASE.test(code)) throw new Error("dropBloomKawaseBlur: no KawaseBlurPass in postprocessing's BloomEffect")
  return code.replace(BLOOM_KAWASE, '$1{ initialize() {}, resolution: { copy() {} } }')
}
