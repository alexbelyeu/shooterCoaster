import type { HTMLAttributes, ReactNode, Ref } from 'react'

/**
 * The fair's shared pieces (docs/art/PERSONALITY.md): a painted board with notched ticket corners, lined out in gilt,
 * casting a hard shadow; and the gallery's star targets. Styles: the `fair-*` rules in `src/app/global.css`.
 * `as="span"` builds the board from spans, so it can sit inside a button (level select's ride boards).
 */
export function FairBoard({ as: Tag = 'div', className = '', shadowClassName = '', ref, children, ...rest }: {
  as?: 'div' | 'span'
  className?: string
  shadowClassName?: string
  ref?: Ref<HTMLDivElement>
  children: ReactNode
} & HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={`fair-board-shadow ${shadowClassName}`.trim()}>
      <Tag ref={ref} className={`fair-board fair-notched ${className}`.trim()} {...rest}>
        <FairLining />
        {children}
      </Tag>
    </Tag>
  )
}

/** A board's gilt lining, made of spans so it is button-safe too. */
function FairLining() {
  return (
    <span className="fair-lining fair-notched" aria-hidden="true">
      <span className="fair-notched" />
    </span>
  )
}

const STAR_PATH = 'M12 1.8l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9l7.1-.6z'

/** One star target, lit or sunk into the board, painted by the `.fair-stars` rules (or a rule that borrows them). */
export function FairStar({ earned }: { earned: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={earned ? 'earned' : undefined} aria-hidden="true">
      <path d={STAR_PATH} />
    </svg>
  )
}

/** Three star targets, `earned` of them lit. */
export function FairStars({ earned, label }: { earned: number; label: string }) {
  return (
    <span className="fair-stars" role="img" aria-label={label}>
      {[0, 1, 2].map((i) => (
        <FairStar key={i} earned={i < earned} />
      ))}
    </span>
  )
}

/** A gallery prize medal on its ribbon: gilt with a tar edge when won, sunk into the board when not (`.fair-medal`). */
export function FairMedal({ earned }: { earned: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`fair-medal${earned ? ' earned' : ''}`} aria-hidden="true">
      <path className="fair-medal-ribbon" d="M8 12.5 5 22l3.2-1.6L10 23l2.2-9M16 12.5l3 9.5-3.2-1.6L14 23l-2.2-9" />
      <circle cx="12" cy="9" r="7.2" />
      <circle className="fair-medal-ring" cx="12" cy="9" r="4" />
    </svg>
  )
}

export type FairPrizeKind = 'pennant' | 'goldfish' | 'plush' | 'duck'

/** A prize on its brass hook on the level select's prize shelf (#2225), or the bare hook; painted by `.fair-prize`. */
export function FairPrize({ kind }: { kind: FairPrizeKind | null }) {
  return (
    <svg viewBox="0 3 24 31" className={`fair-prize${kind ? ` fair-prize--${kind}` : ''}`} aria-hidden="true">
      <path className="fair-prize-hook" d="M12 0v4.2a2.3 2.3 0 1 1-2.3 2.3" />
      {kind === 'pennant' && (
        <>
          <path className="fair-prize-cord" d="M12 6.5V9" />
          <rect className="fair-prize-pole" x="3" y="8.5" width="18" height="2.2" rx="1" />
          <path className="fair-prize-cloth" d="M4.5 10.7h15L12 31z" />
          <circle className="fair-prize-gilt" cx="12" cy="15.5" r="2.4" />
        </>
      )}
      {kind === 'goldfish' && (
        <>
          <path className="fair-prize-cord" d="M12 6.5V9.5" />
          <path className="fair-prize-water" d="M10.4 9.5h3.2l-.6 3c4.6 1.6 7.5 5.2 7.5 9.6a8.5 8.5 0 0 1-17 0c0-4.4 2.9-8 7.5-9.6z" />
          <path className="fair-prize-gilt" d="M7.6 23c1.6-2.6 4.6-3 6.6-1.4l2.8-1.8v5.2l-2.8-1.8c-2 1.6-5 1.2-6.6-1.4z" />
          <circle className="fair-prize-eye" cx="9.6" cy="22.6" r=".7" />
        </>
      )}
      {kind === 'plush' && (
        <>
          <path className="fair-prize-cord" d="M12 6.5V9.5" />
          <circle className="fair-prize-fur" cx="7.6" cy="11" r="2.4" />
          <circle className="fair-prize-fur" cx="16.4" cy="11" r="2.4" />
          <ellipse className="fair-prize-fur" cx="12" cy="25.5" rx="6.4" ry="6.6" />
          <circle className="fair-prize-fur" cx="12" cy="14.6" r="5" />
          <ellipse className="fair-prize-muzzle" cx="12" cy="16.4" rx="2.3" ry="1.7" />
          <circle className="fair-prize-eye" cx="10" cy="13.6" r=".8" />
          <circle className="fair-prize-eye" cx="14" cy="13.6" r=".8" />
        </>
      )}
      {kind === 'duck' && (
        <>
          <path className="fair-prize-cord" d="M12 6.5V16" />
          <path className="fair-prize-gilt" d="M4.5 22.5c0-3.6 3.6-6.2 8.4-6.2 3.2 0 5 1.6 7.6 1.2-.6 4.8-3.6 8.2-8.6 8.2H8c-2 0-3.5-1.2-3.5-3.2z" />
          <circle className="fair-prize-gilt" cx="7.6" cy="15.4" r="3.4" />
          <path className="fair-prize-gilt" d="M4.6 14.6 1.4 15.8l3.4 1z" />
          <circle className="fair-prize-eye" cx="7" cy="14.6" r=".8" />
        </>
      )}
    </svg>
  )
}
