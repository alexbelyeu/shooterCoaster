import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { DARK_LIT } from '@/track/darkSection.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import type { DarkSectionSpec } from '@/types/level'
import { MIRROR_AIM, MIRROR_CENTRE, PASSAGE, SUN_MIRROR, pyramidToWorld, type SunBeam } from './sunMirror'
import { mirrorOpen, sunBeam } from './sunMirror.hot'
import { feedbackSeconds } from '@/testing/e2eState'

const TARGET_ID = 'sun-mirror'
/** The fair's sign when the light goes in. */
const LIT_LABEL = 'Let There Be Light!'

/** The shaft down the passage: its cross-section round the rails (the rider rides inside it) and how bright it adds. */
const SHAFT = { width: 44, bottom: PASSAGE.floor + 2, top: PASSAGE.ceiling - 12, opacity: 0.3 } as const
/** The short shaft from the mirror's face to the doorway's mouth, and the mouth's height over the floor. */
const THROW = { size: 22, mouthY: PASSAGE.floor + 40 } as const
const SUN_GOLD = new THREE.Color(1, 0.74, 0.36)

/** The gilded glyph panels on both walls: one between each pair of torches (`Pyramid.tsx` `PASSAGE_TORCH`, 110 apart). */
const GLYPHS = { spacing: 110, width: 58, height: 34, y: PASSAGE.floor + 30, dim: 0.14, lit: 1.5 } as const

/** The mirror's face: dull bronze with a glint every couple of seconds (a target worth a shot), past white once lit. */
const FACE = { dull: new THREE.Color(0.5, 0.36, 0.18), glint: 0.6, lit: new THREE.Color(3, 2.4, 1.3) } as const

/** The mast, the ring round the disc and its back, in the mirror's frame (the face toward -x, the mast's foot at 0). */
function buildMirrorFrame(): THREE.BufferGeometry {
  const { mast, radius } = SUN_MIRROR
  const parts = [
    new THREE.CylinderGeometry(2.2, 3.4, mast, 8).translate(0, mast / 2, 0),
    new THREE.BoxGeometry(12, 4, 12).translate(0, 2, 0),
    new THREE.TorusGeometry(radius, 2.4, 6, 24).rotateY(Math.PI / 2).translate(0, mast, 0),
    new THREE.CylinderGeometry(radius, radius, 2, 24).rotateZ(Math.PI / 2).translate(1.6, mast, 0),
  ]
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  if (!merged) throw new Error('sun mirror geometry merge failed')
  return merged
}

/**
 * A tube along +x from 0 to 1, its cross-section 1 × 1 round the axis, open at both ends: four faces, `u` along it and
 * `v` across each face, so the shaft's texture fades along it and to each face's edges.
 */
function buildShaftGeometry(): THREE.BufferGeometry {
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]
  const positions: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  for (let f = 0; f < 4; f++) {
    const [y0, z0] = corners[f]
    const [y1, z1] = corners[(f + 1) % 4]
    const base = f * 4
    positions.push(0, y0, z0, 1, y0, z0, 1, y1, z1, 0, y1, z1)
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1)
    index.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  return geometry
}

/** Sunlight in dust: streaks along the shaft, faded to each face's edges and down its length. */
function buildShaftTexture(): THREE.CanvasTexture {
  const w = 128
  const h = 64
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1)
    const edge = Math.sin(Math.PI * v) ** 1.5
    const streaks = 0.55 + 0.25 * Math.sin(v * 37) + 0.2 * Math.sin(v * 91 + 1.3)
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1)
      const along = Math.min(u * 12, 1) * (1 - u) ** 0.7
      const k = Math.round(255 * edge * streaks * along)
      const i = (y * w + x) * 4
      img.data[i] = img.data[i + 1] = img.data[i + 2] = k
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** Gilt glyphs on a dark ground: rows of eyes, birds, ankhs, reeds and waves, drawn at load. */
function buildGlyphTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#2a1c0c'
  ctx.fillRect(0, 0, 256, 128)
  ctx.strokeStyle = '#ffcc66'
  ctx.fillStyle = '#ffcc66'
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.strokeRect(6, 6, 244, 116)
  const cell = (k: number, cx: number, cy: number) => {
    ctx.beginPath()
    switch (k % 5) {
      case 0: // an eye
        ctx.ellipse(cx, cy, 16, 8, 0, 0, Math.PI * 2)
        ctx.moveTo(cx + 4, cy)
        ctx.arc(cx, cy, 4, 0, Math.PI * 2)
        ctx.moveTo(cx - 6, cy + 8)
        ctx.lineTo(cx - 10, cy + 18)
        break
      case 1: // a bird
        ctx.moveTo(cx - 14, cy + 14)
        ctx.lineTo(cx - 4, cy - 4)
        ctx.lineTo(cx + 4, cy - 12)
        ctx.lineTo(cx + 12, cy - 8)
        ctx.moveTo(cx - 4, cy - 4)
        ctx.lineTo(cx + 10, cy + 14)
        break
      case 2: // an ankh
        ctx.ellipse(cx, cy - 10, 6, 8, 0, 0, Math.PI * 2)
        ctx.moveTo(cx, cy - 2)
        ctx.lineTo(cx, cy + 18)
        ctx.moveTo(cx - 12, cy + 2)
        ctx.lineTo(cx + 12, cy + 2)
        break
      case 3: // reeds
        for (const dx of [-8, 0, 8]) {
          ctx.moveTo(cx + dx, cy + 18)
          ctx.lineTo(cx + dx, cy - 14)
        }
        break
      default: // water
        for (const dy of [-8, 4, 16]) {
          ctx.moveTo(cx - 16, cy + dy)
          for (let x = -16; x <= 16; x += 8) ctx.lineTo(cx + x + 4, cy + dy + (x % 16 === 0 ? -5 : 5))
        }
    }
    ctx.stroke()
  }
  for (let row = 0; row < 2; row++) for (let col = 0; col < 5; col++) cell(col * 2 + row * 3, 30 + col * 49, 38 + row * 52)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** One panel between each pair of torches along both walls, facing into the passage. */
function buildGlyphPanels(): THREE.BufferGeometry {
  const run = Math.floor((2 * PASSAGE.half - GLYPHS.spacing) / GLYPHS.spacing)
  const panels: THREE.BufferGeometry[] = []
  for (let k = 0; k < run; k++) {
    const x = (k + 0.5 - run / 2) * GLYPHS.spacing
    for (const side of [-1, 1]) {
      const panel = new THREE.PlaneGeometry(GLYPHS.width, GLYPHS.height)
      // The plane faces +z; the -z wall's panel faces +z, the +z wall's is turned round to face -z.
      if (side > 0) panel.rotateY(Math.PI)
      panels.push(panel.translate(x, GLYPHS.y, side * (PASSAGE.halfWidth - 0.6)))
    }
  }
  const merged = mergeGeometries(panels)
  for (const p of panels) p.dispose()
  if (!merged) throw new Error('glyph panel geometry merge failed')
  return merged
}

/**
 * Level 2's sun mirror (#1362; pure rules in `sunMirror.ts`), in the Pyramid's frame (`position` / `yaw` its own): a
 * bronze mirror on a mast by the west door, turned away. Shot on the drop (a `prop` collision target until the car
 * reaches the doorway's run in, the first dark section's start), it swings round and throws a shaft of sunlight down the
 * passage: two additive shafts, no light; the passage's gilt glyph panels light up and `DARK_LIT` eases the dark
 * section's dim to gold (`DarkSections`). Missed, the tomb stays dark. Reset each run (`runId`).
 */
export default function SunMirror({
  position,
  yaw,
  darkSections,
}: {
  position: [number, number, number]
  yaw: number
  darkSections: readonly DarkSectionSpec[]
}) {
  const runId = useGameStore((s) => s.runId)
  const pivot = useRef<THREE.Group>(null)
  const shaft = useRef<THREE.Mesh>(null)
  const thrown = useRef<THREE.Mesh>(null)
  const glyphs = useRef<THREE.Mesh>(null)
  const beamRef = useRef<SunBeam>({ swing: 0, reach: 0, glow: 0 })
  /** Game seconds since the hit; -1 while the mirror is turned away. */
  const age = useRef(-1)
  const armed = useRef(false)
  const doorT = darkSections[0].from

  const assets = useMemo(() => {
    const shaftTexture = buildShaftTexture()
    const glyphTexture = buildGlyphTexture()
    return {
      frame: buildMirrorFrame(),
      bronze: new THREE.MeshStandardMaterial({ color: 0x8a5a2b, metalness: 0.6, roughness: 0.45, flatShading: true }),
      face: new THREE.CircleGeometry(SUN_MIRROR.radius - 1.5, 24).rotateY(-Math.PI / 2).translate(0, SUN_MIRROR.mast, 0),
      faceMaterial: new THREE.MeshBasicMaterial({ color: FACE.dull, toneMapped: false }),
      shaft: buildShaftGeometry(),
      shaftTexture,
      shaftMaterial: new THREE.MeshBasicMaterial({
        map: shaftTexture,
        color: SUN_GOLD,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false,
      }),
      glyphs: buildGlyphPanels(),
      glyphTexture,
      glyphMaterial: new THREE.MeshBasicMaterial({ map: glyphTexture, color: new THREE.Color().setScalar(GLYPHS.dim), toneMapped: false }),
    }
  }, [])
  useEffect(
    () => () => {
      assets.frame.dispose()
      assets.bronze.dispose()
      assets.face.dispose()
      assets.faceMaterial.dispose()
      assets.shaft.dispose()
      assets.shaftTexture.dispose()
      assets.shaftMaterial.dispose()
      assets.glyphs.dispose()
      assets.glyphTexture.dispose()
      assets.glyphMaterial.dispose()
    },
    [assets],
  )

  /** The thrown shaft: from the mirror's face to the doorway's mouth, along +x of its own frame. */
  const throwShaft = useMemo(() => {
    const from = new THREE.Vector3(MIRROR_CENTRE.x, MIRROR_CENTRE.y, MIRROR_CENTRE.z)
    const to = new THREE.Vector3(-PASSAGE.half, THROW.mouthY, 0)
    const dir = to.clone().sub(from)
    const length = dir.length()
    return { from, length, quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize()) }
  }, [])
  const centre = useMemo(() => {
    const w = pyramidToWorld(MIRROR_CENTRE, position[1])
    return new THREE.Vector3(w.x, w.y, w.z)
  }, [position])

  useEffect(() => {
    age.current = -1
    armed.current = true
    DARK_LIT.value = 0
    registerCollisionTarget({
      id: TARGET_ID,
      kind: 'prop',
      getPosition: () => centre,
      radiusSq: SUN_MIRROR.hitRadius ** 2,
      onHit: () => {
        if (!armed.current || !mirrorOpen(rideProgress(), doorT)) return
        armed.current = false
        age.current = 0
        unregisterCollisionTarget(TARGET_ID)
        sfx().trackSwitch()
        sfx().starChime(1)
        eventBus.emit('wave:announce', LIT_LABEL)
      },
    })
    return () => {
      unregisterCollisionTarget(TARGET_ID)
      DARK_LIT.value = 0
    }
  }, [centre, doorT, runId])

  useFrame((_, delta) => {
    if (armed.current && !mirrorOpen(rideProgress(), doorT)) {
      armed.current = false
      unregisterCollisionTarget(TARGET_ID)
    }
    if (age.current >= 0) {
      const { phase, timeScale } = useGameStore.getState()
      if (phase === 'playing') age.current += feedbackSeconds(delta) * timeScale
    }
    const beam = sunBeam(age.current, beamRef.current)
    DARK_LIT.value = beam.glow
    if (pivot.current) pivot.current.rotation.y = MIRROR_AIM.away + (MIRROR_AIM.lit - MIRROR_AIM.away) * beam.swing
    if (beam.glow > 0) assets.faceMaterial.color.lerpColors(FACE.dull, FACE.lit, beam.glow)
    else {
      // A glint every ~2.5 s while it waits to be shot.
      const t = useGameStore.getState().timeRemaining
      assets.faceMaterial.color.copy(FACE.dull).multiplyScalar(1 + FACE.glint * Math.max(0, Math.sin(t * 2.5)) ** 12)
    }
    // The panels show only in the mirror's light: unlit, the passage is as dark as it was before them (and as the Night Ride's).
    if (glyphs.current) glyphs.current.visible = beam.glow > 0
    assets.glyphMaterial.color.setScalar(GLYPHS.dim + (GLYPHS.lit - GLYPHS.dim) * beam.glow)
    assets.shaftMaterial.opacity = SHAFT.opacity * beam.glow
    if (shaft.current) {
      shaft.current.visible = beam.reach > 0
      shaft.current.scale.x = Math.max(beam.reach, 1e-3) * 2 * PASSAGE.half
    }
    if (thrown.current) {
      thrown.current.visible = beam.glow > 0
      thrown.current.scale.x = throwShaft.length * Math.min(1, 4 * beam.reach + 0.2)
    }
  })

  return (
    <group position={position} rotation-y={yaw}>
      <group ref={pivot} position={[SUN_MIRROR.x, SUN_MIRROR.foot, SUN_MIRROR.z]}>
        <mesh name="sun-mirror" geometry={assets.frame} material={assets.bronze} />
        <mesh geometry={assets.face} material={assets.faceMaterial} />
      </group>
      <mesh ref={glyphs} visible={false} geometry={assets.glyphs} material={assets.glyphMaterial} />
      <mesh
        ref={shaft}
        visible={false}
        geometry={assets.shaft}
        material={assets.shaftMaterial}
        position={[-PASSAGE.half, (SHAFT.bottom + SHAFT.top) / 2, 0]}
        scale={[1, SHAFT.top - SHAFT.bottom, SHAFT.width]}
        userData={{ seeThrough: true }}
      />
      <mesh
        ref={thrown}
        visible={false}
        geometry={assets.shaft}
        material={assets.shaftMaterial}
        position={throwShaft.from}
        quaternion={throwShaft.quaternion}
        scale={[1, THROW.size, THROW.size]}
        userData={{ seeThrough: true }}
      />
    </group>
  )
}
