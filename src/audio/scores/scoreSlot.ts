import type { RideVariant } from '@/types/game'

const NIGHT = '.night'

/** The score slot a run plays: `level1`, or `level1.night` for a Night Ride (`night.ts`; a world with no night take plays its day score there). */
export const scoreSlot = (level: string, variant: RideVariant) => (variant === 'night' ? level + NIGHT : level)

/** `level1.night` → `level1`; any other slot as it is. */
export const daySlot = (slot: string) => (slot.endsWith(NIGHT) ? slot.slice(0, -NIGHT.length) : slot)
