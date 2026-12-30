/**
 * What is wrong with autofire, or null, from the hook's `autoFireLog`. Judged only on the frames it was due a shot: an enemy
 * counted on screen before autofire was turned on can leave the view before its first frame on a slow runner (#3107).
 */
export function autofireProblem({ due, sighted, fired }) {
  if (due === 0) return 'autofire was never due a shot while it was on'
  if (sighted > 0 && fired === 0) return `autofire never fired at on-screen enemies (${sighted} of its ${due} frames had one)`
  return null
}
