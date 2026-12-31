/**
 * check:bundle's per-chunk budgets (#1509): each world's chunk against its own `worldChunkGzipKB` entry, everything else a
 * player can download against `sharedJsGzipKB`. A set piece that stays in its world's chunk then passes on its world's
 * room alone, while the code every level loads (`index`, `LevelScene`, the audio engine) still can't creep up unnoticed.
 * Pure, so `bundleBudgets.test.ts` can drive it without a build.
 */

/** A world's chunk, named by vite.config.ts's `chunkFileNames` after its biome (#862): `world-<biome>-<hash>.js`. */
const WORLD_CHUNK = /^world-([A-Za-z0-9]+)-[\w-]+\.js$/

/** The biome whose world chunk `file` is, or null: any other chunk (a lazy screen, the audio engine, `three`) is shared. */
export function worldOf(file) {
  return WORLD_CHUNK.exec(file)?.[1] ?? null
}

/** `budgets.worldChunkGzipKB` without its `_comment`. */
export function worldBudgets(budgets) {
  return Object.fromEntries(Object.entries(budgets.worldChunkGzipKB ?? {}).filter(([key]) => !key.startsWith('_')))
}

/** The `?perf=1` recorder's chunk (`src/perf/`, `core/hitchLog.ts`), the one query-only chunk of our own code the budgets leave out (#3214). */
export const RECORDER_CHUNK = /^startPerfRecorder-[\w-]+\.js$/
const RECORDER_STATIC_IMPORT = /\b(?:from|import)\s*["']\.\/startPerfRecorder-[\w-]+\.js["']/

/**
 * Why the recorder's chunk can't be left out: a page without `?perf=1` would download it. `startup`: the files index.html
 * loads; `chunks`: the chunks a player can download ({ file, text }), which may only reach it with `import()`.
 */
export function recorderFailures(startup, chunks) {
  const failures = startup.filter((file) => RECORDER_CHUNK.test(file)).map((file) => `index.html loads the ?perf=1 recorder: ${file}`)
  for (const { file, text } of chunks) {
    if (RECORDER_STATIC_IMPORT.test(text)) failures.push(`${file} imports the ?perf=1 recorder statically, so players download it (only import() behind perfRequested() may reach it)`)
  }
  return failures
}

const kb = (bytes) => (bytes / 1024).toFixed(1)

/**
 * `chunks`: the chunks a player can download ({ file, gz } in bytes; check-bundle.mjs leaves the e2e hook, theme options and `?perf=1` recorder out).
 * Returns one line per world and one for shared JS, and a failure for a world or shared JS over its budget, a world chunk
 * with no budget, and a budget whose world the build has no chunk of (a renamed chunk would otherwise count as shared).
 */
export function checkChunkBudgets(chunks, budgets) {
  const budgetOf = worldBudgets(budgets)
  const worldGz = new Map()
  let sharedGz = 0
  for (const { file, gz } of chunks) {
    const world = worldOf(file)
    if (world) worldGz.set(world, (worldGz.get(world) ?? 0) + gz)
    else sharedGz += gz
  }
  const lines = []
  const failures = []
  for (const [world, gz] of [...worldGz].sort(([a], [b]) => a.localeCompare(b))) {
    const budget = budgetOf[world]
    if (budget === undefined) {
      lines.push(`world-${world} ${kb(gz)} KB gz (no budget)`)
      failures.push(`world-${world} has no budget: add worldChunkGzipKB.${world} to budgets.json (a Director decision)`)
      continue
    }
    lines.push(`world-${world} ${kb(gz)} KB gz (budget ${budget})`)
    if (gz > budget * 1024) failures.push(`world-${world} ${kb(gz)} KB gz, budget ${budget} KB: ${kb(gz - budget * 1024)} KB over`)
  }
  for (const world of Object.keys(budgetOf)) {
    if (!worldGz.has(world)) failures.push(`worldChunkGzipKB.${world} has no world-${world}-*.js chunk in the build (renamed or removed?)`)
  }
  lines.push(`Shared JS ${kb(sharedGz)} KB gz (budget ${budgets.sharedJsGzipKB}): every chunk a player can download but the worlds'`)
  if (sharedGz > budgets.sharedJsGzipKB * 1024) {
    failures.push(`shared JS ${kb(sharedGz)} KB gz, budget ${budgets.sharedJsGzipKB} KB: ${kb(sharedGz - budgets.sharedJsGzipKB * 1024)} KB over (code every level loads; can it live in a world chunk?)`)
  }
  return { lines, failures, sharedGz, worldSizes: Object.fromEntries([...worldGz].map(([world, gz]) => [`world-${world}`, gz])) }
}
