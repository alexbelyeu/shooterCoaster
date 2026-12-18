/**
 * `sc/no-connect-as-arg`: Web Audio's `a.connect(b)` returns `b`, not `a`, so passing
 * `f(G(S, 0.7).connect(out))` hands `f` the destination and the gain node sits unfed (#1516: a kill
 * accent played at unity instead of 0.7). Make the node, connect it, then pass the node.
 * Chaining (`a.connect(b).connect(c)`) is fine: that is the callee, not an argument.
 */
const isConnect = (node) =>
  node?.type === 'CallExpression' &&
  node.callee.type === 'MemberExpression' &&
  !node.callee.computed &&
  node.callee.property.name === 'connect'

export default {
  meta: {
    type: 'problem',
    docs: { description: 'no `x.connect(y)` passed as an argument: it evaluates to y, not x' },
    schema: [],
    messages: {
      banned:
        '`.connect()` returns its destination, so this passes the destination, not the node. ' +
        'Create the node, connect it, then pass the node.',
    },
  },
  create(context) {
    const check = (args) => {
      for (const arg of args) if (isConnect(arg)) context.report({ node: arg, messageId: 'banned' })
    }
    return {
      CallExpression(node) { check(node.arguments) },
      NewExpression(node) { check(node.arguments) },
    }
  },
}
