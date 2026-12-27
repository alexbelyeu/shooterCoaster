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

/** Pieces painted by `WALL_PAINT` or as rope zones, never by their own colour (#2860). */
const PAINTED = [
  'w-starr', 'w-shield', 'w-lagoon-n', 'w-lagoon-s', 'w-south-ab', 'b-south', 'w-alaska-n', 'w-alaska-s', 'b-training',
  'rz-alaska', 'rz-lagoon', 'rz-south',
]

/** Every piece's keys in one order, the ones pieces share first: it gzips smaller. */
const ORDER = ['kind', 'id', 'x', 'rot', 'z', 'thick', 'w', 'color', 'winW', 'count', 'd', 'base', 'profile', 'h', 'length']

function piece(item) {
  const kept = { ...item }
  if (NAMELESS.includes(item.id)) delete kept.id
  if (PAINTED.includes(item.id)) delete kept.color
  if (item.base === 0) delete kept.base
  return Object.fromEntries([...ORDER.filter((key) => key in kept), ...Object.keys(kept)].map((key) => [key, kept[key]]))
}

/** @param {string} json @returns {string} */
export function stripBlockout(json) {
  const blockout = JSON.parse(json)
  blockout.items = blockout.items.filter((item) => !HIDDEN.includes(item.id)).map(piece)
  return JSON.stringify(blockout, (key, value) => (UNREAD.includes(key) ? undefined : value))
}
