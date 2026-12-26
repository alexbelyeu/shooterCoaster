import type { Ref } from 'react'

/** A plate with an arrow on it that turns to the next (1) or previous (-1) world. */
export function TurnPlate({ step, onTurn, ref }: { step: 1 | -1; onTurn: (step: 1 | -1) => void; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button ref={ref} type="button" className="fair-plate" aria-label={step > 0 ? 'Next world' : 'Previous world'} onClick={() => onTurn(step)}>
      <svg viewBox="0 0 20 20" aria-hidden="true" style={{ rotate: `${step * 90}deg` }}>
        <path d="M10 3l7 12H3z" />
      </svg>
    </button>
  )
}
