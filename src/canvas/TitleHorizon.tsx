/** The world beyond the title park (#459): the golden-hour sky (#2363), hills, ride silhouettes, the far skyline and their lights; five draw calls. */
import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { type FlatWriter, HORIZON_FOG, SUN_DIR, buildHillGrid, buildTitleHorizon } from './titleHorizon'

const LIGHT_PX = 4

const skyVertex = /* glsl */ `
  varying vec3 vDir;

  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/** Peach at the horizon (the fog's colour), rose, then dusk blue overhead, with the sun and its glow. */
const skyFragment = /* glsl */ `
  uniform vec3 uHorizon;
  uniform vec3 uRose;
  uniform vec3 uDusk;
  uniform vec3 uSun;
  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    vec3 col = mix(uHorizon, uRose, smoothstep(0.08, 0.3, d.y));
    col = mix(col, uDusk, smoothstep(0.14, 0.5, d.y));
    float s = clamp(dot(d, uSun), 0.0, 1.0);
    col += vec3(1.0, 0.5, 0.16) * (0.5 * pow(s, 6.0) + 0.6 * pow(s, 90.0));
    col = mix(col, vec3(2.4, 1.3, 0.4), smoothstep(0.9990, 0.9993, s));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const lightVertex = /* glsl */ `
  uniform float uSize;
  attribute vec3 color;
  varying vec3 vColor;
  varying float vFade;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = uSize;
    vColor = color;
    // Lights through the haze: the farthest keep half their glow.
    vFade = 1.0 - 0.5 * smoothstep(1000.0, 3000.0, -mvPosition.z);
  }
`

// Alpha from the distance to the point's centre, no division: finite on every pixel (#344).
const lightFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vFade;

  void main() {
    float d = distance(gl_PointCoord, vec2(0.5)) * 2.0;
    float a = clamp(1.0 - d, 0.0, 1.0);
    a *= a * vFade;
    if (a <= 0.0) discard;
    gl_FragColor = vec4(vColor * 1.6, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function flatGeometry(w: FlatWriter): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(w.positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(w.colors, 3))
  g.computeBoundingSphere()
  return g
}

function lightsGeometry(writers: FlatWriter[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(writers.flatMap((w) => w.lights), 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(writers.flatMap((w) => w.lightColors), 3))
  g.computeBoundingSphere()
  return g
}

function hillGeometry(): THREE.BufferGeometry {
  const grid = buildHillGrid()
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(grid.positions, 3))
  g.setAttribute('color', new THREE.BufferAttribute(grid.colors, 3))
  g.setIndex(grid.index)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** `sky` false leaves the sky to the ending's night (`EndingNight`, #2464). */
export default function TitleHorizon({ sky }: { sky: boolean }) {
  const dpr = useThree((s) => s.viewport.dpr)
  const assets = useMemo(() => {
    const { rides, skyline } = buildTitleHorizon()
    return {
      sky: new THREE.IcosahedronGeometry(3200, 2),
      skyMat: new THREE.ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        uniforms: {
          uHorizon: { value: new THREE.Color(HORIZON_FOG.color) },
          uRose: { value: new THREE.Color('#c8607a') },
          uDusk: { value: new THREE.Color('#34509a') },
          uSun: { value: SUN_DIR },
        },
        side: THREE.BackSide,
        depthWrite: false,
      }),
      hills: hillGeometry(),
      hillMat: new THREE.MeshLambertMaterial({ vertexColors: true }),
      rides: flatGeometry(rides),
      skyline: flatGeometry(skyline),
      silhouetteMat: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      lights: lightsGeometry([rides, skyline]),
      lightMat: new THREE.ShaderMaterial({
        vertexShader: lightVertex,
        fragmentShader: lightFragment,
        uniforms: { uSize: { value: LIGHT_PX } },
        transparent: true,
        depthWrite: false,
      }),
    }
  }, [])
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets])
  useEffect(() => {
    assets.lightMat.uniforms.uSize.value = LIGHT_PX * dpr
  }, [assets, dpr])

  return (
    <>
      {sky && <mesh name="title-sky" geometry={assets.sky} material={assets.skyMat} />}
      <mesh name="title-hills" geometry={assets.hills} material={assets.hillMat} />
      <mesh name="title-rides-far" geometry={assets.rides} material={assets.silhouetteMat} />
      <mesh name="title-skyline" geometry={assets.skyline} material={assets.silhouetteMat} />
      <points name="title-horizon-lights" geometry={assets.lights} material={assets.lightMat} />
    </>
  )
}
