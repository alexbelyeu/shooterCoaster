/**
 * The Mirror Ride (#2652): the world, its cameras and every NDC in it stay as on the plain ride; `PostEffects` flips the drawn
 * frame. Whatever crosses between that world and the screen (an aim going in, a popup, a pan, the gun coming out) multiplies x by this.
 */
import { houseRule, useGameStore } from '@/store/useGameStore'

/** -1 on a Mirror Ride, else 1. */
export const mirrorX = (): 1 | -1 => (houseRule(useGameStore.getState().runMode)?.mirror ? -1 : 1)
