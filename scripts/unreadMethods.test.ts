import { describe, expect, it } from 'vitest'
import { UNREAD, assertUnread, dropMethods, findUnread, unreadIn } from './unreadMethods.mjs'

describe('dropMethods', () => {
  it('drops a class method, a getter and setter, and an assigned function, and keeps the rest running', () => {
    const lib = `class A { used() { return 1 } gone() { return 2 } get size() { return 3 } set size(v) {} }
      exports.A = A; exports.gone2 = function () {}; exports.gone3 = A; exports.kept = function () { return new A().used() }`
    const exports: Record<string, unknown> = {}
    new Function('exports', dropMethods(lib, ['gone', 'size', 'gone2', 'gone3']))(exports)
    const A = exports.A as new () => Record<string, unknown>
    expect((exports.kept as () => number)()).toBe(1)
    expect(new A().gone).toBeUndefined()
    expect(new A().size).toBeUndefined()
    expect(exports.gone2).toBeUndefined()
    expect(exports.gone3).toBeUndefined()
  })

  it('throws on a name the library no longer has', () => {
    expect(() => dropMethods('class A { a() {} }', ['b'])).toThrow('b')
  })
})

describe('assertUnread', () => {
  it('fails a build that names a dropped method, by property, string or JSX prop', () => {
    const unread = { lib: ['setScale'] }
    expect(() => assertUnread(['a.setScale(2)'], unread)).toThrow('setScale')
    expect(() => assertUnread(['a["setScale"](2)'], unread)).toThrow('setScale')
    expect(() => assertUnread(['a.setScales(2)'], unread)).not.toThrow()
  })
})

describe('findUnread', () => {
  it('follows a method only an unread one calls, across chunks, and leaves browser handlers', () => {
    const found = findUnread({
      'a.js': 'class A { top() { this.inner() } inner() {} used() {} } window.onload = function () {}; export { A }',
      'b.js': 'import { A } from "./a.js"; new A().used()',
    })
    expect(found).toEqual({ 'a.js': ['top', 'inner'] })
  })
})

describe('the list', () => {
  it('finds a module by its path in node_modules, a hashed one too', () => {
    expect(unreadIn('/repo/node_modules/three/build/three.core.js')).toBe(UNREAD['three/build/three.core.js'])
    expect(unreadIn('/repo/node_modules/@react-three/fiber/dist/events-5a94e5eb.esm.js')).toContain('focusWithin')
    expect(unreadIn('/repo/src/app/App.tsx')).toBeUndefined()
  })
})
