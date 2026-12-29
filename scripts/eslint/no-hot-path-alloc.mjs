/**
 * `sc/no-hot-path-alloc`: hard rule 8. Allocation is an error inside a `useFrame(...)` callback, inside the `frame` of a
 * `defineHook({ ... })` e2e hook module (it runs every frame of <E2EFrameProbe>), inside any function of a `*.hot.ts`
 * module (its module scope holds the scratch objects) and inside a frame closure: one returned as `frame` (`createRun`'s
 * `return { targets, frame }`), one passed to `useFrame` by name, or one a `useMemo` returns and a `useFrame` calls
 * (`fly` in TowCarrier.tsx). Any other function a `useFrame` calls is not checked: most are cold (a kill, a boss's death).
 * A `throw` is a crash path and never checked.
 */
const COPYING_METHODS = new Set(['map', 'filter', 'slice', 'concat', 'flat', 'clone'])
const isFunction = (node) =>
  node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression' || node.type === 'FunctionDeclaration'
const isCallOf = (node, name) => node?.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === name
/** `node` is what `useFrame` is given: its callback, or the callback's name. */
const isUseFrameArg = (node) => isCallOf(node.parent, 'useFrame') && node.parent.arguments[0] === node
const isHookFrame = (fn) => {
  const prop = fn.parent
  if (prop?.type !== 'Property' || prop.value !== fn || prop.computed) return false
  const key = prop.key.type === 'Identifier' ? prop.key.name : prop.key.value
  const call = prop.parent.parent
  return key === 'frame' && isCallOf(call, 'defineHook') && call.arguments[0] === prop.parent
}
const namedBy = (node) => (node.parent.type === 'VariableDeclarator' && node.parent.id.type === 'Identifier' ? node.parent : null)
/** `node` is the value in `return { frame }` or `return { frame: node }`. */
const isReturnedFrame = (node) =>
  node.parent.type === 'Property' && node.parent.value === node && !node.parent.computed && node.parent.key.name === 'frame' &&
  node.parent.parent.parent.type === 'ReturnStatement'
const memberName = (callee) =>
  callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier' ? callee.property.name : null

export default {
  meta: {
    type: 'problem',
    docs: { description: 'No allocations inside useFrame callbacks, defineHook frames, frame closures or *.hot.ts functions (CLAUDE.md hard rule 8)' },
    schema: [],
    messages: {
      alloc:
        '{{what}} allocates every frame. Reuse a module-scope or useMemo scratch object and work in place ' +
        '(docs/HEAP-BOTTLENECKS.md), or allow-list a cold line: `// eslint-disable-next-line sc/no-hot-path-alloc -- <why>`.',
    },
  },
  create(context) {
    const hotFile = /\.hot\.ts$/.test(context.filename)
    const { sourceCode } = context

    const enclosingFunction = (node) => sourceCode.getAncestors(node).findLast(isFunction)
    const isCalledByUseFrame = (id) => {
      const caller = id.parent.type === 'CallExpression' && id.parent.callee === id && enclosingFunction(id)
      return Boolean(caller) && isUseFrameArg(caller)
    }
    const hasUse = (declaration, isUse) =>
      sourceCode.getDeclaredVariables(declaration)[0].references.some((r) => isUse(r.identifier))
    /** The `const` holding the function that a `useMemo` factory returns as `fn`. */
    const memoOf = (fn) => {
      const factory = fn.parent.type === 'ReturnStatement' ? enclosingFunction(fn) : fn.parent.body === fn ? fn.parent : null
      return factory && isCallOf(factory.parent, 'useMemo') ? namedBy(factory.parent) : null
    }
    const findFrameClosure = (fn) => {
      if (isReturnedFrame(fn)) return true
      const own = fn.type === 'FunctionDeclaration' ? fn.id && fn : namedBy(fn)
      if (own) return hasUse(own, (id) => isReturnedFrame(id) || isUseFrameArg(id))
      const memo = memoOf(fn)
      return memo !== null && hasUse(memo, (id) => isUseFrameArg(id) || isCalledByUseFrame(id))
    }
    const frameClosures = new WeakMap()
    const isFrameClosure = (fn) => {
      if (!frameClosures.has(fn)) frameClosures.set(fn, findFrameClosure(fn))
      return frameClosures.get(fn)
    }

    const isHot = (node) => {
      const ancestors = sourceCode.getAncestors(node)
      return !ancestors.some((a) => a.type === 'ThrowStatement') &&
        ancestors.some((a) => isFunction(a) && (hotFile || isUseFrameArg(a) || isHookFrame(a) || isFrameClosure(a)))
    }
    const report = (node, what) => {
      if (isHot(node)) context.report({ node, messageId: 'alloc', data: { what } })
    }

    const closure = (node) => report(node, 'A closure')
    return {
      NewExpression: (node) => report(node, '`new`'),
      ObjectExpression: (node) =>
        report(node, node.properties.some((p) => p.type === 'SpreadElement') ? 'An object spread' : 'An object literal'),
      ArrayExpression: (node) =>
        report(node, node.elements.some((e) => e?.type === 'SpreadElement') ? 'An array spread' : 'An array literal'),
      SpreadElement(node) {
        if (node.parent.type === 'CallExpression' || node.parent.type === 'NewExpression') report(node, 'A spread argument')
      },
      FunctionExpression: closure,
      ArrowFunctionExpression: closure,
      FunctionDeclaration: closure,
      ForOfStatement(node) {
        const left = node.left.type === 'VariableDeclaration' ? node.left.declarations[0].id : node.left
        if (left.type === 'ArrayPattern') report(node, 'A destructuring `for…of` (an iterator and an entry array per item)')
      },
      TemplateLiteral(node) {
        if (node.expressions.length > 0) report(node, 'A template string')
      },
      CallExpression(node) {
        const name = memberName(node.callee)
        if (!name) return
        if (COPYING_METHODS.has(name)) report(node, `\`.${name}()\``)
        else if (name === 'from' && node.callee.object.type === 'Identifier' && node.callee.object.name === 'Array') {
          report(node, '`Array.from`')
        }
      },
    }
  },
}
