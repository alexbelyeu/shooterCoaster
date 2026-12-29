import { savesData } from '@/core/savesData'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { nextRunLevel, useGameStore } from '@/store/useGameStore'

/**
 * Fetches the files of the ride PLAY starts into the browser's cache while the title is up (#3018). `fetch`, not `import()`
 * or a module preload: nothing runs before the press, and a failure isn't kept, so PLAY asks again.
 */
export function fetchRideAhead(files: typeof __RIDE_FILES__): void {
  if (!files || savesData()) return
  const state = useGameStore.getState()
  const biome = getLevelConfig(state.dare?.levelId ?? nextRunLevel(state))?.biome
  const chunks = [...files.ride, ...(biome ? files.worlds[biome] : [])].map((name) => `assets/${name}.js`)
  // The font is the loading screen's.
  for (const path of [...chunks, 'fonts/ultra-latin-400.woff2']) {
    fetch(import.meta.env.BASE_URL + path, { priority: 'low' }).then((res) => res.blob()).catch(() => {})
  }
}

// `LevelScene` imports this module first, so it runs once the level core, the last of the title's downloads, is in, and before
// the core's own code holds the main thread for seconds on a slow device. An idle callback or a timer would wait that out.
fetchRideAhead(__RIDE_FILES__)
