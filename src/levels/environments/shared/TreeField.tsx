import { useMemo, useRef, useCallback, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { hslToRgb } from './scatter'
import type { BiomeTreeConfig, TreeTypeConfig } from './types'
import { CANOPY_PART, CROWN_WIDTH, type PlacedTree, TRUNK_PART } from './treePlacement'
import { bakeCrownShade, treeWindTime, withTreeWind } from './treeWind'
import { sceneSeconds } from '@/testing/e2eState'

/** A level's trees (`levelTrees`), swaying in the wind. */
export default function TreeField({ trees, config }: { trees: readonly PlacedTree[]; config: BiomeTreeConfig }) {
  const treeTypes = config.types

  const groupedTrees = useMemo(() => {
    const groups: Map<number, PlacedTree[]> = new Map()
    for (const tree of trees) {
      if (!groups.has(tree.typeIdx)) groups.set(tree.typeIdx, [])
      groups.get(tree.typeIdx)!.push(tree)
    }
    return groups
  }, [trees])

  useFrame(({ clock }) => {
    treeWindTime.value = sceneSeconds(clock.elapsedTime)
  })

  if (trees.length === 0) return null

  return (
    <>
      {Array.from(groupedTrees.entries()).map(([typeIdx, group]) => (
        <TreeTypeInstances
          key={typeIdx}
          trees={group}
          treeType={treeTypes[typeIdx]}
          fill={config.fill ?? 0}
        />
      ))}
    </>
  )
}

function TreeTypeInstances({
  trees,
  treeType,
  fill,
}: {
  trees: { x: number; y: number; z: number; height: number; color: string }[]
  treeType: TreeTypeConfig
  fill: number
}) {
  const trunkGeo = useMemo(() => new THREE.CylinderGeometry(2, 4, 1, 6), [])
  const canopyGeo = useMemo(() => {
    const geo = treeType.canopyGeoFactory()
    bakeCrownShade(geo)
    return geo
  }, [treeType])

  const trunkMat = useMemo(
    () => withTreeWind(new THREE.MeshPhongMaterial({ color: treeType.trunkColor, flatShading: true }), TRUNK_PART, fill),
    [treeType, fill],
  )
  const canopyMat = useMemo(() => {
    const material = withTreeWind(new THREE.MeshPhongMaterial({ flatShading: true, vertexColors: true }), CANOPY_PART, fill)
    treeType.canopyShading?.(material)
    return material
  }, [treeType, fill])

  const instanceColorAttr = useMemo(() => {
    const n = trees.length
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)
    for (let i = 0; i < n; i++) {
      const [r, g, b] = hslToRgb(trees[i].color)
      attr.setXYZ(i, r, g, b)
    }
    return attr
  }, [trees])

  const _mat = useRef(new THREE.Matrix4()).current
  const _scale = useRef(new THREE.Vector3()).current

  const setTrunkRef = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      if (!mesh) return
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i]
        _mat.makeTranslation(t.x, t.y + t.height * TRUNK_PART.base, t.z)
        _scale.set(1, t.height * TRUNK_PART.span, 1)
        _mat.scale(_scale)
        mesh.setMatrixAt(i, _mat)
      }
      mesh.instanceMatrix.needsUpdate = true
    },
    [trees, _mat, _scale],
  )

  const setCanopyRef = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      if (!mesh) return
      mesh.instanceColor = instanceColorAttr
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i]
        _mat.makeTranslation(t.x, t.y + t.height * CANOPY_PART.base, t.z)
        const width = t.height * CROWN_WIDTH
        _scale.set(width, t.height * CANOPY_PART.span, width)
        _mat.scale(_scale)
        mesh.setMatrixAt(i, _mat)
      }
      mesh.instanceMatrix.needsUpdate = true
    },
    [trees, instanceColorAttr, _mat, _scale],
  )

  useEffect(() => {
    return () => {
      trunkGeo.dispose()
      canopyGeo.dispose()
      trunkMat.dispose()
      canopyMat.dispose()
    }
  }, [trunkGeo, canopyGeo, trunkMat, canopyMat])

  const n = trees.length
  return (
    <>
      <instancedMesh name="trees" ref={setTrunkRef} args={[trunkGeo, trunkMat, n]} frustumCulled />
      <instancedMesh name="trees" ref={setCanopyRef} args={[canopyGeo, canopyMat, n]} frustumCulled />
    </>
  )
}
