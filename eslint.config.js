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

/**
 * `motion` ships its animation engine at startup, and throws under `LazyMotion strict` only when its screen renders (#861).
 * A static import of the e2e hook folds its lazy chunk into the entry one, where check:bundle can't see it (#1113).
 */
const restrictedImports = (...patterns) => [
  'error',
  {
    paths: [{ name: 'framer-motion', importNames: ['motion'], message: 'Use `m` (App.tsx mounts LazyMotion strict, #861).' }],
    patterns: [
      {
        group: ['**/testing/e2eHook', './e2eHook', '**/testing/hooks/*'],
        allowTypeImports: true,
        message: 'The e2e hook is a lazy chunk (#1113): import state from `@/testing/e2eState`, or `import()` the hook.',
      },
      ...patterns,
    ],
  },
]

const TEST_ONLY_MODULES = {
  group: ['**/e2eDefaults', '**/previewWorlds', '**/spareInstruments', '**/audioRender'],
  allowTypeImports: true,
  message: 'Test-only module, players would download it (#3328): use `@/testing/e2eState`, or move the instrument to `scrim/synth.ts`.',
}
const TEST_ONLY_IMPORTERS = ['src/testing/e2eHook.tsx', 'src/testing/e2eDefaults.ts', 'src/testing/audioRender.ts', 'src/testing/hooks/**', 'src/**/*.test.ts']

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
    files: SRC,
    rules: { '@typescript-eslint/no-restricted-imports': restrictedImports(TEST_ONLY_MODULES) },
  },
  {
    files: TEST_ONLY_IMPORTERS,
    rules: { '@typescript-eslint/no-restricted-imports': restrictedImports() },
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
