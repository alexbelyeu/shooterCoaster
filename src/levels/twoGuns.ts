/** The showman on two guns at once (#2693, `RunMode` `together`): one score between them, so he only counts who hit how many. Nothing of it is saved. */
export function sharedLine([first, second]: readonly [number, number]): string {
  if (first + second === 0) return 'Two guns, not one hit. The ducks send their regards.'
  if (first === 0 || second === 0) return `Player ${first ? 1 : 2} did all the shooting. Somebody check the other gun.`
  if (first === second) return 'Dead level. Split the prize down the middle.'
  const more = Math.abs(first - second)
  return `Player ${first > second ? 1 : 2} by ${more}. The other one carries the bear.`
}
