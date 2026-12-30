import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react'
import { useSettingsStore } from '@/store/useSettingsStore'
import { useGameStore } from '@/store/useGameStore'
import { SCREEN_SHAKE_LEVELS, type ScreenShakeLevel } from '@/combat/screenShake.hot'
import type { AimAssistStrength } from '@/combat/aimAssist'
import { GRAPHICS_QUALITIES, type GraphicsQuality } from '@/canvas/graphicsQuality'
import { usePrefersReducedMotion, useSystemPrefersReducedMotion } from '@/ui/reducedMotion'
import { browserStorage, isInternalBrowser, setInternalBrowser } from '@/app/analyticsGate'
import { canInstall, onInstallChange, promptInstall } from '@/app/installPrompt'
import { isInRun } from '@/store/startPhase'
import { FairBoard } from '@/ui/Fair'
import { touchFirst } from '@/ui/touchFirst'
import { canVibrate } from '@/input/useHaptics'
import { padConnected } from '@/input/gamepadInput'
import ControlsSettings from './ControlsSettings'

const SHAKE_LABELS: Record<ScreenShakeLevel, string> = { off: 'Off', reduced: 'Reduced', full: 'Full' }

// A local list, not one from `aimAssist.ts`: a value import there would pull it out of the shooting chunk.
const AIM_ASSIST_STRENGTHS: readonly AimAssistStrength[] = ['off', 'normal', 'strong']

const AIM_ASSIST_LABELS: Record<AimAssistStrength, string> = { off: 'Off', normal: 'Normal', strong: 'Strong' }

/** What each setting does for a finger and for a mouse (a pad's cursor counts as one): `assistRadiusPx`. */
const AIM_ASSIST_NOTES: Record<'touch' | 'mouse', Record<AimAssistStrength, string>> = {
  touch: {
    off: 'Every shot lands right where you aim',
    normal: 'A tap snaps to a target by your finger',
    strong: 'A tap snaps to a target further off',
  },
  mouse: {
    off: 'Every shot lands right where you aim',
    normal: 'Helps a finger, not a mouse',
    strong: 'Snaps to a target close to your aim',
  },
}

const QUALITY_LABELS: Record<GraphicsQuality, string> = { auto: 'Auto', low: 'Low', medium: 'Med', high: 'High' }

const QUALITY_NOTES: Record<GraphicsQuality, string> = {
  auto: 'High, lowering resolution if frames run slow',
  low: 'Base resolution, no bloom or AA, fewer particles',
  medium: 'Up to 1.5× resolution, lighter anti-aliasing',
  high: 'Full resolution, bloom and every particle',
}

interface SegmentedProps<T extends string> {
  labelId: string
  options: readonly T[]
  labels: Record<T, string>
  value: T
  disabled?: boolean
  onChange: (value: T) => void
}

function Segmented<T extends string>({ labelId, options, labels, value, disabled, onChange }: SegmentedProps<T>) {
  return (
    <div className="settings-segmented" role="radiogroup" aria-labelledby={labelId}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          className="fair-plate"
          role="radio"
          aria-checked={option === value}
          disabled={disabled}
          onClick={() => onChange(option)}
        >
          {labels[option]}
        </button>
      ))}
    </div>
  )
}

function VolumeRow({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="settings-row">
      <span>{label}</span>
      <span className="settings-slider">
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={value}
          aria-label={`${label} volume`}
          onChange={(e) => onChange(parseFloat(e.target.value))}
        />
        <output>{Math.round(value * 100)}%</output>
      </span>
    </label>
  )
}

function ToggleRow({ label, note, checked, disabled, onChange }: { label: string; note?: ReactNode; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="settings-row">
      <span>
        {label}
        {note && <small className="settings-note">{note}</small>}
      </span>
      <input type="checkbox" role="switch" className="settings-switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

/** Wipes scores, stars, leaderboards, the Daily Run record and stamps, the ghosts and the gun finish; a second tap confirms. */
function ClearDataRow() {
  const [step, setStep] = useState<'idle' | 'confirm' | 'cleared'>('idle')

  if (step === 'confirm') {
    return (
      <div className="settings-row settings-clear" data-step="confirm">
        <span>Erase all scores, stars, leaderboards, daily bests, stamps, ghosts and your gun finish?</span>
        <div className="settings-clear-actions">
          <button type="button" className="fair-plate" onClick={() => setStep('idle')}>
            Cancel
          </button>
          <button
            type="button"
            className="fair-plate is-danger"
            onClick={() => {
              useGameStore.getState().clearLocalData()
              setStep('cleared')
            }}
          >
            Erase
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="settings-row settings-clear" data-step={step}>
      <span>{step === 'cleared' ? 'Local data cleared' : 'Scores & leaderboards'}</span>
      <button type="button" className="fair-plate" disabled={step === 'cleared'} onClick={() => setStep('confirm')}>
        Clear local data
      </button>
    </div>
  )
}

/** Marks this browser as Alex's own (the `?internal=1` flag), so its plays stay out of analytics. */
function InternalDeviceRow() {
  const [internal, setInternal] = useState(() => isInternalBrowser(browserStorage()))
  return (
    <ToggleRow
      label="Internal device"
      note="Your plays here stop counting next load"
      checked={internal}
      onChange={(on) => {
        if (setInternalBrowser(on, browserStorage())) setInternal(on)
      }}
    />
  )
}

/** The browser's install offer (#999), while it holds one: never on iOS or once installed. */
function InstallRow() {
  const available = useSyncExternalStore(onInstallChange, canInstall)
  if (!available) return null
  return (
    <div className="settings-row settings-install">
      <span>
        Home screen
        <small className="settings-note">Plays full screen, even offline</small>
      </span>
      <button type="button" className="fair-plate" onClick={promptInstall}>
        Install
      </button>
    </div>
  )
}

interface SettingsScreenProps {
  onClose: () => void
}

/** Graphics, sound, comfort and controls settings (persisted) on a fair board, from the title and the pause board; Esc is Back. */
export default function SettingsScreen({ onClose }: SettingsScreenProps) {
  const s = useSettingsStore()
  const fromTitle = useGameStore((g) => !isInRun(g.phase))
  const reducedMotion = usePrefersReducedMotion()
  const systemReducedMotion = useSystemPrefersReducedMotion()
  const showVibration = canVibrate() && touchFirst()
  // A phone has no keys to rebind; one with a pad connected still gets the list.
  const showControls = !touchFirst() || padConnected()
  const [touch, setTouch] = useState(touchFirst)
  const followPointer = (e: PointerEvent) => setTouch(e.pointerType === 'touch')
  const screen = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  // Once on open: `onClose` is a fresh arrow on every App render, and refocusing would steal focus.
  useEffect(() => {
    screen.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.repeat) close.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div ref={screen} className="pause-screen settings-screen fair-stage" onPointerDown={followPointer} onPointerMove={followPointer}>
      <FairBoard
        className="settings-card"
        shadowClassName="settings-board-shadow"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <h2 id="settings-title" className="fair-title">
          Settings
        </h2>

        <div className="settings-groups">
          <section className="settings-group">
            <h3>Graphics</h3>
            <div className="settings-row settings-row--stacked">
              <span id="settings-quality-label">
                Quality
                <small className="settings-note">{QUALITY_NOTES[s.quality]}</small>
              </span>
              <Segmented labelId="settings-quality-label" options={GRAPHICS_QUALITIES} labels={QUALITY_LABELS} value={s.quality} onChange={s.setQuality} />
            </div>
            <div className="settings-pair">
              <ToggleRow label="Show FPS" checked={s.showFPS} onChange={s.setShowFPS} />
              <ToggleRow label="Ghost of your best run" checked={s.ghost} onChange={s.setGhost} />
            </div>
          </section>

          <section className="settings-group">
            <h3>Sound</h3>
            <VolumeRow label="Music" value={s.musicVolume} onChange={s.setMusicVolume} />
            <VolumeRow label="Effects" value={s.sfxVolume} onChange={s.setSfxVolume} />
          </section>

          <section className="settings-group">
            <h3>Comfort</h3>
            <div className="settings-row">
              <span id="settings-shake-label">
                Screen shake
                {reducedMotion && <small className="settings-note">Off (reduced motion)</small>}
              </span>
              <Segmented
                labelId="settings-shake-label"
                options={SCREEN_SHAKE_LEVELS}
                labels={SHAKE_LABELS}
                value={reducedMotion ? 'off' : s.screenShake}
                disabled={reducedMotion}
                onChange={s.setScreenShake}
              />
            </div>
            <div className="settings-row settings-row--stacked">
              <span id="settings-aim-label">
                Aim assist
                <small className="settings-note">{AIM_ASSIST_NOTES[touch ? 'touch' : 'mouse'][s.aimAssist]}</small>
              </span>
              <Segmented labelId="settings-aim-label" options={AIM_ASSIST_STRENGTHS} labels={AIM_ASSIST_LABELS} value={s.aimAssist} onChange={s.setAimAssist} />
            </div>
            <div className="settings-pair">
              <ToggleRow label="Stand-out targets" note="A bright edge on all you can shoot" checked={s.standOutTargets} onChange={s.setStandOutTargets} />
              <ToggleRow label="Large crosshair" note="Easier to spot on a busy ride" checked={s.largeCrosshair} onChange={s.setLargeCrosshair} />
            </div>
            <ToggleRow
              label="Reduced camera motion"
              note="A level horizon, even upside down"
              checked={s.reducedCameraMotion}
              onChange={s.setReducedCameraMotion}
            />
            <ToggleRow
              label="Reduced motion"
              note={systemReducedMotion ? 'On in your system settings' : 'Calmer camera and menus'}
              checked={reducedMotion}
              disabled={systemReducedMotion}
              onChange={s.setReducedMotion}
            />
            {showVibration && (
              <ToggleRow
                label="Vibration"
                note={reducedMotion ? 'Off (reduced motion)' : 'A buzz on kills and boss hits'}
                checked={s.vibration && !reducedMotion}
                disabled={reducedMotion}
                onChange={s.setVibration}
              />
            )}
          </section>

          <section className="settings-group">
            <h3>Data</h3>
            {fromTitle && <InstallRow />}
            <ClearDataRow />
            {fromTitle && <InternalDeviceRow />}
          </section>

          {showControls && <ControlsSettings />}
        </div>

        <button className="fair-plate fair-go settings-back" onClick={onClose}>
          Back
        </button>
      </FairBoard>
    </div>
  )
}
