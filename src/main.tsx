import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { track } from '@vercel/analytics'
import { Analytics } from '@vercel/analytics/react'
import App from './app/App'
import { createRideSmoothness, createRunEvents, SHARED_EVENT, shareEvent, type AnalyticsEvent, type BrokenStage } from './app/analyticsEvents'
import type { ShareMethod } from './ui/share'
import {
  analyticsEnabled,
  applyInternalParam,
  browserStorage,
  dropInternalEvents,
  searchWithoutInternalParam,
  serviceWorkerEnabled,
} from './app/analyticsGate'
import { RUN_BROKE_EVENT } from './app/giveUpRun'
import { captureInstallPrompt } from './app/installPrompt'
import { registerServiceWorker } from './app/serviceWorker'
import './app/global.css'
import { eventBus } from './core/EventBus'
import { pendingStage } from './core/loadProgress'
import { markStartup } from './core/startupMarks'
import { useGameStore } from './store/useGameStore'
import { startLeftRide } from './app/rideAgain'
import { installStaleReload } from './app/staleReload'
import { installTelemetry, rideP95Ms } from './telemetry/playerTelemetry'
import { isE2E } from './testing/e2eState'
import { perfRequested } from './perf/perfFlag'

markStartup('boot')
installStaleReload()
if (perfRequested()) void import('./perf/startPerfRecorder').then((m) => m.startPerfRecorder())

const { search, pathname, hash } = window.location
const storage = browserStorage()
const internal = applyInternalParam(search, storage)
const strippedSearch = searchWithoutInternalParam(search)
if (strippedSearch !== null) {
  window.history.replaceState(window.history.state, '', pathname + strippedSearch + hash)
}

if (serviceWorkerEnabled(__BUILT_ON_VERCEL__, __PORTAL_BUILD__, search) && 'serviceWorker' in navigator) {
  captureInstallPrompt(window)
  window.addEventListener('load', registerServiceWorker, { once: true })
}

const analyticsOn = analyticsEnabled(__BUILT_ON_VERCEL__, search, internal)
if (analyticsOn) {
  const send = (event: AnalyticsEvent | null) => {
    if (event) track(event.name, event.props)
  }
  const runEvents = createRunEvents(
    () => performance.now(),
    () => pendingStage(useGameStore.getState().sceneReady),
  )
  const rideSmoothness = createRideSmoothness()
  useGameStore.subscribe((next, prev) => {
    const event = runEvents.change(prev, next)
    send(event)
    if (event) send(rideSmoothness(event, next.runMode, rideP95Ms()))
  })
  // Only `pagehide`: a hidden tab (a phone switching apps) is a pause, not an abandon (#1208).
  window.addEventListener('pagehide', () => {
    send(runEvents.pageHide(useGameStore.getState()))
  })
  const runBroke = (stage: BrokenStage) => send(runEvents.broke(stage, useGameStore.getState()))
  eventBus.on(RUN_BROKE_EVENT, (stage) => runBroke(stage as BrokenStage))
  eventBus.on(SHARED_EVENT, (level, method, daily) => {
    send(shareEvent(level as string, method as ShareMethod, daily === true))
  })
  installTelemetry(__APP_VERSION__, storage, runBroke)
}

const mount = () => {
  startLeftRide()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
      {analyticsOn && <Analytics beforeSend={dropInternalEvents(storage)} />}
    </StrictMode>,
  )
}

// The test hook is a lazy chunk players never load (#1113); under ?e2e=1 it is installed before React mounts, as the
// smoke and `npm run clip` expect.
if (isE2E) {
  void import('./testing/e2eHook').then((m) => {
    m.installE2EApi()
    mount()
  })
} else {
  mount()
}
