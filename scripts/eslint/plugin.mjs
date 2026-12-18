/** The repo's own ESLint rules (`sc/*`), wired up in `eslint.config.js`. */
import noConnectAsArg from './no-connect-as-arg.mjs'
import noHotPathAlloc from './no-hot-path-alloc.mjs'
import noMathRandom from './no-math-random.mjs'
import noSrcInApi from './no-src-in-api.mjs'
import oneSlowMoWriter from './one-slow-mo-writer.mjs'

export default {
  meta: { name: 'eslint-plugin-sc' },
  rules: {
    'no-connect-as-arg': noConnectAsArg,
    'no-hot-path-alloc': noHotPathAlloc,
    'no-math-random': noMathRandom,
    'no-src-in-api': noSrcInApi,
    'one-slow-mo-writer': oneSlowMoWriter,
  },
}
