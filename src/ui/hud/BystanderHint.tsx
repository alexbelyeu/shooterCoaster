import { useEffect, useMemo, useState } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { useSettingsStore } from '@/store/useSettingsStore'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { bystanderHint, bystanderType } from '@/combat/bystanders'

const SHOW_MS = 3000

/**
 * Teaches a level's don't-shoot rule (#518): a one-line hint the first time a player starts a level with bystanders
 * (once per browser, `bystanderHintSeen`). A hit's own popup says the rule again (`bystanderWarning`).
 */
export default function BystanderHint({ levelId }: { levelId: string }) {
  const type = useMemo(() => bystanderType(getLevelConfig(levelId)?.enemies ?? []), [levelId])
  const playing = useGameStore((s) => s.phase === 'playing')
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (!type || !playing) return
    const settings = useSettingsStore.getState()
    if (settings.bystanderHintSeen) return
    settings.setBystanderHintSeen(true)
    setShown(true)
  }, [type, playing])

  useEffect(() => {
    if (!shown) return
    const t = setTimeout(() => setShown(false), SHOW_MS)
    return () => clearTimeout(t)
  }, [shown])

  if (!type || !shown) return null
  return (
    <div className="hud-bystander-hint" role="status">
      {bystanderHint(type)}
    </div>
  )
}
