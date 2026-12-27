/**
 * Beaten, it is thrown up the valley, growing back as it goes, to land head first beside the rails and bring the slope down:
 * off the side of the car it was out of view 1 s into the 3 the run still has (#2293).
 */

/** Where it lands: this far ahead of the seat at the kill (the seat rides ~390 of it by the run's end) and `landOut` out on the rails' left. */
export const ahead = 620
export const out = 75
/** Where the seat is about as it lands: `landOut` reads the bend from there. */
export const bendAhead = 260
/** Its scale there: ~180 units tall. */
export const scale = 0.2
export const flyS = 1.4
export const hops = 2
export const hopHeight = 90
/** Backward turns in the air: a half over, so it lands upside down. */
export const turns = 1.5
/** Its middle over the snow, as a share of its half height: buried to the shoulders. */
export const stuck = 0.55
export const kick = 0.16
/** If the ride goes on, the snow closes over it before the rider is alongside. */
export const sinkAt = 3.2
export const sinkS = 0.8
/** The avalanche: lumps set off over `slideDelayS`, each sliding for `slideS` from up the slope, `slideUp` out past it, across `slideWide` either way. */
export const lumps = 110
export const slideDelayS = 0.7
export const slideS = 1
export const slideUp = 170
export const slideWide = 100
