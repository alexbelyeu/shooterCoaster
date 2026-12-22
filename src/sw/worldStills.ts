/** The level select's pictures, kept for offline play (#2264); the name lacks `sc-` so `staleCaches` leaves it through deploys. */
export const STILL_CACHE = 'world-stills'

export const isStillPath = (path: string) => /^\/worlds\/[\w-]+\.webp$/.test(path)

/** Run by the page: on a first visit the worker may take control only after the level select has loaded its pictures. */
export async function keepStills(urls: readonly string[]): Promise<void> {
  // Never resolves where no worker is registered (portal, dev, smoke), so nothing is saved there.
  await navigator.serviceWorker.ready
  const cache = await caches.open(STILL_CACHE)
  await Promise.all(urls.map(async (url) => (await cache.match(url, { ignoreVary: true })) ?? cache.add(url)))
}
