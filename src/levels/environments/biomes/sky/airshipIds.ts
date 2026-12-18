/**
 * Slip the Moorings' collision target ids (`airshipRelease.ts`), apart so the test hook can name them without pulling
 * the airship's pure module and the sky's config out of the sky's world chunk into the shared JS (#1712).
 */
export const SHACKLE_ID_PREFIX = 'mooring-shackle-'
export const shackleId = (i: number) => `${SHACKLE_ID_PREFIX}${i}`
export const CRATE_ID_PREFIX = 'cargo-crate-'
export const crateId = (i: number) => `${CRATE_ID_PREFIX}${i}`
