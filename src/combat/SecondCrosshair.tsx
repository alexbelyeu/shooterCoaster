import { useLayoutEffect, useRef, useState } from 'react'
import { useSettingsStore } from '@/store/useSettingsStore'
import ReticleMarks from './ReticleMarks'
import { placeReticle, reticleScale } from './reticleDom'
import { secondAim } from './secondGun'

/** The second player's crosshair (#2693): the first's, in blue. */
export default function SecondCrosshair() {
  const ref = useRef<SVGSVGElement>(null)
  const [firing, setFiring] = useState(secondAim.down)
  const large = useSettingsStore((s) => s.largeCrosshair)

  useLayoutEffect(() => {
    const show = () => {
      if (ref.current) placeReticle(ref.current, secondAim.x, secondAim.y, secondAim.kind, reticleScale(secondAim.kind, large))
      setFiring(secondAim.down)
    }
    show()
    secondAim.show = show
    return () => {
      secondAim.show = null
    }
  }, [large])

  return (
    <svg ref={ref} className="crosshair-svg crosshair-second" width="48" height="48" viewBox="0 0 48 48" style={{ overflow: 'visible' }}>
      <ReticleMarks firing={firing} player={1} />
    </svg>
  )
}
