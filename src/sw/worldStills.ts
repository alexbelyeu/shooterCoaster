/**
 * The level select's pictures (#2249) offline (#2264). They have a cache of their own, filled when the level select opens:
 * precaching them would add their ~175 KB to every install. Its name lacks the `sc-` prefix, so a deploy keeps it.
 */
export const STILL_CACHE = 'world-stills'

export const isStillPath = (path: string) => /^\/worlds\/[\w-]+\.webp$/.test(path)

/**
 * Saves the pictures not yet saved, a boarded world's too: it can open while offline. The page does it, not the worker,
 * which on a first visit may take control only after the level select has loaded its pictures.
 */
export async function keepStills(urls: readonly string[]): Promise<void> {
  // Never resolves where no worker is registered (portal, dev, smoke), so nothing is saved there.
  await navigator.serviceWorker.ready
  const cache = await caches.open(STILL_CACHE)
  await Promise.all(urls.map(async (url) => (await cache.match(url, { ignoreVary: true })) ?? cache.add(url)))
}
