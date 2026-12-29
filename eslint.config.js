// `npm run lint`. typescript-eslint's recommended rules (not type-aware, no formatting rules) plus the
// repo's own rules in scripts/eslint/ (`sc/*`), each enforcing a rule CLAUDE.md used to only state.
import tseslint from 'typescript-eslint'
import sc from './scripts/eslint/plugin.mjs'

/**
 * Files where every `Math.random` is cosmetic or swaps the global for a seeded render, so the rule
 * is off for the whole file. Anywhere else, a cosmetic use is allowed one line at a time:
 * `// eslint-disable-next-line sc/no-math-random -- cosmetic: <why>`.
 */
const MATH_RANDOM_ALLOWED = [
  'src/effects/ParticleExplosion.tsx', // each death burst's particle spray
  'src/entities/bosses/BossConfetti.tsx', // the boss-defeat confetti
  'src/combat/MuzzleFlash.tsx', // the flash's spin, size and spikes per shot
  'src/audio/scrim/synth.ts', // noise buffers and LFO detune: offline renders seed the global (below)
  'src/audio/arcade/engine.ts', // per-shot pitch jitter
  // These swap `Math.random` for `createRng(seed)` around a render, so it is byte-identical run to run.
  'src/audio/offlineRender.ts',
  'src/audio/arcade/bake.ts',
  'src/testing/audioRender.ts',
]

/** The game's code, and the new-world templates (scripts/new-world/) that `npm run new-world` copies into it. */
const SRC = ['src/**/*.{ts,tsx}', 'scripts/new-world/**/*.{ts,tsx}']

export default tseslint.config(
  { ignores: ['dist*/**', 'node_modules/**', 'e2e-results/**', 'docs/**', 'public/**'] },
  {
    files: [...SRC, 'api/**/*.ts'],
    extends: [tseslint.configs.recommended],
    plugins: { sc },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { args: 'none', varsIgnorePattern: '^_' }],
    },
  },
  {
    // framer-motion's full `motion` component carries its animation engine into the startup JS (#861): the UI uses `m`
    // under `LazyMotion strict` (App.tsx), which throws on a `motion.*` only when that screen renders.
    // The e2e hook (with its `testing/hooks/` modules) is a lazy chunk only `?e2e=1` loads (#1113): a static import folds it back into the entry chunk, where
    // check:bundle can't see it (no `e2eHook-*` file is left). Game code imports `e2eState`; type-only imports are fine.
    files: SRC,
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'framer-motion', importNames: ['motion'], message: 'Use `m` (App.tsx mounts LazyMotion strict, #861).' }],
          patterns: [
            {
              group: ['**/testing/e2eHook', './e2eHook', '**/testing/hooks/*'],
              allowTypeImports: true,
              message: 'The e2e hook is a lazy chunk (#1113): import state from `@/testing/e2eState`, or `import()` the hook.',
            },
          ],
        },
      ],
    },
  },
  {
    files: SRC,
    ignores: MATH_RANDOM_ALLOWED,
    rules: { 'sc/no-math-random': 'error' },
  },
  {
    files: SRC,
    ignores: ['src/**/*.test.ts'],
    rules: { 'sc/no-hot-path-alloc': 'error' },
  },
  {
    // Web Audio's connect() returns its destination: passed as an argument, it bypasses the node it was called on (#1516).
    files: SRC,
    rules: { 'sc/no-connect-as-arg': 'error' },
  },
  {
    // Builds drop a property read whose value goes unused (`pure_getters`, vite.config.ts, #2943)
    files: SRC,
    rules: {
      'no-restricted-syntax': ['error', { selector: "UnaryExpression[operator='void'] > MemberExpression", message: 'Builds drop this read: force a layout with `void el.getBoundingClientRect()`.' }],
    },
  },
  {
    // The one writer of the store's timeScale / frenzy stage, and the store that declares them.
    files: SRC,
    ignores: ['src/**/*.test.ts', 'src/combat/slowMo.hot.ts', 'src/store/useGameStore.ts'],
    rules: { 'sc/one-slow-mo-writer': 'error' },
  },
  {
    // Placement maths (#546: a loop `const reach` hid the readable-range parameter of the same name and silently
    // switched off the trackside in-view flip). Clean here; the rest of src has older shadows to work through first.
    files: ['src/entities/spawning/**/*.ts', 'src/levels/**/*.ts', 'scripts/new-world/**/*.ts'],
    rules: { '@typescript-eslint/no-shadow': 'error' },
  },
  {
    files: ['api/**/*.ts'],
    ignores: ['api/**/*.test.ts'],
    rules: { 'sc/no-src-in-api': 'error' },
  },
)
