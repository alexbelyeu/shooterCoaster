import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { levelSeconds } from '@/core/gameClock'
import { SWING_RAD_S, SWING_TOP, buildSwingBase, buildSwingTop, spinningRide } from '../../SwingRide'
import { ADDITIVE, LAMP_WARM } from '../../shared/lampGlow'
import { mergePainted, painted, pose } from '../../shared/paintedParts'
import { useDispose } from '../../shared/useDispose'
import { beamsLit, swingLit } from './lampsOn.hot'

/** Dark by night until the rider is on the straight to it (#3406). */
const Swing = spinningRide(buildSwingBase, buildSwingTop, SWING_RAD_S, true, undefined, swingLit)

/** Its searchlights, in the swing's own units (the park builds it 5.3 times as big): how many, how long, how wide at the far end, how far they lean out. */
const BEAMS = { count: 6, length: 230, radius: 15, lean: 0.75 }
/** How bright they are at the lamp, and how fast they sweep round (radians a second). */
const BEAM_LIGHT = 0.16
const BEAM_SWEEP = 0.12

/** One beam up its own y, full at the lamp and gone at the far end. */
function buildBeam() {
  const beam = painted(new THREE.CylinderGeometry(BEAMS.radius, 1.5, BEAMS.length, 12, 1, true), '#ffffff', [0, BEAMS.length / 2, 0])
  const { position, color } = beam.attributes
  for (let i = 0; i < position.count; i++) {
    const light = 1 - position.getY(i) / BEAMS.length
    color.setXYZ(i, light, light, light)
  }
  return beam
}

const buildBeams = () =>
  mergePainted(
    Array.from({ length: BEAMS.count }, (_, i) =>
      buildBeam().applyMatrix4(pose([0, SWING_TOP + 6, 0], [0, (i / BEAMS.count) * Math.PI * 2, 0]).multiply(pose([0, 0, 0], [0, 0, BEAMS.lean]))),
    ),
  )

function Searchlights() {
  const assets = useMemo(
    () => ({
      beams: buildBeams(),
      light: new THREE.MeshBasicMaterial({ ...ADDITIVE, vertexColors: true, side: THREE.DoubleSide, fog: false }),
    }),
    [],
  )
  useDispose(assets)
  const ref = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const t = levelSeconds()
    const lit = beamsLit(t)
    if (!ref.current) return
    ref.current.visible = lit > 0
    ref.current.rotation.y = BEAM_SWEEP * t
    assets.light.color.copy(LAMP_WARM).multiplyScalar(BEAM_LIGHT * lit)
  })
  return <mesh ref={ref} geometry={assets.beams} material={assets.light} visible={false} />
}

/**
 * The giant chair swing over the rails (#2466). By night it lights up as the rider comes to it, its searchlights
 * sweeping the sky over the straight before the ride itself is in view, so the picture changes there (#3406).
 */
export default function GiantSwing(props: React.ComponentProps<typeof Swing>) {
  return (
    <>
      <Swing {...props} />
      {props.lampGlow ? <Searchlights /> : null}
    </>
  )
}
