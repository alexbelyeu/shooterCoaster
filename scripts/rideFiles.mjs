/**
 * The files a ride downloads besides the title's, by name, for `src/canvas/rideAhead.ts` to fetch before PLAY is pressed (#3018):
 * a built chunk's hashed name is known only once the build is done, so the `rideFiles()` plugin (`vite.config.ts`) writes the lists over `RIDE_FILES_SLOT`.
 */
export const RIDE_FILES_SLOT = '__RIDE_FILES__'

const LEVEL_CORE = '/src/canvas/LevelScene.tsx'
/** The run's screens, the score player and the sound engine: what every ride imports on PLAY. */
const EVERY_RIDE = ['/src/app/playScreens.ts', '/src/audio/scrim/player.ts', '/src/audio/arcade/engine.ts']
const WORLD = /\/biomes\/(\w+)\/world\.ts$/

/**
 * @typedef {{ type: string, fileName: string, isEntry?: boolean, facadeModuleId?: string | null, moduleIds?: string[], imports?: string[] }} Output
 * @param {Record<string, Output>} bundle Rollup's output bundle
 * @returns {{ ride: string[], worlds: Record<string, string[]> }} chunk names without `assets/` and `.js`: what every ride loads and each
 * world's own, with their static imports, less what the title has already loaded (the page's scripts and the level core)
 */
export function rideFiles(bundle) {
  const chunks = Object.values(bundle).filter((out) => out.type === 'chunk')
  const holding = (module) => {
    const chunk = chunks.find((c) => c.facadeModuleId?.endsWith(module) || c.moduleIds?.some((id) => id.endsWith(module)))
    if (!chunk) throw new Error(`rideFiles: no chunk holds ${module}`)
    return chunk
  }
  const withImports = (chunk, seen) => {
    if (!chunk || seen.has(chunk.fileName)) return []
    seen.add(chunk.fileName)
    return [chunk.fileName, ...(chunk.imports ?? []).flatMap((file) => withImports(bundle[file], seen))]
  }
  const short = (files) => files.map((file) => file.replace(/^assets\/(.*)\.js$/, '$1'))

  const seen = new Set()
  for (const entry of chunks.filter((c) => c.isEntry)) withImports(entry, seen)
  withImports(holding(LEVEL_CORE), seen)
  const ride = short(EVERY_RIDE.flatMap((module) => withImports(holding(module), seen)))
  const worlds = {}
  for (const chunk of chunks) {
    const biome = WORLD.exec(chunk.facadeModuleId ?? '')?.[1]
    if (biome) worlds[biome] = short(withImports(chunk, new Set(seen)))
  }
  return { ride, worlds }
}
