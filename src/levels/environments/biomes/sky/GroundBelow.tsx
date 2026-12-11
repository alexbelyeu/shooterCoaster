import { forwardRef, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { CLOUD_Y } from './config'
import { GROUND, GROUND_SITE, paintGroundBelow } from './groundBelow'

/**
 * The scene fog reaches the ground at this share of its real depth: two kilometres down and more it would be all haze,
 * so the fields show through it, fading into the haze toward the plane's edge.
 */
const HAZE_DEPTH = 0.45
/** The ground under the moon (#1296): its colours dimmed to a blue night. */
const NIGHT_TINT = 0x39456e

/**
 * The world under the cloud sea (#1400): one unlit plane `GROUND.drop` under its top, its texture painted once
 * (`groundBelow.ts`). Hidden until the clouds part (`Features.tsx` shows it once the hole opens); warmed with the rest.
 */
const GroundBelow = forwardRef<THREE.Mesh, { night: boolean }>(function GroundBelow({ night }, ref) {
  const assets = useMemo(() => {
    const map = new THREE.DataTexture(paintGroundBelow(), GROUND.texels, GROUND.texels)
    map.colorSpace = THREE.SRGBColorSpace
    map.generateMipmaps = true
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.anisotropy = 4
    map.needsUpdate = true
    const material = new THREE.MeshBasicMaterial({ map })
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>\n#ifdef USE_FOG\n  vFogDepth *= ${HAZE_DEPTH.toFixed(2)};\n#endif`,
      )
    }
    material.customProgramCacheKey = () => 'sky-ground-below'
    const geometry = new THREE.PlaneGeometry(GROUND.size, GROUND.size)
    geometry.rotateX(-Math.PI / 2)
    return { map, material, geometry }
  }, [])
  useEffect(() => () => {
    for (const a of Object.values(assets)) a.dispose()
  }, [assets])
  // Only the tint is the night's: the texture is painted once per world mount, never again for a Night Ride.
  useEffect(() => {
    assets.material.color.set(night ? NIGHT_TINT : 0xffffff)
  }, [assets, night])

  return (
    <mesh
      ref={ref}
      geometry={assets.geometry}
      material={assets.material}
      position={[GROUND_SITE.x, CLOUD_Y - GROUND.drop, GROUND_SITE.z]}
      visible={false}
      frustumCulled={false}
    />
  )
})

export default GroundBelow
