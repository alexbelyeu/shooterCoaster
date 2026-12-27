import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import { useContactShadows } from '@/levels/environments/shared/ContactShadows'
import type { TrackCurve } from './curves/TrackCurve'
import type { ArcTable } from './arcLength'
import { getTunnelDims, type TunnelDims } from './setPieces'
import { useWorld } from '@/levels/environments/worlds'
import { buildTunnelGeometry, lavaTunnelColours, ribFade, tunnelColours, tunnelShadowCasters, type TunnelColours } from './tunnelGeometry'
import { patchShader } from '@/levels/environments/shared/patchShader'

/**
 * Vertex-coloured, plus the per-vertex `aEmissive` the tunnel's lights glow with; `glass`: see-through. A rib's fragments
 * and the wall's glow round them (`aNearFade`) dim into the bare wall as they near the eye (`ribFade`). Caller disposes.
 */
function createTunnelMaterial(glass: boolean, fade: ReturnType<typeof ribFade>): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial(
    glass
      ? { vertexColors: true, roughness: 0.15, metalness: 0.3, transparent: true, opacity: GLASS_OPACITY, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }
      : { vertexColors: true, roughness: 0.8, metalness: 0.1 },
  )
  const uniforms = {
    uRibFade: { value: new THREE.Vector2(fade.near, fade.far) },
    uRibWall: { value: fade.wall },
  }
  patchShader(material, glass ? 'track-tunnel-glass' : 'track-tunnel', uniforms, {
    common: /* glsl */ `attribute vec3 aEmissive; attribute float aNearFade; varying vec3 vTunnelEmissive; varying float vNearFade;`,
    begin_vertex: /* glsl */ `vTunnelEmissive = aEmissive; vNearFade = aNearFade;`,
  }, {
    common: /* glsl */ `uniform vec2 uRibFade; uniform vec3 uRibWall; varying vec3 vTunnelEmissive; varying float vNearFade;`,
    color_fragment: /* glsl */ `float ribLit = 1.0 - vNearFade * (1.0 - smoothstep(uRibFade.x, uRibFade.y, length(vViewPosition))); diffuseColor.rgb = mix(uRibWall, diffuseColor.rgb, ribLit);`,
    emissivemap_fragment: /* glsl */ `totalEmissiveRadiance += vTunnelEmissive * ribLit;`,
  })
  return material
}

/** A glass tube's walls: the sea and what swims in it show through (#865). */
const GLASS_OPACITY = 0.3

/** Every tunnel on the track table (#332): one draw call for the solid ones, one for the glass ones, and their contact shadows; a mirror tunnel's maze, its world's (#1369). */
export default function TrackTunnels({
  curve,
  table,
  trackScale,
  color1,
  color2,
  groundFn,
}: {
  curve: TrackCurve
  table: ArcTable
  trackScale: number
  color1: readonly number[]
  color2: readonly number[]
  groundFn: HeightFunction
}) {
  const dims = useMemo(() => getTunnelDims(trackScale), [trackScale])
  const spans = table.tunnels ?? []
  const lava = spans.some((s) => s.lava)
  const colours = useMemo(() => (lava ? lavaTunnelColours : tunnelColours)(color1, color2), [lava, color1, color2])
  useContactShadows(useMemo(() => tunnelShadowCasters(table, dims, groundFn), [table, dims, groundFn]))
  const { MirrorMaze } = useWorld()
  return (
    <>
      {spans.some((s) => !s.glass) && <TunnelMesh curve={curve} table={table} dims={dims} colours={colours} glass={false} />}
      {spans.some((s) => s.glass) && <TunnelMesh curve={curve} table={table} dims={dims} colours={colours} glass />}
      {MirrorMaze && spans.some((s) => s.mirror) && <MirrorMaze table={table} dims={dims} trackScale={trackScale} />}
    </>
  )
}

function TunnelMesh({ curve, table, dims, colours, glass }: {
  curve: TrackCurve
  table: ArcTable
  dims: TunnelDims
  colours: TunnelColours
  glass: boolean
}) {
  const geometry = useMemo(() => buildTunnelGeometry(curve, table, dims, colours, glass), [curve, table, dims, colours, glass])
  const material = useMemo(() => createTunnelMaterial(glass, ribFade(dims, colours)), [glass, dims, colours])
  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  return <mesh name={glass ? 'tunnel-glass' : 'tunnel'} geometry={geometry} material={material} />
}
