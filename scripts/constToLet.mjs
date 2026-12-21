/**
 * Build-time swap of each `const` declared inside a function for `let` (`vite.config.ts`, #2222), run on each chunk
 * before terser: terser then joins neighbouring declarations it otherwise keeps apart by kind, and gzip meets one
 * keyword instead of two. Both kinds scope the same way, so only an assignment to a `const` (which TypeScript rejects)
 * would behave differently. Module-level `const`s stay: V8 folds them into hot code, and three's maths ran ~10% slower
 * with them swapped (DECISIONS). It works from the parsed chunk, so a `const` inside a string or a shader stays.
 */
export function constToLet(code, ast) {
  const starts = []
  const visit = (node, inFunction) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach((child) => visit(child, inFunction))
    if (inFunction && node.type === 'VariableDeclaration' && node.kind === 'const') starts.push(node.start)
    const inside = inFunction || /Function/.test(node.type)
    Object.values(node).forEach((child) => visit(child, inside))
  }
  visit(ast, false)
  let out = ''
  let end = 0
  for (const start of starts.sort((a, b) => a - b)) {
    out += code.slice(end, start) + 'let'
    end = start + 'const'.length
  }
  return out + code.slice(end)
}
