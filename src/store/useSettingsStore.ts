import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ScreenShakeLevel } from '@/combat/screenShake.hot'
import type { AimAssistStrength } from '@/combat/aimAssist'
import type { GunFinish } from '@/combat/gunFinish'
import { qualityFromQuery, type GraphicsQuality } from '@/canvas/graphicsQuality'

interface SettingsState {
  musicVolume: number
  sfxVolume: number
  showFPS: boolean
  muted: boolean
  /** Kill camera trauma. Reduced motion (setting or OS) forces it off regardless. */
  screenShake: ScreenShakeLevel
  /** `auto` = high, lowering resolution on slow frames (`canvas/adaptiveDpr.ts`). */
  quality: GraphicsQuality
  /** Same as the OS `prefers-reduced-motion`, for players who haven't set that (`ui/reducedMotion.ts`). */
  reducedMotion: boolean
  /** The don't-shoot hint has shown once (`ui/hud/BystanderHint`, #518). */
  bystanderHintSeen: boolean
  /** A Showstopper has been fired, so its how-to line is learned (`ui/hud/showstopperHint.ts`). Older saves' `showstopperHintSeen` also meant "up for four seconds", so it isn't read (#3267). */
  showstopperFired: boolean
  /** Draw the level's best run's aim beside the player's (`ui/hud/GhostCrosshair`, #844). */
  ghost: boolean
  /** Phone haptics on kills and boss hits (`input/useHaptics`, #995); reduced motion forces it off. */
  vibration: boolean
  /** How far a shot snaps to an enemy (`combat/aimAssist.ts` `assistRadiusPx`, #1286); `normal` is the game as tuned. */
  aimAssist: AimAssistStrength
  /** Draw the reticle bigger (`combat/Crosshair.tsx`, #1286). */
  largeCrosshair: boolean
  /** A bright edge round everything a shot can hit (`canvas/post/standOutEffect.ts`, #2770). */
  standOutTargets: boolean
  /** Steady horizon (#1823): no FOV kick, roll or shake, and inversions ridden upright (`track/comfortView.hot.ts`). */
  reducedCameraMotion: boolean
  /** The gun finish picked at the prize booth (`combat/gunFinish.ts`, #2560). */
  gunFinish: GunFinish['id']
  setMusicVolume: (v: number) => void
  setSfxVolume: (v: number) => void
  setShowFPS: (v: boolean) => void
  toggleMute: () => void
  setScreenShake: (v: ScreenShakeLevel) => void
  setQuality: (v: GraphicsQuality) => void
  setReducedMotion: (v: boolean) => void
  setBystanderHintSeen: (v: boolean) => void
  setGhost: (v: boolean) => void
  setVibration: (v: boolean) => void
  setAimAssist: (v: AimAssistStrength) => void
  setLargeCrosshair: (v: boolean) => void
  setStandOutTargets: (v: boolean) => void
  setReducedCameraMotion: (v: boolean) => void
  setGunFinish: (v: GunFinish['id']) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      musicVolume: 0.7,
      sfxVolume: 0.8,
      showFPS: false,
      muted: false,
      screenShake: 'reduced',
      quality: 'auto',
      reducedMotion: false,
      bystanderHintSeen: false,
      showstopperFired: false,
      ghost: true,
      vibration: true,
      aimAssist: 'normal',
      largeCrosshair: false,
      standOutTargets: false,
      reducedCameraMotion: false,
      gunFinish: 'house',
      setMusicVolume: (v) => set({ musicVolume: v }),
      setSfxVolume: (v) => set({ sfxVolume: v }),
      setShowFPS: (v) => set({ showFPS: v }),
      toggleMute: () => set((s) => ({ muted: !s.muted })),
      setScreenShake: (v) => set({ screenShake: v }),
      setQuality: (v) => set({ quality: v }),
      setReducedMotion: (v) => set({ reducedMotion: v }),
      setBystanderHintSeen: (v) => set({ bystanderHintSeen: v }),
      setGhost: (v) => set({ ghost: v }),
      setVibration: (v) => set({ vibration: v }),
      setAimAssist: (v) => set({ aimAssist: v }),
      setLargeCrosshair: (v) => set({ largeCrosshair: v }),
      setStandOutTargets: (v) => set({ standOutTargets: v }),
      setReducedCameraMotion: (v) => set({ reducedCameraMotion: v }),
      setGunFinish: (v) => set({ gunFinish: v }),
    }),
    { name: 'shootercoaster-settings' },
  ),
)

// `?quality=low` (any preset) sets the quality like the settings screen does.
const queryQuality = typeof location !== 'undefined' ? qualityFromQuery(location.search) : null
if (queryQuality) useSettingsStore.getState().setQuality(queryQuality)
