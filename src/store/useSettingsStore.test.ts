import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSettingsStore } from './useSettingsStore'

// persist reads `window.localStorage` when the store is created: a bare window with a Map, as in useGameStore.test.ts.
const memoryStorage = vi.hoisted(() => {
  const data = new Map<string, string>()
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size
    },
  }
  ;(globalThis as { window?: unknown }).window = { localStorage: storage, location: { search: '' } }
  return storage
})

const STORAGE_KEY = useSettingsStore.persist.getOptions().name!
const initial = useSettingsStore.getState()
const settings = () => useSettingsStore.getState()

beforeEach(() => {
  memoryStorage.clear()
  useSettingsStore.setState(initial, true)
})

describe('settings persistence', () => {
  it('a save from before the gun finishes loads with the house gun, and a pick survives a reload (#2560)', async () => {
    memoryStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { sfxVolume: 0.1 }, version: 0 }))
    await useSettingsStore.persist.rehydrate()
    expect(settings()).toMatchObject({ sfxVolume: 0.1, gunFinish: 'house' })
    settings().setGunFinish('brass')
    const saved = memoryStorage.getItem(STORAGE_KEY)!
    useSettingsStore.setState(initial, true)
    memoryStorage.setItem(STORAGE_KEY, saved)
    await useSettingsStore.persist.rehydrate()
    expect(settings().gunFinish).toBe('brass')
  })

  it('a quality and a music volume survive a reload (defaults, then the save rehydrated)', async () => {
    settings().setQuality('low')
    settings().setMusicVolume(0.25)
    const saved = memoryStorage.getItem(STORAGE_KEY)!
    useSettingsStore.setState(initial, true)
    memoryStorage.setItem(STORAGE_KEY, saved)
    expect(settings().quality).toBe('auto')
    await useSettingsStore.persist.rehydrate()
    expect(settings().quality).toBe('low')
    expect(settings().musicVolume).toBe(0.25)
  })

  it('a fresh browser gets the defaults', async () => {
    await useSettingsStore.persist.rehydrate()
    expect(settings().quality).toBe('auto')
    expect(settings().musicVolume).toBe(initial.musicVolume)
  })
})
