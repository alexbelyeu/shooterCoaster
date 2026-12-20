import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { useGameStore } from '@/store/useGameStore'
import { getCollisionTargets, isEnemyTarget, registerCollisionTarget, unregisterCollisionTarget, type CollisionTarget } from '@/combat/CollisionManager'
import { ENEMY_RADII } from '@/entities/spawning/enemyRadii'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { MIRROR_SHATTER_DEATH_STYLE } from '@/effects/deathStyles'
import { placeSound, sfx } from '@/audio/sfx'
import { BALLOON_GEO } from '@/entities/enemies/SharedEnemyAssets'
import { balloonColour } from '@/levels/barkerCall'
import { BALLOON_COLORS } from '@/entities/enemies/enemyPalette'
import { e2eMirrors, isE2E } from '@/testing/e2eState'
import type { ArcTable } from './arcLength'
import type { TunnelDims } from './setPieces'
import { MIRROR, TUBE_BALLOON_SCALE, mirrorPanels, panelWarp, reflectionInPanel, spawnNumber, type MirrorPanel } from './mirrorMaze'
import { MIRROR_PANEL_ATTRIBUTE, createMirrorGlassMaterial } from './mirrorGlass'

/** Reflections drawn at once: each tube balloon shows in a panel or two either side. */
const MAX_REFLECTIONS = 24
/** A balloon further than this (× `trackScale`) from a panel's centre shows in none of it: skips the far panels. */
const PANEL_REACH = 90
const FRAME_PAINT = ['#c8202a', '#e8b020', '#1a8a8a', '#7a2a9a'].map((c) => new THREE.Color(c))
const GLASS = new THREE.Color(1, 1, 1)
/** A reflection wears its balloon's colour, a touch silvered. */
const REFLECTION_TINTS = BALLOON_COLORS.map((c) => new THREE.Color(c).lerp(GLASS, 0.2))
const SHATTERED = new THREE.Color(0.09, 0.1, 0.12)
/** Bulbs round each frame: along its top and bottom edges, and up each side. */
const BULBS_ACROSS = 7
const BULBS_UP = 3
const BULB_COLOUR = new THREE.Color(2.4, 1.9, 1.1)
/** Where an idle reflection's hit target waits: below the world, as a dead enemy's does. */
const PARKED = new THREE.Vector3(0, -9999, 0)
/** The striped canopy over the tube between its light rings (#2102): its stripes, lit warm by the bulbs below. */
const CANOPY_STRIPES: [THREE.Color, THREE.Color] = [new THREE.Color('#a8202c').multiplyScalar(0.42), new THREE.Color('#f0dcb0').multiplyScalar(0.26)]
const CANOPY_STRIPE_COUNT = 12
/** Half the canopy's arch, from straight up: its edges hang just over the panels' frames. */
const CANOPY_HALF_ARC = Math.PI / 3
/** The canopy stands this far (× `trackScale`) inside the light rings. */
const CANOPY_CLEAR = 0.3
const RING_LIGHT = new THREE.Color(0.55, 0.48, 0.36)

/** The panel's own axes as a rotation: x along the glass (mirrored on the left wall), y up it, z out of it into the tube. */
function panelBasis(p: MirrorPanel, out: THREE.Matrix4): THREE.Matrix4 {
  return out.makeBasis(
    new THREE.Vector3(p.along.x * p.side, p.along.y * p.side, p.along.z * p.side),
    new THREE.Vector3(p.up.x, p.up.y, p.up.z),
    new THREE.Vector3(p.normal.x, p.normal.y, p.normal.z),
  )
}

/**
 * The canopy: a unit arch over the tube (x across, y up, z along it, -0.5 to 0.5), red and cream tent stripes from its crown
 * down, brightest at its edges where the bulbs light it. Vertex-coloured, unlit.
 */
function canopyGeometry(): THREE.BufferGeometry {
  const steps = 3
  const positions: number[] = []
  const colours: number[] = []
  const index: number[] = []
  for (let j = 0; j < CANOPY_STRIPE_COUNT; j++) {
    const stripe = CANOPY_STRIPES[j % 2]
    const base = positions.length / 3
    for (let k = 0; k <= steps; k++) {
      const a = -CANOPY_HALF_ARC + ((j + k / steps) / CANOPY_STRIPE_COUNT) * 2 * CANOPY_HALF_ARC
      const lit = 0.55 + 0.45 * (Math.abs(a) / CANOPY_HALF_ARC)
      for (const z of [-0.5, 0.5]) {
        positions.push(Math.sin(a), Math.cos(a), z)
        colours.push(stripe.r * lit, stripe.g * lit, stripe.b * lit)
      }
    }
    for (let k = 0; k < steps; k++) {
      const v = base + 2 * k
      index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  g.setIndex(index)
  return g
}

/**
 * The Hall of Mirrors (#1369): a mirror tunnel's panels and the reflections of whatever enemy is in the tube, each a decoy
 * hit target (no score, no aim assist; a hit shatters its panel), and the striped canopy over it. Five instanced draws.
 */
export default function MirrorMaze({ table, dims, trackScale }: { table: ArcTable; dims: TunnelDims; trackScale: number }) {
  const panels = useMemo(
    () => (table.tunnels ?? []).flatMap((span) => (span.mirror ? mirrorPanels(table, span, dims, trackScale) : [])),
    [table, dims, trackScale],
  )
  /** Each panel's warp, by its pair (`mirrorPanels` lists them a pair at a time). */
  const warps = useMemo(() => panels.map((_, i) => panelWarp(Math.floor(i / 2))), [panels])
  const bounds = useMemo(() => {
    const box = new THREE.Box3()
    for (const p of panels) box.expandByPoint(new THREE.Vector3(p.centre.x, p.centre.y, p.centre.z))
    return box.expandByScalar(PANEL_REACH * trackScale)
  }, [panels, trackScale])

  const frames = useMemo(() => new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.2 }), panels.length), [panels])
  const glass = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(1, 1)
    const perPanel = new Float32Array(panels.length * 4)
    panels.forEach((p, i) => perPanel.set([Math.floor(i / 2) % FRAME_PAINT.length, p.side, warps[i].stretch, warps[i].wobble], i * 4))
    geometry.setAttribute(MIRROR_PANEL_ATTRIBUTE, new THREE.InstancedBufferAttribute(perPanel, 4))
    // Between neighbouring panels' centres (a pair apart in the list); the rings' spacing in a tube of one pair.
    const pitch = panels.length > 2 ? Math.abs(panels[2].s - panels[0].s) : dims.ribSpacing
    const material = createMirrorGlassMaterial({
      pitch,
      gap: 2 * (dims.radius - MIRROR.inset * trackScale),
      frame: MIRROR.frame * trackScale,
      ring: dims.ribLength / 2,
      paints: FRAME_PAINT,
      stripes: CANOPY_STRIPES,
      ringLight: RING_LIGHT,
    })
    return new THREE.InstancedMesh(geometry, material, panels.length)
  }, [panels, warps, dims, trackScale])
  const canopy = useMemo(() => new THREE.InstancedMesh(canopyGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), Math.floor(panels.length / 2)), [panels])
  const bulbs = useMemo(() => {
    const perPanel = 2 * BULBS_ACROSS + 2 * BULBS_UP
    const material = new THREE.MeshBasicMaterial({ color: BULB_COLOUR, toneMapped: false })
    return new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.22 * trackScale), material, panels.length * perPanel)
  }, [panels, trackScale])
  const reflections = useMemo(() => {
    const mesh = new THREE.InstancedMesh(BALLOON_GEO, new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.15 }), MAX_REFLECTIONS)
    mesh.frustumCulled = false
    // Its colour buffer from the start, so the warmed-up program is the one it draws with.
    mesh.setColorAt(0, GLASS)
    mesh.count = 0
    return mesh
  }, [])

  useEffect(() => {
    const m = new THREE.Matrix4()
    const basis = new THREE.Matrix4()
    const at = new THREE.Vector3()
    const size = new THREE.Vector3()
    const q = new THREE.Quaternion()
    const corner = new THREE.Vector3()
    let b = 0
    const centre = new THREE.Vector3()
    const canopyRadius = dims.radius - dims.ribDepth - CANOPY_CLEAR * trackScale
    panels.forEach((p, i) => {
      q.setFromRotationMatrix(panelBasis(p, basis))
      const w = p.halfWidth + MIRROR.frame * trackScale
      const h = p.halfHeight + MIRROR.frame * trackScale
      const depth = 0.4 * trackScale
      // The frame's board stands behind the glass, its face a hair behind it.
      const back = depth / 2 + 0.05 * trackScale
      at.set(p.centre.x - p.normal.x * back, p.centre.y - p.normal.y * back, p.centre.z - p.normal.z * back)
      frames.setMatrixAt(i, m.compose(at, q, size.set(2 * w, 2 * h, depth)))
      frames.setColorAt(i, FRAME_PAINT[Math.floor(i / 2) % FRAME_PAINT.length])
      at.set(p.centre.x, p.centre.y, p.centre.z)
      glass.setMatrixAt(i, m.compose(at, q, size.set(2 * p.halfWidth, 2 * p.halfHeight, 1)))
      glass.setColorAt(i, GLASS)
      const bulb = (u: number, v: number) => {
        corner.set(u * (p.halfWidth + MIRROR.frame * trackScale * 0.5), v * (p.halfHeight + MIRROR.frame * trackScale * 0.5), 0.1 * trackScale).applyMatrix4(basis)
        corner.x += p.centre.x
        corner.y += p.centre.y
        corner.z += p.centre.z
        bulbs.setMatrixAt(b++, m.makeTranslation(corner))
      }
      for (let k = 0; k < BULBS_ACROSS; k++) {
        const u = -1 + (2 * k) / (BULBS_ACROSS - 1)
        bulb(u, 1)
        bulb(u, -1)
      }
      for (let k = 1; k <= BULBS_UP; k++) {
        const v = -1 + (2 * k) / (BULBS_UP + 1)
        bulb(1, v)
        bulb(-1, v)
      }
      // The pair's canopy, round the tube's centre between them, spanning the open wall to the light rings either side.
      if (i % 2 === 1) {
        const left = panels[i - 1]
        const drop = MIRROR.up * trackScale - dims.centreUp
        centre.set((p.centre.x + left.centre.x) / 2 - p.up.x * drop, (p.centre.y + left.centre.y) / 2 - p.up.y * drop, (p.centre.z + left.centre.z) / 2 - p.up.z * drop)
        basis.makeBasis(
          new THREE.Vector3(-p.normal.x, -p.normal.y, -p.normal.z),
          new THREE.Vector3(p.up.x, p.up.y, p.up.z),
          new THREE.Vector3(p.along.x, p.along.y, p.along.z),
        )
        q.setFromRotationMatrix(basis)
        canopy.setMatrixAt((i - 1) / 2, m.compose(centre, q, size.set(canopyRadius, canopyRadius, 2 * (p.halfWidth + 0.8 * MIRROR.ringClear * trackScale))))
      }
    })
    for (const mesh of [frames, glass, bulbs, canopy]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    if (isE2E) e2eMirrors.panels = panels.length
  }, [panels, frames, glass, bulbs, canopy, dims, trackScale])

  useEffect(
    () => () => {
      for (const mesh of [frames, glass, bulbs, canopy, reflections]) {
        if (mesh !== reflections) mesh.geometry.dispose()
        ;(mesh.material as THREE.Material).dispose()
        mesh.dispose()
      }
    },
    [frames, glass, bulbs, canopy, reflections],
  )

  // Per-frame scratch and each reflection's state: where it is drawn and the panel it shows in (-1: none).
  const state = useMemo(
    () => ({
      shattered: panels.map(() => false),
      slotAt: Array.from({ length: MAX_REFLECTIONS }, () => new THREE.Vector3()),
      slotPanel: new Int16Array(MAX_REFLECTIONS).fill(-1),
      decoys: new Array<CollisionTarget | null>(MAX_REFLECTIONS).fill(null),
      colourOf: new Map<string, number>(),
      eye: new THREE.Vector3(),
      drawn: new THREE.Vector3(),
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      s: new THREE.Vector3(),
    }),
    [panels],
  )

  const runId = useGameStore((s) => s.runId)
  // A new run hangs every mirror back whole.
  useEffect(() => {
    state.shattered.fill(false)
    for (let i = 0; i < panels.length; i++) glass.setColorAt(i, GLASS)
    if (glass.instanceColor) glass.instanceColor.needsUpdate = true
    if (isE2E) e2eMirrors.shattered = 0
  }, [runId, state, panels, glass])

  // A hit target on each reflection slot, waiting below the world while it shows nothing.
  useEffect(() => {
    const shatter = (slot: number) => {
      const j = state.slotPanel[slot]
      if (j < 0 || state.shattered[j]) return
      state.shattered[j] = true
      glass.setColorAt(j, SHATTERED)
      if (glass.instanceColor) glass.instanceColor.needsUpdate = true
      const at = state.slotAt[slot]
      getExplosionPool()?.explode(at, MIRROR_SHATTER_DEATH_STYLE)
      sfx().kill(0, 'shatter', placeSound(at))
      state.slotPanel[slot] = -1
      if (isE2E) e2eMirrors.shattered++
    }
    for (let i = 0; i < MAX_REFLECTIONS; i++) {
      // Hit-tested at the size it is drawn: the frame loop below sets its radius with the reflection's scale.
      state.decoys[i] = registerCollisionTarget({
        id: `mirror:${i}`,
        kind: 'decoy',
        getPosition: () => (state.slotPanel[i] >= 0 ? state.slotAt[i] : PARKED),
        radiusSq: 0,
        onHit: () => shatter(i),
      })
    }
    return () => {
      for (let i = 0; i < MAX_REFLECTIONS; i++) {
        unregisterCollisionTarget(`mirror:${i}`)
        state.decoys[i] = null
      }
    }
  }, [state, glass, trackScale])

  useFrame(({ camera }) => {
    const { eye, drawn, m, q, s, slotAt, slotPanel, shattered, colourOf, decoys } = state
    camera.getWorldPosition(eye)
    let n = 0
    if (bounds.containsPoint(eye)) {
      const targets = getCollisionTargets()
      const reach2 = (PANEL_REACH * trackScale) ** 2
      for (let t = 0; t < targets.length && n < MAX_REFLECTIONS; t++) {
        const target = targets[t]
        if (!isEnemyTarget(target)) continue
        const p = target.getPosition()
        if (!bounds.containsPoint(p)) continue
        let colour = colourOf.get(target.id)
        if (colour === undefined) {
          colour = balloonColour(spawnNumber(target.id))
          colourOf.set(target.id, colour)
        }
        for (let j = 0; j < panels.length && n < MAX_REFLECTIONS; j++) {
          const panel = panels[j]
          if (shattered[j]) continue
          const dx = p.x - panel.centre.x
          const dy = p.y - panel.centre.y
          const dz = p.z - panel.centre.z
          if (dx * dx + dy * dy + dz * dz > reach2) continue
          const k = reflectionInPanel(panel, eye, p, MIRROR.lift * trackScale, drawn)
          if (k <= 0) continue
          slotAt[n].copy(drawn)
          slotPanel[n] = j
          const scale = k * TUBE_BALLOON_SCALE * trackScale
          // Stretched with its glass's funhouse warp.
          reflections.setMatrixAt(n, m.compose(drawn, q, s.set(scale, scale * warps[j].stretch, scale)))
          const decoy = decoys[n]
          if (decoy) decoy.radiusSq = (ENEMY_RADII.balloon * scale) ** 2
          reflections.setColorAt(n, REFLECTION_TINTS[colour])
          n++
        }
      }
    }
    for (let i = n; i < MAX_REFLECTIONS; i++) slotPanel[i] = -1
    if (n > 0 || reflections.count > 0) {
      reflections.count = n
      reflections.instanceMatrix.needsUpdate = true
      if (reflections.instanceColor) reflections.instanceColor.needsUpdate = true
    }
    if (isE2E) e2eMirrors.reflections = n
  })

  return (
    <>
      <primitive object={frames} name="mirror-frames" />
      <primitive object={glass} name="mirror-glass" />
      <primitive object={bulbs} name="mirror-bulbs" />
      <primitive object={canopy} name="mirror-canopy" />
      <primitive object={reflections} name="mirror-reflections" />
    </>
  )
}
