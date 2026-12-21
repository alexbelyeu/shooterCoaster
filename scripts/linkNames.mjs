/**
 * Build-time names for what chunks share (`vite.config.ts`, #2222). Rollup already gives every binding that crosses
 * chunks a one- or two-letter name, then terser picks each chunk's local name on its own, so the lists at a chunk's ends
 * read `import{de as a,a0 as i}`: pairs of random letters gzip can't fold. Naming the local binding after the shared one
 * leaves `import{de,a0}`.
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
