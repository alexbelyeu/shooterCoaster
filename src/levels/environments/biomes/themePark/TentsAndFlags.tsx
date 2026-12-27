import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { type ThemeParkLayout, paletteColors } from './parkSpec'
import { buildTent } from './tentGeometry'
import StaticInstances from '../../shared/StaticInstances'
import { setLampGlow } from '../../shared/lampGlow'
import { useDispose } from '../../shared/useDispose'

interface TentsAndFlagsProps {
  layout: Pick<ThemeParkLayout, 'tents' | 'flagPoles'>
  lampGlow?: number
  palette?: readonly string[]
}

/** The park's tents and flag poles, five draw calls; the title park shares them (#493), sized by each placement's `scale`. `lampGlow` lights the tents from inside; `palette` repaints them (#2653). */
export default function TentsAndFlags({ layout, lampGlow = 0, palette }: TentsAndFlagsProps) {
  const { tents, flagPoles } = layout
  const assets = useMemo(
    () => ({
      ...buildTent(),
      // Sunk below y = 0 so it doesn't float on slopes.
      pole: new THREE.CylinderGeometry(1, 1, 52, 4).translate(0, 24, 0),
      flag: new THREE.BoxGeometry(6, 4, 0.5).translate(3, 45, 0),
      white: new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true }),
      light: new THREE.MeshBasicMaterial({ vertexColors: true }),
      grey: new THREE.MeshPhongMaterial({ color: '#888888', flatShading: true }),
      tinted: new THREE.MeshPhongMaterial({ flatShading: true, specular: '#333333', shininess: 30 }),
    }),
    [],
  )
  useDispose(assets)
  useEffect(() => setLampGlow(assets.white, 0.35 * lampGlow), [assets, lampGlow])

  const tentColors = useMemo(() => paletteColors(tents.map((t) => t.color), palette), [tents, palette])
  const flagColors = useMemo(() => paletteColors(flagPoles.map((f) => f.color), palette), [flagPoles, palette])

  return (
    <>
      <StaticInstances placements={tents} geometry={assets.tentBase} material={assets.white} />
      <StaticInstances placements={tents} colors={tentColors} geometry={assets.tentStripes} material={assets.tinted} />
      <StaticInstances placements={tents} geometry={assets.tentLight} material={assets.light} />
      <StaticInstances placements={flagPoles} geometry={assets.pole} material={assets.grey} />
      <StaticInstances placements={flagPoles} colors={flagColors} geometry={assets.flag} material={assets.tinted} />
    </>
  )
}
