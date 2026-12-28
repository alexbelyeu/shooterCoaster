/**
 * Build-time cut of the libraries' methods nothing in the bundle ever names (`vite.config.ts`, #2723). Tree shaking keeps
 * every method of a class it keeps, so a used `Vector3` brings `setFromCylindrical` along. `unreadMethods.json` lists the
 * names per file; `assertUnread` fails a build whose chunks name one, so game code that starts using a method (or an
 * upgrade that does) takes its name out of the list instead of shipping a call to nothing.
 *
 * `node scripts/unreadMethods.mjs` after `npm run build` prints what else has gone unread, by chunk.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAst } from 'rollup/parseAst'

/** Library file (its path in `node_modules`, `*` for a hash) → method names. */
export const UNREAD = JSON.parse(fs.readFileSync(new URL('./unreadMethods.json', import.meta.url), 'utf8'))

/** The names to drop from the module `id`, or undefined. */
export function unreadIn(id) {
  return UNREAD[id.slice(id.lastIndexOf('/node_modules/') + '/node_modules/'.length).replace(/-\w+\.esm\.js$/, '-*.esm.js')]
}

const IDENTIFIER = /[A-Za-z_$][\w$]*/g
const isFunction = (node) => /Function/.test(node.type)

/** Every named function a library hangs off an object, as `{ name, start, end, instead }`: class methods and `x.name = function …` statements, and with `aliases` `x.name = fn` ones, which could as well be data. */
function namedFunctions(ast, aliases = false) {
  const found = []
  const add = (key, node, instead = '') => found.push({ name: key.name, start: node.start, end: node.end, instead })
  const visit = (node) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(visit)
    if (node.type === 'MethodDefinition' && node.kind !== 'constructor' && !node.computed && node.key.type === 'Identifier') add(node.key, node)
    // An assignment nothing reads the value of: a statement, or any but the last of a minified `a.b = …, a.c = …` run.
    const unread = node.type === 'ExpressionStatement' ? [node.expression] : node.type === 'SequenceExpression' ? node.expressions.slice(0, -1) : []
    for (const e of unread) {
      if (e.type === 'AssignmentExpression' && e.left.type === 'MemberExpression' && !e.left.computed && (isFunction(e.right) || (aliases && e.right.type === 'Identifier'))) add(e.left.property, e, '0')
    }
    for (const key in node) if (typeof node[key] === 'object') visit(node[key])
  }
  visit(ast)
  return found
}

/** `code` without the functions named in `names`. Throws on a name the file doesn't have. */
export function dropMethods(code, names) {
  const wanted = new Set(names)
  const cuts = namedFunctions(parseAst(code), true).filter((f) => wanted.has(f.name))
  const missing = names.filter((name) => !cuts.some((f) => f.name === name))
  if (missing.length) throw new Error(`dropMethods: not in the library any more: ${missing.join(', ')} (scripts/unreadMethods.json)`)
  return blank(code, cuts)
}

/** Cuts the spans out, leaving `instead`: an assignment becomes `0`, so the statement or sequence around it still parses. */
function blank(code, cuts) {
  let out = ''
  let at = 0
  for (const { start, end, instead } of cuts.sort((a, b) => a.start - b.start)) {
    if (start < at) continue
    out += code.slice(at, start) + instead
    at = end
  }
  return out + code.slice(at)
}

/** Throws when one of `chunks` (their code) names a method the build dropped. */
export function assertUnread(chunks, unread = UNREAD) {
  const names = new Set(Object.values(unread).flat())
  const read = new Set()
  for (const code of chunks) for (const [word] of code.matchAll(IDENTIFIER)) if (names.has(word)) read.add(word)
  if (read.size) throw new Error(`The bundle names library methods the build drops: ${[...read].join(', ')}. Take them out of scripts/unreadMethods.json.`)
}

/** What nothing names in `chunks` (`{ file: code }`) but its own definition, found again once those are gone, until none is left. */
export function findUnread(chunks) {
  const code = { ...chunks }
  const found = {}
  for (;;) {
    const uses = new Map()
    const defs = {}
    for (const [file, text] of Object.entries(code)) {
      for (const [word] of text.matchAll(IDENTIFIER)) uses.set(word, (uses.get(word) ?? 0) + 1)
      defs[file] = namedFunctions(parseAst(text))
    }
    for (const { name } of Object.values(defs).flat()) uses.set(name, uses.get(name) - 1)
    let cut = false
    for (const file in defs) {
      // The browser reads `onload` and its like.
      const unread = defs[file].filter(({ name }) => uses.get(name) === 0 && !/^on[a-z]/.test(name))
      if (!unread.length) continue
      cut = true
      found[file] = [...new Set([...(found[file] ?? []), ...unread.map(({ name }) => name)])]
      code[file] = blank(code[file], unread)
    }
    if (!cut) return found
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = path.resolve('dist/assets')
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'))
  const found = findUnread(Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')])))
  for (const [file, names] of Object.entries(found)) console.log(`${file}: ${names.sort().join(' ')}`)
}
