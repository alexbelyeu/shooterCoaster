/**
 * Score texts the score engine plays (docs/audio/SCORE-FORMAT.md): the title, the results screen's two cuts (`resultsCut.ts`) and
 * one per level id. A level's score comes with its world (`World.scores`, #1682, #2684): it is here, with its night take, once
 * `loadWorld` has fetched that world.
 */
import title from './title.scrim?raw'
import resultsWin from './results-win.scrim?raw'
import resultsLose from './results-lose.scrim?raw'
import { daySlot } from './scoreSlot'
import { SCORES } from './table'

/**
 * Theme options waiting on Alex's pick (`Listen:` issue, sound bible "taste gate"): `themes/<slot>.<name>.scrim`, keyed
 * `<slot>.<name>`. None now (#1243 replaced level 10's score and deleted #1178's three). They never play by default: `?theme=<name>` puts one in its slot's place
 * (`themesFromQuery`). Once Alex picks, the winner replaces `<slot>.scrim` and the options are deleted.
 * Each is its own lazy chunk (`theme-<slot>.<name>-<hash>.js`, vite.config.ts), fetched only when `?theme=` names it or a render asks for it
 * (`loadThemes`), so they cost players nothing and `check:bundle` leaves them out of the total (#1229).
 */
const THEME_LOADERS = import.meta.glob<string>('./themes/*.scrim', { query: '?raw', import: 'default' })
const themePath = (id: string) => `./themes/${id}.scrim`
export const THEME_OPTIONS: readonly string[] = Object.keys(THEME_LOADERS).map((path) => path.slice('./themes/'.length, -'.scrim'.length))

/** Every score the game can play right now: the title and the results cuts, plus the level scores `loadWorld` and the theme options `loadThemes` have fetched. */
Object.assign(SCORES, { title, 'results-win': resultsWin, 'results-lose': resultsLose })
export { SCORES }

/** Fetches theme options (`<slot>.<name>`) into `SCORES`; rejects on an unknown id. */
export async function loadThemes(ids: readonly string[]): Promise<void> {
  await Promise.all(
    ids.map(async (id) => {
      const load = THEME_LOADERS[themePath(id)]
      if (!load) throw new Error(`no theme option "${id}" (src/audio/scores/themes/: ${THEME_OPTIONS.join(', ') || 'none'})`)
      SCORES[id] = await load()
    }),
  )
}

/** `?theme=neon,carousel` → `{ title: 'title.neon', level1: 'level1.carousel' }`: each named option replaces its slot's score; unknown names are ignored. */
export function themesFromQuery(search: string, options: readonly string[] = THEME_OPTIONS): Record<string, string> {
  const themes: Record<string, string> = {}
  const names = new URLSearchParams(search).get('theme')?.split(',') ?? []
  for (const name of names) {
    const id = options.find((option) => option.endsWith(`.${name.trim()}`))
    if (id) themes[id.slice(0, id.indexOf('.'))] = id
  }
  return themes
}

const ACTIVE_THEMES = typeof location === 'undefined' ? {} : themesFromQuery(location.search)

/**
 * The `?theme=` options, fetched. The score player and the arcade engine load behind it (`musicEngine.ts`, `sfx.ts`), so no score
 * starts before its option is in. A failed fetch plays the slot's own score (`scoreIdFor`) rather than no music.
 */
export const themesReady: Promise<void> = loadThemes(Object.values(ACTIVE_THEMES)).catch((e: unknown) => console.warn('theme option not loaded', e))

/** The score that plays for `slot` ('title', a level id, its `.night`, a results cut): its theme option under `?theme=`, else its own, a night without one its day's. */
export function scoreIdFor(slot: string): string {
  const day = daySlot(slot)
  const theme = ACTIVE_THEMES[day]
  if (theme && SCORES[theme] !== undefined) return theme
  return SCORES[slot] === undefined ? day : slot
}
