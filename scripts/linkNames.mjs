/**
 * Build-time names for what chunks share (`vite.config.ts`, #2222): terser names each chunk's locals on its own, so import
 * lists read `import{de as a,a0 as i}`, letter pairs gzip can't fold; named after the shared binding they are `import{de,a0}`.
 */
const SHORT = /^(?!do$|if$|in$)[A-Za-z_$][\w$]?$/

/**
 * Terser `nameCache.vars.props` for a chunk's parsed code (ESTree): `$<local>` → the shared name of each import and
 * export. A name two chunks both export goes to its first import, and longer ones (`default`) are left alone.
 */
export function linkNames(ast) {
  const names = {}
  const taken = new Set()
  const link = (local, shared) => {
    if (`$${local}` in names || taken.has(shared) || !SHORT.test(shared)) return
    names[`$${local}`] = shared
    taken.add(shared)
  }
  for (const node of ast.body) {
    if (node.type === 'ImportDeclaration') {
      for (const s of node.specifiers) if (s.type === 'ImportSpecifier') link(s.local.name, s.imported.name)
    } else if (node.type === 'ExportNamedDeclaration' && !node.source) {
      for (const s of node.specifiers) link(s.local.name, s.exported.name)
    }
  }
  return names
}

/** First letters and single names in the order they are handed out: capitals first alone (terser calls most locals by the small ones), then the letters minified code uses most. */
const SINGLE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ_$zyxwvumkjhgfdcbqpliornsate'
const FIRST = 'etansorilcfuhdmpgxbyvwMSzCkATjPEIRLFOBDNGHqUVWXYZKJQ_$'
const SECOND = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_$0123456789'

function* freeNames(taken) {
  for (const a of SINGLE) if (!taken.has(a)) yield a
  for (const a of FIRST) for (const b of SECOND) if (SHORT.test(a + b) && !taken.has(a + b)) yield a + b
}

/**
 * One name per shared binding across the whole build (#2851): Rollup names each chunk's exports from `a` on, so a chunk
 * importing from ten others has to alias most of what it takes (`e as te`). Returns `<file>|<export>` → its own name,
 * the shortest to the most imported. `keeps(chunk, name)` marks exports that must stay as they are; no other gets their name.
 */
export function uniqueNames(chunks, keeps) {
  const importers = {}
  for (const chunk of chunks) {
    for (const [file, names] of Object.entries(chunk.importedBindings)) {
      for (const name of names) importers[`${file}|${name}`] = (importers[`${file}|${name}`] ?? 0) + 1
    }
  }
  const taken = new Set()
  const open = []
  for (const chunk of chunks) {
    for (const name of chunk.exports) {
      if (!SHORT.test(name) || keeps(chunk, name)) taken.add(name)
      else open.push({ key: `${chunk.fileName}|${name}`, order: `${chunk.name}|${name}` })
    }
  }
  const uses = ({ key }) => importers[key] ?? 0
  open.sort((a, b) => uses(b) - uses(a) || (a.order < b.order ? -1 : 1))
  const free = freeNames(taken)
  return Object.fromEntries(open.map(({ key }) => [key, free.next().value]))
}

/** The `n.x` of Rollup's `import("./chunk.js").then(n=>n.x)`, or undefined for any other use of the import. */
function pickedExport(call) {
  const [pick] = call.arguments
  const picked = call.callee.property?.name === 'then' && pick?.type === 'ArrowFunctionExpression' && pick.body.type === 'MemberExpression' && pick.body
  return picked && !picked.computed && picked.object.name === pick.params[0]?.name ? picked.property : undefined
}

/**
 * Rewrites a chunk's links to `names` (`uniqueNames`), each list sorted. `fileOf` turns an import's source into the
 * file it means. `whole` lists the chunks a dynamic import takes whole, so by their modules' own export names.
 */
export function renameLinks(code, ast, file, names, fileOf) {
  const nameIn = (from, name) => names[`${from}|${name}`] ?? name
  const edits = []
  const whole = []
  const list = (specifiers, link) => {
    const links = specifiers.map(link)
    // A list with no new name stays as it is: three's chunk keeps its hash.
    if (!links.some(([name], i) => name !== (specifiers[i].imported ?? specifiers[i].exported).name)) return
    links.sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1))
    edits.push([specifiers[0].start, specifiers.at(-1).end, links.map(([, text]) => text).join(',')])
  }
  for (const node of ast.body) {
    if (node.type === 'ImportDeclaration' && node.specifiers.every((s) => s.type === 'ImportSpecifier')) {
      list(node.specifiers, ({ imported, local }) => {
        const name = nameIn(fileOf(node.source.value), imported.name)
        return [name, `${name} as ${local.name}`]
      })
    } else if (node.type === 'ExportNamedDeclaration' && !node.declaration && !node.source) {
      list(node.specifiers, ({ local, exported }) => {
        const name = nameIn(file, exported.name)
        return [name, `${local.name} as ${name}`]
      })
    } else if (/^(Import|Export(Named|All))Declaration$/.test(node.type) && node.source) {
      throw new Error(`${file}: a link renameLinks can't rename: ${code.slice(node.start, node.end)}`)
    }
  }
  const visit = (node, call) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach((child) => visit(child, call))
    if (node.type === 'ImportExpression') {
      const from = fileOf(node.source.value)
      const picked = call?.callee.object === node && pickedExport(call)
      if (picked) edits.push([picked.start, picked.end, nameIn(from, picked.name)])
      else whole.push(from)
    }
    Object.values(node).forEach((child) => visit(child, node.type === 'CallExpression' ? node : call))
  }
  visit(ast.body)
  let out = ''
  let end = 0
  for (const [from, to, text] of edits.sort(([a], [b]) => a - b)) {
    out += code.slice(end, from) + text
    end = to
  }
  return { code: out + code.slice(end), whole }
}
