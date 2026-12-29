import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import SmokeColumn from './SmokeColumn'
import { patchShader } from './shared/patchShader'
import { createTerrainMaterial } from './shared/terrainMesh'
import { CONE_HOLE, VOLCANO, buildLavaStreaks, buildVolcanoRock } from './volcanoGeometry'
import { chainLight, magmaGlsl } from './biomes/volcanic/magmaGlsl'
import { WAKE } from './biomes/volcanic/wake'
import { sceneSeconds } from '@/testing/e2eState'

interface VolcanoProps {
  position: [number, number, number]
  lavaMaterial: THREE.Material
  /** World points the track rides through the flank (#867), for `cutHoles`. */
  holes?: readonly { x: number; y: number; z: number }[]
  /** The eruption's light on the cone's inside (level 5's plug, #1379): `uFlood` 0..1, out from `uFloodAt` (world). */
  flood: VolcanoFlood
}

export interface VolcanoFlood {
  uFlood: { value: number }
  uFloodAt: { value: THREE.Vector3 }
}

/**
 * The flood's colour (HDR, so Bloom takes the brightest of it) and how far from the hole it falls to a third, world units. It lights the wall as
 * ledged rock (#2098), not one flat orange sheet: a face turned from the hole keeps 0.2 of it, the wall
 * is brightest 500 up, about the hole's height, and dark at its foot and far above (#2949), and strata 130 tall (wavering round the cone) keep 0.3 in their shadowed part.
 */
const FLOOD = { color: new THREE.Color(0xff5a18).multiplyScalar(1.6), reach: 2400 } as const

/** Holes the rock's shader cuts; unused slots sit far away. */
const MAX_HOLES = 4

/** The rock cut round `holes` (`CONE_HOLE.radius`), two-sided for the hollow cone, its seams, wall foot and hole lips lit by lava (#2325), the flank by the crack up the climb (#2420). */
function cutHoles(material: THREE.MeshPhongMaterial, holes: readonly { x: number; y: number; z: number }[], flood: VolcanoFlood): void {
  if (holes.length > MAX_HOLES) throw new Error(`volcano: at most ${MAX_HOLES} holes`)
  const centres = Array.from({ length: MAX_HOLES }, (_, i) => (holes[i] ? new THREE.Vector3(holes[i].x, holes[i].y, holes[i].z) : new THREE.Vector3(0, -1e9, 0)))
  material.side = THREE.DoubleSide
  patchShader(material, 'terrain-glow-holes', { ...flood, uWake: WAKE, uFire: chainLight.lit, uHoles: { value: centres }, uFloodColor: { value: FLOOD.color } }, {
    common: 'varying vec3 vHoleWorld;',
    worldpos_vertex: 'vHoleWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
  }, {
    common: `uniform vec3 uHoles[${MAX_HOLES}];\nuniform float uFlood;\nuniform vec3 uFloodAt;\nuniform vec3 uFloodColor;\nvarying vec3 vHoleWorld;\n${magmaGlsl}`,
    clipping_planes_fragment: `float lip=1e9;for(int i=0;i<${MAX_HOLES};i++)lip=min(lip,distance(vHoleWorld,uHoles[i])-${CONE_HOLE.radius}.);if(lip<0.)discard;`,
    // The flood lights the inside only (its back faces), brightest round the hole and over the whole cone further off, on the
    // faces turned to the hole (the flat-shaded `normal`, view space), about its height on the wall and on each stratum's lit part.
    emissivemap_fragment: `vec3 c=fromSite(vHoleWorld);vec2 m=wake(c),p=vec2(atan(c.x,c.z)*8.,c.y/110.);p=plates(p,length(fwidth(p)));
totalEmissiveRadiance+=MAGMA*((gl_FrontFacing?.4*p.x+3.*m.x+m.y*dot(p,vec2(1.,.18))+.8*exp(-lip/50.):.5*p.x+.65*p.y*exp(-c.y/200.))+2.*(1.-smoothstep(0.,9.,lip)));
if(!gl_FrontFacing){vec3 r=vHoleWorld-uFloodAt;float b=fract(r.y/130.+.12*(sin(r.x*.013+r.z*.004)+.7*sin(r.z*.031-r.x*.017)));totalEmissiveRadiance+=uFloodColor*uFlood*(.2+.8*max(dot(normal,normalize((viewMatrix*vec4(uFloodAt,1.)).xyz+vViewPosition)),0.))*exp(.4-abs(c.y/200.-2.5))*exp(-length(r)/${FLOOD.reach}.)*mix(.3,.75+.25*b,smoothstep(.35,.5,b));}
totalEmissiveRadiance=sulphur(totalEmissiveRadiance,p.x,vHoleWorld);`,
  })
}

/** The rock's raycast, minus the hits its shader cuts away: a ray through a hole meets nothing there, as the eye sees (#937). */
function raycastPastHoles(holes: readonly { x: number; y: number; z: number }[]): THREE.Mesh['raycast'] {
  const radiusSq = CONE_HOLE.radius * CONE_HOLE.radius
  return function (this: THREE.Mesh, raycaster, intersects) {
    const from = intersects.length
    THREE.Mesh.prototype.raycast.call(this, raycaster, intersects)
    let kept = from
    for (let i = from; i < intersects.length; i++) {
      const p = intersects[i].point
      if (!holes.some((h) => (p.x - h.x) ** 2 + (p.y - h.y) ** 2 + (p.z - h.z) ** 2 < radiusSq)) intersects[kept++] = intersects[i]
    }
    intersects.length = kept
  }
}

/** Emissive colour of the rock's `glow` attribute. */
const ROCK_GLOW = { color: 0xff7a2a, intensity: 1 }

/** Smoke puffs rising from the crater (y = 1600), widening as they climb. */
const SMOKE_PUFFS = [
  { y: 2050, halfWidth: 380, halfHeight: 520 },
  { y: 2650, halfWidth: 560, halfHeight: 640 },
  { y: 3400, halfWidth: 800, halfHeight: 780 },
]

/** Erupting volcano: glowing rock + rim (one draw), pulsing crater core, lava streaks (one draw), smoke column. */
export default function Volcano({ position, lavaMaterial, holes, flood }: VolcanoProps) {
  const coreRef = useRef<THREE.MeshStandardMaterial>(null)
  const rockGeo = useMemo(buildVolcanoRock, [])
  const rockMat = useMemo(() => {
    const material = createTerrainMaterial(ROCK_GLOW)
    if (holes?.length) cutHoles(material, holes, flood)
    return material
  }, [holes, flood])
  const rockRaycast = useMemo(() => (holes?.length ? raycastPastHoles(holes) : undefined), [holes])
  const streakGeo = useMemo(buildLavaStreaks, [])

  useEffect(() => () => {
    rockGeo.dispose()
    rockMat.dispose()
    streakGeo.dispose()
  }, [rockGeo, rockMat, streakGeo])

  useFrame(({ clock }) => {
    if (coreRef.current) coreRef.current.emissiveIntensity = 2.5 + Math.sin(sceneSeconds(clock.elapsedTime) * 2) * 0.8
  })

  return (
    <group position={position}>
      <mesh geometry={rockGeo} material={rockMat} {...(rockRaycast && { raycast: rockRaycast })} />
      <mesh position={[0, VOLCANO.height - 30, 0]}>
        <sphereGeometry args={[VOLCANO.rimRadius - 40, 12, 8]} />
        <meshStandardMaterial ref={coreRef} color="#ff5a10" emissive="#ff4a10" emissiveIntensity={2.5} />
      </mesh>
      <mesh geometry={streakGeo} material={lavaMaterial} />
      <SmokeColumn puffs={SMOKE_PUFFS} />
    </group>
  )
}
