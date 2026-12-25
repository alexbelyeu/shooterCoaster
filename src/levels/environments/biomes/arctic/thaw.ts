/** The Thaw's figures (#1382, `iceCaveThaw.ts`), one const each for the minifier, like `shelf.ts`. */

/** Frozen snowmen, one per member of the cave's wave, alternating walls. */
export const count = 9
/** The first and last slot, arc units into the cave: far enough in that the first breaks out once the rider is inside
 *  (its `lead` past the mouth), near enough the end that the last one's landing still lies on the cave floor ahead. */
export const firstU = 320
export const lastU = 550
/** Arch columns from the foot (`ICE_CAVE.facets` across), cycled: low in the wall to up toward the vault. */
export const columns = [2, 4, 3]
/** Arc units ahead of the rider each breaks out, easing from the first slot's to the last's: far enough to be in view
 *  in the wall (~40 degrees off the heading, 340 out), the later ones nearer so they still land in the cave. */
export const leadFirst = 290
export const leadLast = 250
/** Its landing: this far on along the track from its slot (no nearer the cave's end than `endClear`), and out from the
 *  rails toward its own wall, cycled. */
export const landAhead = 260
export const endClear = 40
export const landOut = [100, 150, 125]
/** The snowman's model (`Snowman.tsx`, x1.3): its centre over the ground pose, half its height and its half width. */
export const centre = 21
export const halfHeight = 47
export const halfWidth = 26
/** The frozen shape is flattened to this share of its depth, so it lies inside the ice. */
export const flatten = 0.3
/** A ground snowman's centre over the floor (`Snowman.tsx`). */
export const stand = 26
