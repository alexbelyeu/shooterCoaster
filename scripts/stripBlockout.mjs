/**
 * What a build takes out of level 6's `blockout.json` (Alex's file, verbatim in the repo), for the gym chunk's budget
 * (`vite.config.ts`). `stripBlockout.test.ts` holds the hall the same without it.
 */

/** Alex's notes, his pieces' names and what else the game never reads (#544, #2077, #2326). */
const UNREAD = ['note', 'notes', 'name', 'ropes', 'attached']
/** Pieces outside the hall that nothing in it looks into (his note: "none of that is visible from inside", #2655). */
const HIDDEN = ['stairs-up-1', 'landing-up', 'stairs-up-2', 'p-bathrooms']
/** Pieces whose id nothing looks up and no random draw is seeded by (#2860). */
const NAMELESS = [
  'pit-starr', 'u2g52up', 'tree-left', 'ab-autobelayshield', 'ab-autobelay8', 'ab-autobelay9', 'p-hangboard-wall', 'p-hangboards',
  'p-bench', 'door-upstairs', 'entrance', 'win-south', 'blk-wave',
]

/** One piece, its common keys first and in one order, which gzips smaller. */
function piece({ kind, id, x, rot, z, base, ...rest }) {
  return { kind, id: NAMELESS.includes(id) ? undefined : id, x, rot, z, base: base || undefined, ...rest }
}

/** @param {string} json @returns {string} */
export function stripBlockout(json) {
  const blockout = JSON.parse(json)
  blockout.items = blockout.items.filter((item) => !HIDDEN.includes(item.id)).map(piece)
  return JSON.stringify(blockout, (key, value) => (UNREAD.includes(key) ? undefined : value))
}
