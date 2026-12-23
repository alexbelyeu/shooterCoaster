/**
 * Unified pointer input (mouse, touch, pen) for aiming and firing.
 *
 * One set of window-level Pointer Events listeners, shared by the shooting hook
 * and the crosshair, so they always agree on where the aim is and whether the
 * trigger is held. Only Pointer Events are used: browsers synthesize mouse
 * events after touches, so listening to both would double-fire.
 *
 * Rules:
 * - Exactly one pointer drives the aim at a time. While a pointer is held, other
 *   pointers (a second finger, a palm) are ignored until it lifts.
 * - Pressing on interactive UI (buttons, links, inputs, `[data-no-fire]`) never
 *   pulls the trigger, so tapping Pause / Mute does not shoot.
 * - A mouse (or hovering pen) moves the aim without a button held; a finger only
 *   aims while it touches the screen.
 *
 * - A gamepad (`gamepadInput.ts`) drives the same state through `gamepadAim` / `gamepadTrigger`, as a mouse:
 *   whichever moved last owns the aim, and a held mouse button keeps the trigger until it lifts.
 *
 * - The Showstopper (#2353) is a second trigger that never touches the first: the right mouse button, Space on the ride,
 *   the pad's button and the HUD's (`pullShowstopper`). A mouse sends one `pointerdown` for the first button and one
 *   `pointerup` for the last, so a button pressed or let go while another is held is read off its `pointermove`.
 *
 * Coordinates are CSS pixels in the viewport (clientX / clientY).
 */

import { useGameStore } from '@/store/useGameStore'

export type PointerKind = 'mouse' | 'touch' | 'pen'
export type PointerEventType = 'move' | 'down' | 'up' | 'showstopper'

export interface AimPointerState {
  /** Client X of the aim point, CSS px. */
  x: number
  /** Client Y of the aim point, CSS px. */
  y: number
  /** Device type of the pointer that last moved the aim. */
  kind: PointerKind
  /** True while the active pointer is pressed (trigger held). */
  down: boolean
}

export type PointerListener = (state: Readonly<AimPointerState>, type: PointerEventType) => void

const state: AimPointerState = {
  x: typeof window !== 'undefined' ? window.innerWidth / 2 : 0,
  y: typeof window !== 'undefined' ? window.innerHeight / 2 : 0,
  kind: 'mouse',
  down: false,
}

/** pointerId of the pointer currently holding the trigger, or null. */
let activeId: number | null = null
/** The gamepad's trigger holds the trigger (no pointer does). */
let padHeld = false
const listeners = new Set<PointerListener>()

const UI_SELECTOR = 'button, a, input, select, textarea, label, [role="button"], [data-no-fire]'

/** A control or other UI element (not the game view) is under the pointer. */
export function isUiTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(UI_SELECTOR) !== null
}

function toKind(t: string): PointerKind {
  return t === 'touch' || t === 'pen' ? t : 'mouse'
}

function emit(type: PointerEventType) {
  for (const l of listeners) l(state, type)
}

function onPointerDown(e: PointerEvent) {
  // Secondary pointers never take over while one is held.
  if (activeId !== null || !e.isPrimary || rightPressed(e)) return
  const kind = toKind(e.pointerType)
  if (isUiTarget(e.target)) {
    // A mouse over a button still aims; it just doesn't fire.
    if (kind !== 'touch') {
      state.x = e.clientX
      state.y = e.clientY
      state.kind = kind
      emit('move')
    }
    return
  }
  activeId = e.pointerId
  padHeld = false
  state.x = e.clientX
  state.y = e.clientY
  state.kind = kind
  state.down = true
  emit('down')
}

/** The mouse's right button going down: fires the Showstopper, unless it is on a control. */
function rightPressed(e: PointerEvent): boolean {
  if (e.pointerType !== 'mouse' || e.button !== 2) return false
  if ((e.buttons & 2) !== 0 && !isUiTarget(e.target)) {
    state.x = e.clientX
    state.y = e.clientY
    state.kind = 'mouse'
    pullShowstopper()
  }
  return true
}

function onPointerMove(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button >= 0 && !rightPressed(e) && e.button === 0) {
    if ((e.buttons & 1) !== 0) onPointerDown(e)
    else onPointerUp(e)
    return
  }
  if (activeId !== null) {
    if (e.pointerId !== activeId) return
  } else if (e.pointerType === 'touch' || !e.isPrimary) {
    // A finger that isn't the active one (e.g. it started on a button) never aims.
    return
  }
  state.x = e.clientX
  state.y = e.clientY
  state.kind = toKind(e.pointerType)
  emit('move')
}

function onPointerUp(e: PointerEvent) {
  if (e.pointerId !== activeId) return
  release()
}

/** Drop the trigger (pointer lifted / cancelled, the window lost focus or the tab was hidden). */
function release() {
  if (activeId === null && !state.down) return
  activeId = null
  padHeld = false
  state.down = false
  emit('up')
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') release()
}

function onContextMenu(e: Event) {
  // Long-press on a touchscreen opens a context menu, and so does the Showstopper's right-click; never during play.
  if ((state.kind === 'touch' || useGameStore.getState().phase === 'playing') && !isUiTarget(e.target)) e.preventDefault()
}

/** Space fires the Showstopper on the ride alone: everywhere else it is the menus' key and skips the intro. */
function onKeyDown(e: KeyboardEvent) {
  if (e.key !== ' ' || useGameStore.getState().phase !== 'playing') return
  // Or it would press a control left focused, such as the sound button.
  e.preventDefault()
  if (!e.repeat) pullShowstopper()
}

function install() {
  window.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('contextmenu', onContextMenu)
  window.addEventListener('keydown', onKeyDown)
}

function uninstall() {
  window.removeEventListener('pointerdown', onPointerDown)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
  window.removeEventListener('blur', release)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('contextmenu', onContextMenu)
  window.removeEventListener('keydown', onKeyDown)
  activeId = null
  padHeld = false
  state.down = false
}

/**
 * Subscribe to aim pointer changes. Window listeners are installed while at
 * least one subscriber exists. Returns the unsubscribe function.
 */
export function subscribePointer(listener: PointerListener): () => void {
  if (listeners.size === 0) install()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) uninstall()
  }
}

/** The Showstopper's trigger was pulled: it goes off where the aim is, if one is loaded (`combat/showstopperBlast.ts`). */
export function pullShowstopper() {
  emit('showstopper')
}

/** Current aim pointer state (read-only snapshot reference). */
export function getPointerState(): Readonly<AimPointerState> {
  return state
}

/** The gamepad's cursor moved the aim to (x, y), CSS px; it aims as a mouse does. */
export function gamepadAim(x: number, y: number) {
  state.x = x
  state.y = y
  state.kind = 'mouse'
  emit('move')
}

/** The gamepad's trigger was pulled or let go; a pointer holding the trigger keeps it. */
export function gamepadTrigger(pulled: boolean) {
  if (activeId !== null || pulled === padHeld) return
  if (pulled) {
    padHeld = true
    state.kind = 'mouse'
    state.down = true
    emit('down')
  } else release()
}
