/** The model player's chain keeping in a boss fight (#2182); pure, so keep React / three / store imports out. */
import { COMBO_TIERS, comboWindowS } from '@/combat/comboTiers'

/**
 * Whether the model player's next hits are its last chances to keep a 2×+ chain: its window closes before two more hits land
 * at `hitsPerSecond`. Then it shoots an open boss weak point first (a hit on one keeps the chain, #2170), as a player saving
 * the chain would, instead of pouring every hit into the nearest tough enemy (#2182: level 9's pacing step lost a 40-link
 * chain putting four hits into a 4-hp enemy while the Storm Roc's gems stood open further off).
 */
export function chainAtRisk(count: number, sinceKill: number, hitsPerSecond: number): boolean {
  return count >= COMBO_TIERS[1].minCount && sinceKill >= comboWindowS(count) - 2 / hitsPerSecond
}
