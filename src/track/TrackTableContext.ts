import { createContext } from 'react'
import type { ArcTable } from './arcLength'

/**
 * The ride's arc table (`LevelScene`'s, what `rideProgress` is a share of), for an enemy that moves along the ride: the
 * skeleton miners' carts on level 10's side rail (#1339). Null outside a level (the turntable).
 */
export const TrackTableContext = createContext<ArcTable | null>(null)
