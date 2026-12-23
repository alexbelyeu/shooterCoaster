import { houseRule, useGameStore } from '@/store/useGameStore'

/** The Daily Run's house rule (#2417), over the intro tour and Ready / Set; nothing on any other run. Both draw it, so it has no entrance to play twice. */
export default function HouseRule() {
  const rule = useGameStore((s) => houseRule(s.runMode))
  if (!rule) return null
  return (
    <p className="house-rule fair-showcard">House rule: {rule.line}</p>
  )
}
