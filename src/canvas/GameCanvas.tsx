import { Component, lazy, Suspense, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Stats } from '@react-three/drei'
import * as THREE from 'three'
import SceneManager from './SceneManager'
import { useSettingsStore } from '@/store/useSettingsStore'
import { useGameStore } from '@/store/useGameStore'
import { isE2E } from '@/testing/e2eState'
import { adaptiveDprTick, createAdaptiveDpr } from './adaptiveDpr'
import { getAdaptiveSteps, setAdaptiveSteps, useCanvasDpr } from './useRenderBudget'
import TelemetryFrameProbe from '@/telemetry/TelemetryFrameProbe'
import { telemetryActive } from '@/telemetry/playerTelemetry'
import { dismissPoster, posterShown } from '@/app/poster'
import { playPressWaiting } from '@/app/rideAgain'
import { perfRequested } from '@/perf/perfFlag'
import { loadLevelScene } from './loadLevelScene'
import { installAerialFog } from '@/levels/environments/shared/aerialFog'
import { installDarkLightSkip } from './darkLightSkip'
import type { GraphicsGone } from '@/ui/screens/GraphicsGoneScreen'

// Before any program compiles: three caches a built-in material's program by its parameters, not its source
installAerialFog()
installDarkLightSkip()

const PerfProbe = lazy(() => import('@/perf/PerfProbe'))
// Already loaded under ?e2e=1: main.tsx imports the hook before React mounts (#1113).
const E2EFrameProbe = lazy(() => import('@/testing/e2eHook'))

/** Frames the canvas draws under the poster before it fades: the first can still be compiling its shaders. */
const POSTER_FRAMES = 2
/** Longest the poster waits on for the level chunk after those frames (a slow network fades it without). */
const POSTER_CHUNK_WAIT_MS = 2500

/**
 * Fades the HTML poster (index.html) out once the canvas has drawn real frames, whichever scene they are, and the
 * level chunk has arrived: evaluating it (every enemy's geometry and materials) is one long task, hidden under the
 * poster rather than freezing the live title (#597).
 */
function PosterHandoff({ onDone }: { onDone: () => void }) {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === POSTER_FRAMES) handOverPoster(onDone)
  })
  return null
}

function handOverPoster(onDone: () => void) {
  let dismissed = false
  const dismiss = () => {
    if (dismissed) return
    dismissed = true
    // The next animation frame: this one has been rendered by then. With PLAY pressed there is no scene behind it, and
    // the title takes the poster down as it leaves (`App.tsx`).
    if (!playPressWaiting()) requestAnimationFrame(dismissPoster)
    onDone()
  }
  const cap = window.setTimeout(dismiss, POSTER_CHUNK_WAIT_MS)
  loadLevelScene()
    .catch(() => {})
    .finally(() => {
      window.clearTimeout(cap)
      dismiss()
    })
}

/**
 * `auto` quality: times the frames of play and of the title (not the countdown's shader warm-up, not a pause or a menu)
 * and lowers the pixel budget when they run slow. Off under `?e2e=1`, so the smoke's dpr checks hold.
 */
function AdaptiveDpr() {
  // Mounted again after a switch away from `auto` and back: carries on from the steps taken.
  const [state] = useState(() => createAdaptiveDpr(getAdaptiveSteps()))
  useFrame((_, delta) => {
    const { phase } = useGameStore.getState()
    if (phase !== 'playing' && phase !== 'title') return
    if (adaptiveDprTick(state, delta * 1000)) setAdaptiveSteps(state.steps)
  })
  return null
}

/**
 * Three objects built on a lost context throw (the composer, as a level mounts), which would blank the whole page: the
 * scene goes instead, under the board (#2254). Any other error passes through.
 */
class LostContextBoundary extends Component<{ gl: THREE.WebGLRenderer; children: ReactNode }, { error: unknown }> {
  state = { error: null }
  /** Decided once when the error lands: a restored context must not re-throw and blank the page behind the board. */
  private lost = false
  static getDerivedStateFromError(error: unknown) {
    return { error }
  }
  render() {
    if (this.state.error === null) return this.props.children
    this.lost ||= this.props.gl.getContext().isContextLost()
    if (this.lost) return null
    throw this.state.error
  }
}

function Scene() {
  const gl = useThree((s) => s.gl)
  return (
    <LostContextBoundary gl={gl}>
      <SceneManager />
    </LostContextBoundary>
  )
}

type RendererProps = ConstructorParameters<typeof THREE.WebGLRenderer>[0]

export default function GameCanvas({ onGraphicsGone }: { onGraphicsGone: (gone: GraphicsGone) => void }) {
  const showFPS = useSettingsStore((s) => s.showFPS)
  const adaptive = useSettingsStore((s) => s.quality === 'auto') && !isE2E
  const dpr = useCanvasDpr()
  const [poster, setPoster] = useState(posterShown)

  /** The only place a browser without WebGL shows itself: R3F leaves the throw unhandled. */
  function createRenderer(props: RendererProps) {
    try {
      // The EffectComposer renders into its own multisampled target, so canvas MSAA is wasted.
      const gl = new THREE.WebGLRenderer({ ...props, antialias: false, alpha: false })
      gl.domElement.addEventListener('webglcontextlost', () => onGraphicsGone('lost'))
      return gl
    } catch (err) {
      onGraphicsGone('none')
      throw err
    }
  }

  return (
    <Canvas
      gl={createRenderer}
      flat // no tone mapping: the post chain grades
      dpr={dpr}
      style={{ position: 'fixed', inset: 0 }}
    >
      <Scene />
      {poster && <PosterHandoff onDone={() => setPoster(false)} />}
      {adaptive && <AdaptiveDpr />}
      {showFPS && <Stats />}
      {isE2E && (
        <Suspense fallback={null}>
          <E2EFrameProbe />
        </Suspense>
      )}
      {telemetryActive() && <TelemetryFrameProbe />}
      {perfRequested() && (
        <Suspense fallback={null}>
          <PerfProbe />
        </Suspense>
      )}
    </Canvas>
  )
}
