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
  return code.replace(THROW, (_match, _message, offset) => {
    const line = code.slice(0, offset).split('\n').length
    return `throw new Error(${JSON.stringify(`${file}:${line}`)})`
  })
}
