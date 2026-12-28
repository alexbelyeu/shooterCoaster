/**
 * Build-time swap of a thrown error's message for its source position (`vite.config.ts`, #2149): in a shipped build
 * `throw new Error(<string or template literal>)` throws `Error('<file>:<line>')` instead (the file's name without
 * its extension: `mechanics:21`), so the prose that explains a broken level config or a misuse stays in dev and the unit
 * tests (which run the source) and out of every player's download. The check itself still runs: only its message changes, and the tag with the deployed commit
 * (`__APP_VERSION__`, also on telemetry errors) finds the line. A message built any other way (a variable, a call,
 * a template holding a backtick) is left as it is.
 */
const THROW = /throw new Error\(\s*(`(?:[^`\\]|\\.)*`|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')\s*,?\s*\)/g

/** `code` with each literal thrown message replaced by `<file>:<line>`, the line the `throw` starts on. */
export function tagThrows(code, file) {
  return code.replace(THROW, (_match, _message, offset) => `throw new Error("${file}:${lineAt(code, offset)}")`)
}

const lineAt = (code, offset) => code.slice(0, offset).split('\n').length

/** The score compiler's complaints about a line, and those about a bar (`BAR_COMPLAINT`), which keep `where` it is: their caller reads the bar number from it (#2943). */
const COMPLAINT = /(?<!\.)\berr\(([\w.[\]]+), (`[^`]*`|'(?:[^'\\\n]|\\.)*')\)/g
const BAR_COMPLAINT = /\bctx\.err\(`[^`]*\bwhere\b[^`]*`\)/g

/** `scrim/score.ts` with each complaint about a score line replaced by its source position, a bar's by the bar's: the unit tests, which run the source, are what a composer reads. */
export function tagScoreErrors(code) {
  return code.replace(COMPLAINT, (_match, line, _message, offset) => `err(${line}, 'score:${lineAt(code, offset)}')`).replace(BAR_COMPLAINT, 'ctx.err(where)')
}

/** three's files whose misuse messages builds shorten (`shortThreeErrors`). */
export const THREE_FILES = /\/node_modules\/three\/(build\/three\.(core|module)|examples\/jsm\/utils\/BufferGeometryUtils)\.js$/
/** A logged or thrown message of plain strings and names, and at most one value after it. */
const MISUSE = /(console\.error|throw new Error)\(\s*(['"])(THREE\.[^\s'"]+(?: \.\w+\(\))?|blur direction)(?:\\.|(?!\2).)*\2(?: \+ (?:[\w.]+|'[^']*'))*(?:, *[\w.]+)?\s*\)/g

/** The six throws about a render target's depth texture, whose messages don't name three (#2859). */
const DEPTH_MISUSE = /throw new Error\( '[^']*depth ?texture[^']*' \)/gi

/**
 * three's `console.error('THREE.Object3D.add: object not an instance of …')` keeps only who complains (#2353), as do its
 * `throw new Error('THREE.…')`s (#2377): the prose
 * explains a misuse to whoever is writing the code. What a player's machine can cause (a shader, a lost context, WebGL 1) keeps its words.
 */
export function shortThreeErrors(code) {
  return code.replace(MISUSE, (all, raise, _quote, who) => (/shader|context|WebGL 1/i.test(all) ? all : `${raise}('${who}')`))
    .replace(DEPTH_MISUSE, "throw new Error('THREE.DepthTexture')")
}

/** react-three-fiber's file that throws its misuse messages, and those of react and the two libraries it brings in (`shortFiberErrors`). */
export const FIBER_FILE = /\/node_modules\/(@react-three\/fiber\/dist\/events-[\w.-]+|react-use-measure\/dist\/index|react-dom\/cjs\/react-dom-client\.production|react\/cjs\/react\.production)\.js$/

/**
 * react-three-fiber's `R3F: …` errors, react-use-measure's missing ResizeObserver and react-dom's stray form submit keep
 * their first sentence: the advice and the docs link after it are for whoever is writing the code. So do react's own two (#2859).
 */
export function shortFiberErrors(code) {
  return code.replace(/(Error\((["'`])(?:R3F: |This browser |A React form )(?:(?!\2\)).)*?[.!]) [A-Z].*?\2\)/g, '$1$2)')
    .replace('). If you meant to render a collection of children, use an array instead.', ').')
    .replace('state variables to update or a function which returns an object of state variables.', 'state variables.')
}
