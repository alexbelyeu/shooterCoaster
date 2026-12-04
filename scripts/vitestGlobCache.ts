import type { Plugin } from 'vitest/config'

/**
 * True when a module's source calls `import.meta.glob`, typed (`import.meta.glob<T>(…)`) or not.
 * Such a module's transform depends on which files the glob matches, not just on its own source.
 */
export function readsGlob(source: string): boolean {
  return /import\.meta\.glob\s*[<(]/.test(source)
}

/**
 * Keeps every module that calls `import.meta.glob` out of Vitest's on-disk module cache
 * (`node_modules/.vitest-cache`), so a file added under a glob shows up in the next local run (#1558).
 * Vitest bails out of caching such a module itself, but only on the literal `import.meta.glob(`: the
 * typed `import.meta.glob<T>(` this repo writes (src/audio/scores/index.ts, src/levels/shippedLevels.ts)
 * was cached under its own source's hash, so a new theme option or biome stayed invisible until the
 * cache was cleared. CI starts from `npm ci`, with no cache, and never saw it.
 */
export function globCacheBailout(): Plugin {
  return {
    name: 'sc:glob-cache-bailout',
    configureVitest({ defineCacheKeyGenerator }) {
      defineCacheKeyGenerator(({ sourceCode }) => (readsGlob(sourceCode) ? false : undefined))
    },
  }
}
