/** The results screen's share link and score card. */
import { useGameStore } from '@/store/useGameStore'
import { type CardSize, scoreCardFileName, scoreCardRun } from '@/ui/scoreCard'
import { renderScoreCard } from '@/ui/scoreCardImage'
import { clipboardText, sharePayload } from '@/ui/share'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** What the results share menu's Copy link puts on the clipboard for the current level and score (`text url`), or null (and always null in the portal build, which has no Share). */
    /** `worldRank` (0-based): the line a run on the World top 10 shares (#445). */
    shareText: (worldRank?: number | null) => string | null
    /** The results Share image (#272) for the current level and run, drawn as the share menu draws it: its pixel size,
     *  PNG data URL and download name, or null with no level. */
    scoreCard: (size: CardSize) => Promise<{ width: number; height: number; png: string; fileName: string; photo: boolean } | null>
  }
}

export default defineHook({
  install: () => ({
    shareText: (worldRank: number | null = null) => {
      const s = useGameStore.getState()
      // The portal build has no Share (#254): its bundle must not carry the share link (scripts/portal/rules.mjs).
      if (__PORTAL_BUILD__) return null
      const card = s.currentLevel ? scoreCardRun({ ...s, levelId: s.currentLevel, mode: s.runMode, seed: s.runSeed, variant: s.runVariant, worldRank }) : null
      return card ? clipboardText(sharePayload(card, 'copy')) : null
    },
    scoreCard: async (size: CardSize) => {
      const s = useGameStore.getState()
      const card = s.currentLevel ? scoreCardRun({ ...s, levelId: s.currentLevel, mode: s.runMode, seed: s.runSeed, variant: s.runVariant }) : null
      if (!card) return null
      const photo = s.ridePhoto
      const blob = await renderScoreCard(card, size, photo?.blob ?? null)
      const bitmap = await createImageBitmap(blob)
      const png = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
      })
      const out = { width: bitmap.width, height: bitmap.height, png, fileName: scoreCardFileName(card.levelId, card.score), photo: photo !== null }
      bitmap.close()
      return out
    },
  }),
})
