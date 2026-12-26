import { describe, it, expect } from 'vitest'
import {
  COMBO_HALF_PX, CORNER_BUTTON_PX, WEAPON_LANDSCAPE, WEAPON_MIN_FIT, WEAPON_REACH, WEAPON_MAX_TILT, WEAPON_MIN_AIM_DIST, WEAPON_MIN_DEPTH, WEAPON_MIN_TILT, WEAPON_RECOIL_PITCH, clampWeaponAim, recoilEnvelope, recoilKickAxis, weaponDepth, weaponLayout,
  type WeaponDepth, type WeaponLayout,
} from './weaponLayout'

const layoutOut = (): WeaponLayout => ({ x: 0, y: 0, unitPx: 0 })
const depthOut = (): WeaponDepth => ({ depth: 0, scale: 0 })

const VIEWPORTS: [string, number, number][] = [
  ['desktop', 1280, 720],
  ['portrait', 390, 844],
  ['landscape', 844, 390],
]

describe('weaponLayout', () => {
  for (const [name, w, h] of VIEWPORTS) {
    it(`anchors bottom-right and clear of the centre on ${name}`, () => {
      const out = layoutOut()
      const l = weaponLayout(w, h, out)
      expect(l).toBe(out)
      expect(l.x).toBeGreaterThan(w * 0.5)
      expect(l.x).toBeLessThan(w)
      expect(l.y).toBeGreaterThan(h * 0.6)
      expect(l.y).toBeLessThan(h)
      expect(Math.hypot(l.x - w / 2, l.y - h / 2)).toBeGreaterThan(Math.min(w, h) * 0.3)
      expect(l.unitPx).toBeGreaterThan(50)
    })
  }

  it('keeps a landscape gun clear of the widest combo meter and the corner button (#1079, #1083)', () => {
    const cases = [[1280, 720], [1366, 768], [1920, 1080], [2560, 1080], [844, 390], [1024, 768], [1152, 864], [1280, 1024], [667, 375]]
    for (const [w, h] of cases) {
      const m = Math.min(w, h)
      const l = weaponLayout(w, h, layoutOut())
      const fit = l.unitPx / (m * WEAPON_LANDSCAPE.unit)
      const reach = m * WEAPON_REACH * fit
      expect(l.x).toBeGreaterThanOrEqual(w - m * WEAPON_LANDSCAPE.right)
      expect(fit).toBeGreaterThanOrEqual(WEAPON_MIN_FIT)
      expect(fit).toBeLessThanOrEqual(1)
      if (fit > WEAPON_MIN_FIT) {
        expect(l.x - reach).toBeGreaterThanOrEqual(w / 2 + COMBO_HALF_PX - 1e-9)
        expect(l.x + reach).toBeLessThanOrEqual(w - CORNER_BUTTON_PX + 1e-9)
      }
    }
    // Wide screens keep the full-size gun; 4:3 shrinks it just enough to fit the row.
    expect(weaponLayout(1280, 720, layoutOut()).unitPx).toBeCloseTo(720 * WEAPON_LANDSCAPE.unit)
    expect(weaponLayout(1280, 720, layoutOut()).x).toBeCloseTo(640 + COMBO_HALF_PX + 720 * WEAPON_REACH)
    const fit43 = weaponLayout(1024, 768, layoutOut()).unitPx / (768 * WEAPON_LANDSCAPE.unit)
    expect(fit43).toBeGreaterThan(WEAPON_MIN_FIT)
    expect(fit43).toBeLessThan(0.75)
    // Squarer than the floor allows: the gun stays at the floor size.
    expect(weaponLayout(800, 600, layoutOut()).unitPx).toBeCloseTo(600 * WEAPON_LANDSCAPE.unit * WEAPON_MIN_FIT)
  })

  it('keeps a wide phone\'s gun clear of "combo lost" at any aim, at rest as well as kicked back (#2710)', () => {
    // The gun box's furthest reach left of its pivot, model units: every aim, no recoil (recoil pulls it right), 80° view.
    for (const [w, h, reach] of [[844, 390, 1.153], [932, 430, 1.133]]) {
      const l = weaponLayout(w, h, layoutOut())
      expect(l.x - reach * l.unitPx).toBeGreaterThanOrEqual(w / 2 + COMBO_HALF_PX)
    }
  })

  it('keeps the gun beyond the near plane and matches the requested size', () => {
    for (const [, w, h] of VIEWPORTS) {
      for (const fov of [60, 80, 100]) {
        const l = weaponLayout(w, h, layoutOut())
        const { depth, scale } = weaponDepth(l.unitPx, h, fov, depthOut())
        expect(depth).toBeGreaterThanOrEqual(WEAPON_MIN_DEPTH)
        expect(depth - 0.4 * scale).toBeGreaterThan(1)
        const px = (scale / (2 * Math.tan((fov * Math.PI) / 360) * depth)) * h
        expect(px).toBeCloseTo(l.unitPx)
      }
    }
  })

  it('the gun heads within WEAPON_MIN_TILT of any aim above it, at least WEAPON_MIN_AIM_DIST away', () => {
    const out = { x: 0, y: 0 }
    const deg = (rad: number) => (rad * 180) / Math.PI
    const heading = (px: number, py: number) => Math.atan2(out.x - px, py - out.y)
    for (const [, w, h] of VIEWPORTS) {
      const l = weaponLayout(w, h, layoutOut())
      const minDist = WEAPON_MIN_AIM_DIST * Math.min(w, h)
      for (let ax = 0; ax <= w; ax += w / 20) {
        for (let ay = 0; ay < l.y - 1; ay += h / 20) {
          clampWeaponAim(l.x, l.y, ax, ay, minDist, out)
          const want = Math.atan2(ax - l.x, l.y - ay)
          const got = heading(l.x, l.y)
          expect(Math.abs(deg(got - want))).toBeLessThanOrEqual(deg(WEAPON_MIN_TILT) + 1e-9)
          expect(Math.abs(got)).toBeGreaterThanOrEqual(WEAPON_MIN_TILT - 1e-9)
          const d = Math.hypot(ax - l.x, ay - l.y)
          expect(Math.hypot(out.x - l.x, out.y - l.y)).toBeCloseTo(Math.max(d, minDist))
        }
      }
    }
  })

  it('clampWeaponAim passes far aims through, pushes close ones out, and never points down past WEAPON_MAX_TILT', () => {
    const out = { x: 0, y: 0 }
    const heading = (px: number, py: number) => Math.atan2(out.x - px, py - out.y)
    clampWeaponAim(500, 500, 200, 100, 100, out)
    expect(out).toEqual({ x: 200, y: 100 })
    clampWeaponAim(500, 500, 800, 100, 100, out)
    expect(out).toEqual({ x: 800, y: 100 })
    clampWeaponAim(500, 500, 470, 460, 100, out)
    expect(out.x).toBeCloseTo(440)
    expect(out.y).toBeCloseTo(420)
    clampWeaponAim(500, 500, 500 - 1, 900, 100, out)
    expect(Math.abs(heading(500, 500))).toBeCloseTo(WEAPON_MAX_TILT)
    expect(out.x).toBeLessThan(500)
  })

  it('portrait: the gun, reaching 0.24 of the short side below its pivot, clears the 94 px bottom HUD row (#223)', () => {
    const rowTop = 16 + 78
    for (const [w, h] of [[320, 568], [360, 780], [375, 667], [390, 844], [430, 932]]) {
      const l = weaponLayout(w, h, layoutOut())
      expect(l.y + 0.24 * w).toBeLessThan(h - rowTop)
    }
  })

  it('recoil envelope runs 1 → 0', () => {
    expect(recoilEnvelope(1e6)).toBe(1)
    expect(recoilEnvelope(0)).toBe(0)
    expect(recoilEnvelope(-5)).toBe(0)
  })

  it('the recoil kick keeps the muzzle on the barrel\'s screen line, so the tracer leaves along it (#893)', () => {
    type V = { x: number; y: number; z: number }
    // Rodrigues: v turned by `angle` about the unit axis k.
    const turn = (v: V, k: V, angle: number): V => {
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      const d = (k.x * v.x + k.y * v.y + k.z * v.z) * (1 - c)
      return {
        x: v.x * c + (k.y * v.z - k.z * v.y) * s + k.x * d,
        y: v.y * c + (k.z * v.x - k.x * v.z) * s + k.y * d,
        z: v.z * c + (k.x * v.y - k.y * v.x) * s + k.z * d,
      }
    }
    const screen = (p: V) => ({ x: p.x / -p.z, y: p.y / -p.z })
    const pivot = { x: 0.5, y: -0.6, z: -2 }
    const axis = { x: 0, y: 0, z: 0 }
    let worst = 0
    // Barrels toward the upper left, straight up and the upper right, all into the screen.
    for (const [bx, by] of [[-0.9, 0.2], [-0.5, 0.6], [0, 0.8], [0.4, 0.5]]) {
      const len = Math.hypot(bx, by, 1)
      const barrel = { x: bx / len, y: by / len, z: -1 / len }
      expect(recoilKickAxis(barrel, pivot, axis)).toBe(true)
      const kicked = turn(barrel, axis, WEAPON_RECOIL_PITCH)
      const p = screen(pivot)
      const a = screen({ x: pivot.x + barrel.x, y: pivot.y + barrel.y, z: pivot.z + barrel.z })
      const b = screen({ x: pivot.x + kicked.x, y: pivot.y + kicked.y, z: pivot.z + kicked.z })
      const off = Math.abs(Math.atan2(b.y - p.y, b.x - p.x) - Math.atan2(a.y - p.y, a.x - p.x))
      worst = Math.max(worst, off)
    }
    expect(worst).toBeLessThan(1e-9)
    expect(recoilKickAxis({ x: 0, y: 0, z: -1 }, { x: 0, y: 0, z: -2 }, axis)).toBe(false)
  })
})
