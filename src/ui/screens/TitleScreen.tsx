import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { isInternalThisLoad } from '@/app/analyticsGate'
import { initAudio } from '@/audio/AudioEngine'
import { prepareSfx } from '@/audio/sfx'
import { useGameStore } from '@/store/useGameStore'
import { usePrefersReducedMotion } from '@/ui/reducedMotion'
import Animated from '@/ui/Animated'
import { markStartup } from '@/core/startupMarks'
import { titleAction, type TitleAction } from './titleKeys'
import { handPosterToUi, posterPlayPressed, posterShown } from '@/app/poster'
import { keepPlayPress, takePlayPress, type PlayPress } from '@/app/rideAgain'
import { ATTRACT_IDLE_MS, armClickSwallow, setTitleAttract } from '@/canvas/titleAttract'
import { e2eAttractIdleMs } from '@/testing/e2eState'
import { todaysDressing } from '@/canvas/fairCalendar'
import TitleLogo from './TitleLogo'
import { LOGO_TEXT } from '@/ui/logoArt'
import { touchFirst } from '@/ui/touchFirst'
import { bindings } from '@/input/bindings'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { dareNow } from '@/levels/dare'
import { fmt } from '@/ui/fmt'

const SUBTITLE_WORDS = ['Ride.', 'Aim.', 'Shoot.']
/** The title has landed by here; PLAY and the rest follow. */
const PLAY_IN_S = 1.3

let hintShownThisLoad = false

/** focusin: a gamepad's d-pad focuses the menu without a key (`gamepadMap.hot.ts` `navTarget`). */
const WAKE_EVENTS = ['pointerdown', 'pointermove', 'wheel', 'focusin'] as const


/** The dare a shared link brought (#2559), in the tagline's and the hint's places; null without one. */
function dareWords(): { line: string; hint: string } | null {
  const { dare, isLevelUnlocked } = useGameStore.getState()
  if (!dare) return null
  const { daily, beat } = dareNow(dare)
  const world = getLevelConfig(dare.levelId)?.name
  return {
    line: beat > 0 ? `Beat ${fmt(beat)} on ${world}.` : `A friend sent you to ${world}.`,
    hint: daily
      ? "It's today's Daily Run, the same for everyone."
      : isLevelUnlocked(dare.levelId)
        ? 'The very same ride your friend had.'
        : "It's boarded up, but this ride is on the house.",
  }
}

interface TitleScreenProps {
  /** PLAY (and press any key): straight into a run, the shared link's dare if `takeDare`, else the player's next level. */
  onPlay: (takeDare: boolean) => void
  /** WORLDS (W, Escape): the level select. */
  onWorlds: () => void
  onSettings: () => void
}

/** PLAY / WORLDS wait this long at most for audio (WORLDS for its sounds too); the title music starts from App's `whenAudioReady`. */
const PLAY_AUDIO_WAIT_MS = 300

/**
 * Every call resumes the context inside its gesture (`initAudio`), so a PLAY / WORLDS click retries what a touch pointerdown couldn't.
 * `riding`: the press opens a ride, whose own sounds are baked next; the menus' would only slow them (#2996).
 */
function startAudio(riding: boolean): Promise<void> {
  return initAudio().then(() => {
    if (riding) return
    // A level that mounted before audio unlocked has prepared its own sounds already.
    const { phase } = useGameStore.getState()
    if (phase === 'title' || phase === 'levelSelect') return prepareSfx(null, 'themePark')
  })
}

export default function TitleScreen({ onPlay, onWorlds, onSettings }: TitleScreenProps) {
  const [internal] = useState(isInternalThisLoad)
  const [showHint] = useState(() => !hintShownThisLoad)
  const [hint] = useState(() => (touchFirst() ? 'Tap Play to start.' : 'Press any key to start.'))
  // Read once: PLAY drops the dare while this screen still fades out.
  const [dare] = useState(dareWords)
  const [fairLine] = useState(() => todaysDressing()?.line)
  const line = dare?.line ?? fairLine
  const reduced = usePrefersReducedMotion()
  // Over index.html's poster the wordmark, tagline and plates are already on screen: the title takes them over in the
  // same frame (the poster's copy goes before paint, no crossfade) and only the logo's build-in plays, as on a return.
  const [overPoster] = useState(posterShown)
  const playIn = overPoster ? 0 : PLAY_IN_S
  const started = useRef(false)
  const [attract, setAttract] = useState(false)
  const attractRef = useRef(false)
  const lastInput = useRef(performance.now())

  // Before the first paint: one frame with both titles up stacks their shades and doubles every edge.
  useLayoutEffect(() => {
    handPosterToUi()
  }, [])

  useEffect(() => {
    hintShownThisLoad = true
    markStartup('playReady')
    // A PLAY pressed before this title was there to take it: on the poster, or on a page that reloaded under it.
    const press = takePlayPress() ?? (posterPlayPressed() ? 'play' : null)
    if (press) void leave(press)
  }, [])

  /** Any input counts as activity; out of attract mode it returns to the menu and says it did. */
  function wake(): boolean {
    lastInput.current = performance.now()
    if (!attractRef.current) return false
    attractRef.current = false
    setTitleAttract(false)
    setAttract(false)
    return true
  }

  // Attract mode (#419): after ATTRACT_IDLE_MS without input the menu steps aside and the camera cuts close on the ride.
  useEffect(() => {
    const idle = window.setInterval(() => {
      const idleMs = e2eAttractIdleMs(ATTRACT_IDLE_MS)
      if (attractRef.current || idleMs === null || performance.now() - lastInput.current < idleMs) return
      attractRef.current = true
      setTitleAttract(true)
      setAttract(true)
    }, 250)
    const onInput = (e: Event) => {
      if (wake() && e.type === 'pointerdown') armClickSwallow()
    }
    for (const e of WAKE_EVENTS) window.addEventListener(e, onInput, { capture: true, passive: true })
    return () => {
      window.clearInterval(idle)
      for (const e of WAKE_EVENTS) window.removeEventListener(e, onInput, { capture: true })
      setTitleAttract(false)
    }
  }, [])

  async function leave(action: TitleAction | PlayPress) {
    if (started.current) return
    started.current = true
    if (action !== 'worlds') keepPlayPress(action)
    // A browser that refuses audio, or a slow network, still gets to play.
    const audio = startAudio(action !== 'worlds').catch(() => {})
    await Promise.race([audio, new Promise((r) => window.setTimeout(r, PLAY_AUDIO_WAIT_MS))])
    if (action === 'worlds') onWorlds()
    else onPlay(dare !== null && action === 'play')
  }

  useEffect(() => {
    const kickstart = (riding: boolean) => void startAudio(riding).catch(() => {})
    const onRidePlate = (e: Event) => e.target instanceof Element && e.target.closest('.title-play, .title-skip-dare') !== null
    const onPointerDown = (e: PointerEvent) => kickstart(onRidePlate(e))
    const onKey = (e: KeyboardEvent) => {
      // Enter / Space on a focused button already click it.
      const onControl = e.target instanceof HTMLElement && e.target.closest('button, a, input') !== null
      const action = titleAction(e, bindings())
      kickstart(!attractRef.current && (onControl ? onRidePlate(e) : action === 'play'))
      // The key that ends attract mode only brings the menu back.
      if (wake()) {
        e.preventDefault()
        return
      }
      if (action === 'worlds' || (action === 'play' && !onControl)) {
        e.preventDefault()
        void leave(action)
      }
    }
    window.addEventListener('pointerdown', onPointerDown, { once: true })
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKey)
    }
  })

  return (
    <div className={attract ? 'title-screen is-attract' : 'title-screen'}>
      {/* Over the poster its still logo is already drawn: this one lands on it at rest, no build-in. */}
      <Animated
        as="h1"
        className="title-logo"
        aria-label={LOGO_TEXT}
        from={!overPoster && { opacity: 0 }}
        to={{ opacity: 1 }}
        enter={{ duration: 0.3, ease: 'easeOut' }}
      >
        <TitleLogo still={reduced} />
      </Animated>

      <p className="title-tagline fair-over-ride">
        {(line ? [line] : SUBTITLE_WORDS).map((word, i) => (
          <Animated
            as="span"
            key={word}
            from={!overPoster && { opacity: 0, transform: `translateY(${reduced ? 0 : 10}px)` }}
            to={{ opacity: 1, transform: 'translateY(0px)' }}
            enter={{ duration: 0.4, delay: 0.6 + i * 0.2 }}
          >
            {word}
          </Animated>
        ))}
      </p>

      {/* Over the poster the plates are simply there, on the poster's; otherwise they fade in on opacity alone. */}
      <Animated
        as="button"
        className="fair-plate fair-go title-play"
        onClick={() => void leave('play')}
        from={!overPoster && { opacity: 0 }}
        to={{ opacity: 1 }}
        enter={{ duration: 0.4, delay: playIn }}
      >
        Play
      </Animated>

      <div className="title-row">
        <Animated
          as="button"
          className="fair-plate worlds-button"
          onClick={() => void leave('worlds')}
          from={!overPoster && { opacity: 0 }}
          to={{ opacity: 1 }}
          enter={{ duration: 0.4, delay: playIn + 0.2 }}
        >
          Worlds
        </Animated>
        <Animated
          as="button"
          className="fair-plate settings-button"
          onClick={onSettings}
          from={!overPoster && { opacity: 0 }}
          to={{ opacity: 1 }}
          enter={{ duration: 0.4, delay: playIn + 0.2 }}
        >
          Settings
        </Animated>
        {dare && (
          <button className="fair-plate title-skip-dare" onClick={() => void leave('skipDare')}>
            Skip the Dare
          </button>
        )}
      </div>

      {(dare || showHint) && (
        <Animated
          as="p"
          className="title-hint fair-over-ride"
          from={{ opacity: 0 }}
          to={{ opacity: 1 }}
          enter={{ duration: 0.4, delay: playIn + 0.6 }}
        >
          {dare?.hint ?? hint}
        </Animated>
      )}

      <Animated
        as="p"
        className="credits fair-over-ride"
        from={{ opacity: 0 }}
        to={{ opacity: 1 }}
        enter={{ duration: 0.5, delay: playIn + 0.5 }}
      >
        A Three.js game by{' '}
        <a href="https://github.com/alexbelyeu/shooterCoaster" target="_blank" rel="noreferrer">
          Alex Belyeu
        </a>
      </Animated>

      {internal && <p className="internal-marker fair-over-ride">Internal device, not tracked</p>}

      {attract && (
        <div className="title-attract" aria-hidden="true">
          <p className="title-attract-prompt fair-over-ride">
            {touchFirst() ? 'Tap anywhere to step up.' : 'Press any key to step up.'}
          </p>
        </div>
      )}
    </div>
  )
}
