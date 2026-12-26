import { windNow } from '@/combat/crosswind.hot'
import type { WorldTrick } from '@/combat/trickShots'

/** Half a full gust: the kites lean on it and are carried off their swoop. */
const BLOWN = 0.5

/** A kite shot while a gust carries it. */
export const trick: WorldTrick = { call: 'Cut Adrift!', earned: (kill) => kill.type === 'kiteRaider' && Math.abs(windNow()) >= BLOWN }
