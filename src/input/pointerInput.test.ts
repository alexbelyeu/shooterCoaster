import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { eventBus } from '@/core/EventBus'
import { dropEarlierPresses, gamepadAim, getPointerState, hasCursor, subscribePointer } from './pointerInput'
import { SHOWSTOPPER_PULL_EVENT } from './showstopperTrigger'

const LEFT = 1
const RIGHT = 2

class Control extends EventTarget {
  closest() {
    return this
  }
}

describe('mouse buttons', () => {
  let events: string[]
  let win: EventTarget
  let unsubscribe: () => void
  const onPull = () => void events.push('pull')

  function send(type: string, button: number, buttons: number, init: object = {}) {
    const e = new Event(type)
    const fields = { pointerType: 'mouse', pointerId: 1, isPrimary: true, clientX: 10, clientY: 20, target: null, button, buttons, ...init }
    for (const [key, value] of Object.entries(fields)) Object.defineProperty(e, key, { value })
    win.dispatchEvent(e)
  }

  beforeEach(() => {
    events = []
    win = new EventTarget()
    vi.stubGlobal('window', win)
    vi.stubGlobal('document', new EventTarget())
    vi.stubGlobal('Element', Control)
    unsubscribe = subscribePointer((_, type) => void events.push(type))
    eventBus.on(SHOWSTOPPER_PULL_EVENT, onPull)
  })
  afterEach(() => {
    unsubscribe()
    eventBus.off(SHOWSTOPPER_PULL_EVENT, onPull)
    vi.unstubAllGlobals()
  })

  // First in the file: the module starts as a page does, with nothing moved yet.
  it('there is a cursor once a mouse or a gamepad has moved, and none after a finger (#3020)', () => {
    expect(hasCursor()).toBe(false)
    send('pointerdown', 0, LEFT, { pointerType: 'touch' })
    send('pointerup', 0, 0, { pointerType: 'touch' })
    expect(hasCursor()).toBe(false)
    send('pointermove', -1, 0)
    expect(hasCursor()).toBe(true)
    send('pointerdown', 0, LEFT, { pointerType: 'touch' })
    send('pointerup', 0, 0, { pointerType: 'touch' })
    gamepadAim(5, 5)
    expect(hasCursor()).toBe(true)
  })

  it('a plain move only aims', () => {
    send('pointermove', -1, 0, { clientX: 33, clientY: 44 })
    expect(events).toEqual(['move'])
    expect(getPointerState()).toMatchObject({ x: 33, y: 44, down: false })
  })

  it('a press made before its screen went never reaches the game, a later one does', () => {
    dropEarlierPresses()
    const now = performance.now()
    send('pointerdown', 0, LEFT, { timeStamp: now - 500 })
    send('pointerup', 0, 0, { timeStamp: now - 400 })
    expect(events).toEqual([])
    send('pointerdown', 0, LEFT, { timeStamp: now + 1 })
    send('pointerup', 0, 0, { timeStamp: now + 2 })
    expect(events).toEqual(['down', 'up'])
  })

  it('the right button pulls the Showstopper at the click, and never the trigger', () => {
    send('pointerdown', 2, RIGHT, { clientX: 50, clientY: 60 })
    send('pointerup', 2, 0)
    expect(events).toEqual(['move', 'pull'])
    expect(getPointerState()).toMatchObject({ x: 50, y: 60, down: false })
  })

  it('the right button pressed and let go while firing pulls once and keeps the trigger held', () => {
    send('pointerdown', 0, LEFT)
    send('pointermove', 2, LEFT | RIGHT)
    send('pointermove', 2, LEFT)
    expect(events.filter((e) => e !== 'move')).toEqual(['down', 'pull'])
    expect(getPointerState().down).toBe(true)
    send('pointerup', 0, 0)
    expect(getPointerState().down).toBe(false)
  })

  it('the left button pressed and let go while the right is held fires and stops', () => {
    send('pointerdown', 2, RIGHT)
    send('pointermove', 0, LEFT | RIGHT)
    expect(getPointerState().down).toBe(true)
    send('pointermove', 0, RIGHT)
    expect(getPointerState().down).toBe(false)
    expect(events.filter((e) => e !== 'move')).toEqual(['pull', 'down', 'up'])
  })

  it('a right press on a control pulls nothing', () => {
    send('pointerdown', 2, RIGHT, { target: new Control() })
    expect(events).not.toContain('pull')
  })

  it('a finger’s and a pen’s moves are never read as buttons', () => {
    send('pointermove', 0, LEFT, { pointerType: 'touch' })
    send('pointermove', 2, RIGHT, { pointerType: 'pen' })
    expect(events).toEqual(['move'])
  })
})
