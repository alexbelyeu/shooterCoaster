import { useEffect, useState } from 'react'
import { mirrorX } from '@/combat/mirror'
import { eventBus } from '@/core/EventBus'

/** Emitted by the Yeti with the side (+1 the view's right, −1 its left, 0 straight on) when an unshot snowball reaches the camera. */
export const SNOWBALL_SPLAT_EVENT = 'snowball:splat'
/** Emitted by the Kraken when a slam throws the sea at the camera: the side as above, 0 for both edges. */
export const SEA_SPRAY_EVENT = 'sea:spray'
/** Emitted by the Kite Fortress: 0 for the lightning of its dive's tell and its defeat (both edges), the side as above for a ball lightning going past. */
export const STORM_FLASH_EVENT = 'storm:flash'
/** Emitted by a snowman a brute threw (#1609) with the side as above as it splats past the camera unshot. */
export const FROST_SMEAR_EVENT = 'frost:smear'

type Kind = 'snow' | 'sea' | 'storm' | 'frost'
const SHOW_MS: Record<Kind, number> = { snow: 900, sea: 700, storm: 400, frost: 1000 }
const SIDE_CLASS = { [-1]: 'is-left', 0: 'is-both', 1: 'is-right' } as const

/**
 * The bosses' shared screen-edge flash (snow, sea, storm): the next boss that throws something at the camera adds its `Kind`
 * here. A short flash on the screen edge something hit: white for a snowball flying past, a sea-foam spray for a Kraken slam, cyan-white lightning for the Kite Fortress, a frost
 * smear sliding off the glass for a thrown snowman.
 */
export default function SnowSplat() {
  const [splat, setSplat] = useState<{ n: number; kind: Kind; side: -1 | 0 | 1 } | null>(null)

  useEffect(() => {
    const on = (kind: Kind) => (side: unknown) =>
      setSplat((s) => ({ n: (s?.n ?? 0) + 1, kind, side: side === 0 ? 0 : side === -mirrorX() ? -1 : 1 }))
    const onSnow = on('snow')
    const onSea = on('sea')
    const onStorm = on('storm')
    const onFrost = on('frost')
    eventBus.on(SNOWBALL_SPLAT_EVENT, onSnow)
    eventBus.on(SEA_SPRAY_EVENT, onSea)
    eventBus.on(STORM_FLASH_EVENT, onStorm)
    eventBus.on(FROST_SMEAR_EVENT, onFrost)
    return () => {
      eventBus.off(SNOWBALL_SPLAT_EVENT, onSnow)
      eventBus.off(SEA_SPRAY_EVENT, onSea)
      eventBus.off(STORM_FLASH_EVENT, onStorm)
      eventBus.off(FROST_SMEAR_EVENT, onFrost)
    }
  }, [])

  useEffect(() => {
    if (!splat) return
    const t = setTimeout(() => setSplat(null), SHOW_MS[splat.kind])
    return () => clearTimeout(t)
  }, [splat])

  if (!splat) return null
  return <div key={splat.n} className={`hud-${splat.kind}-splat ${SIDE_CLASS[splat.side]}`} aria-hidden="true" />
}
