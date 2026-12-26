import type { CardSize, ScoreCardRun } from '@/ui/scoreCard'
import type { RideVariant, RunMode } from '@/types/game'
import { fmt } from '@/ui/fmt'

/** Share copy for the results screen (#87, #271); the `/go/share` path attributes visits, since UTM dimensions are paywalled. */
const SITE_URL = 'https://scoaster.com/'
const SHARE_PATH = 'go/share'

/** What the share line says: the score card's own run (#375), so the line, the card and the `share` event can't disagree.
 *  `worldRank` is null when the run didn't place (or the online board never answered); `daily` is the Daily Run's date. */
export type ShareRun = Pick<ScoreCardRun, 'levelName' | 'score' | 'stars' | 'daily' | 'rule' | 'worldRank' | 'dare'>

export interface SharePayload {
  title: string
  text: string
  url: string
}

/** Networks the desktop share menu links to, in menu order. Plain share-intent links: no SDK, no script, no runtime request. */
export const SHARE_TARGETS = [
  { id: 'x', label: 'X' },
  { id: 'reddit', label: 'Reddit' },
  { id: 'bluesky', label: 'Bluesky' },
  { id: 'threads', label: 'Threads' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'email', label: 'Email' },
] as const

export type ShareTargetId = (typeof SHARE_TARGETS)[number]['id']
export type ImageShareMethod = 'image_native' | 'image_download' | 'image_copy'
export type ClipShareMethod = 'clip_native' | 'clip_download'
/** How a share went out: the phone's share sheet, Copy link, a network link, the score card image (#272) or the kill-cam's clip (#2692). The analytics `share` event's `method`. */
export type ShareMethod = 'native' | 'copy' | ShareTargetId | ImageShareMethod | ClipShareMethod

/** The run as its link carries it (#2559); `levels/dare.ts` reads it back. */
export function dareToken(run: { levelId: string; score: number; seed: number; variant: RideVariant; mode: RunMode }): string {
  const { levelId, score, seed, variant, mode } = run
  const called = mode.mode === 'campaign' && mode.rule !== undefined
  const parts = [levelId, called ? 0 : score, seed]
  if (mode.mode === 'daily') parts.push(mode.dateKey + (mode.rule ? 'r' : ''))
  else if (variant === 'night' && !called) parts.push('n')
  return parts.join('.')
}

export function buildShareUrl(campaign: string, dare: string): string {
  const query = new URLSearchParams({ utm_source: 'share', utm_medium: 'organic', utm_campaign: campaign, dare })
  return `${SITE_URL}${SHARE_PATH}?${query}`
}

/** One campaign per way out, so the Marketer can tell which network brings players. */
export function shareCampaign(method: ShareMethod): string {
  return `share_${method}`
}

export function starString(stars: number): string {
  const earned = Math.max(0, Math.min(3, Math.round(stars)))
  return '★'.repeat(earned) + '☆'.repeat(3 - earned)
}

export function rankLabel(rank: number): string {
  return `#${rank + 1}`
}

/** A Daily Run says so (#268): its hook is the same ride for everyone that day. A daily never carries a World rank. */
function shareLine({ levelName, score, stars, daily, rule, worldRank }: ShareRun): string {
  const result = `${fmt(Math.round(score))} ${starString(stars)}`
  if (daily !== null) return `I scored ${result} on the ${daily} Daily Run (${levelName}) in ShooterCoaster 🎢 — same ride for everyone, beat me:`
  if (rule !== null) return `I scored ${result} on ${levelName} in ShooterCoaster 🎢 with the house rule: ${rule}. Beat me:`
  if (worldRank !== null) return `I'm ${rankLabel(worldRank)} in the world on ${levelName} — ${result} in ShooterCoaster 🎢 — beat me:`
  return `I scored ${result} on ${levelName} in ShooterCoaster 🎢 — beat me:`
}

export function sharePayload(run: ShareRun, method: ShareMethod): SharePayload {
  return { title: 'ShooterCoaster', text: shareLine(run), url: buildShareUrl(shareCampaign(method), run.dare) }
}

export function clipboardText(payload: SharePayload): string {
  return `${payload.text} ${payload.url}`
}

/** The line without its trailing colon, for places the link doesn't follow it (a Reddit title, an email subject). */
function headline(payload: SharePayload): string {
  return payload.text.replace(/:$/, '')
}

function query(params: Record<string, string>): string {
  // encodeURIComponent, not URLSearchParams: mailto: needs %20 for spaces, and every intent accepts it.
  return Object.entries(params)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')
}

export function shareTargetHref(id: ShareTargetId, payload: SharePayload): string {
  const { text, url } = payload
  switch (id) {
    case 'x':
      return `https://x.com/intent/post?${query({ text, url })}`
    case 'reddit':
      return `https://www.reddit.com/submit?${query({ url, title: headline(payload) })}`
    case 'bluesky':
      return `https://bsky.app/intent/compose?${query({ text: clipboardText(payload) })}`
    case 'threads':
      return `https://www.threads.net/intent/post?${query({ text, url })}`
    case 'whatsapp':
      return `https://wa.me/?${query({ text: clipboardText(payload) })}`
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?${query({ u: url })}`
    case 'linkedin':
      return `https://www.linkedin.com/sharing/share-offsite/?${query({ url })}`
    case 'email':
      return `mailto:?${query({ subject: headline(payload), body: `${text}\n\n${url}` })}`
  }
}

export const X_MAX_LENGTH = 280
const X_URL_LENGTH = 23

/** X's weighted length of a post of `text` plus a link: links count 23, code points outside X's light ranges count 2 (twitter-text v3). */
export function xPostLength(text: string): number {
  let n = 0
  for (const ch of text) {
    const c = ch.codePointAt(0)!
    const light = c <= 0x10ff || (c >= 0x2000 && c <= 0x200d) || (c >= 0x2010 && c <= 0x201f) || (c >= 0x2032 && c <= 0x2037)
    n += light ? 1 : 2
  }
  return n + 1 + X_URL_LENGTH
}

export interface ShareNavigator {
  share?: (data: ShareData) => Promise<void>
  canShare?: (data: ShareData) => boolean
  clipboard?: { writeText?: (text: string) => Promise<void>; write?: (items: ClipboardItem[]) => Promise<void> }
}

/** Whether the share sheet takes `file` (`canShare({ files })`). */
export function canShareFile(nav: ShareNavigator | undefined, file: File): boolean {
  if (typeof nav?.share !== 'function' || typeof nav.canShare !== 'function') return false
  try {
    return nav.canShare({ files: [file] })
  } catch {
    return false
  }
}

/** Whether the share sheet takes a PNG: asked with an empty stand-in, before the card is drawn. */
export function canShareImage(nav: ShareNavigator | undefined): boolean {
  return canShareFile(nav, new File([], 'card.png', { type: 'image/png' }))
}

export function canCopyImage(nav: ShareNavigator | undefined, hasClipboardItem = typeof ClipboardItem === 'function'): boolean {
  return hasClipboardItem && typeof nav?.clipboard?.write === 'function'
}

/** Takes the PNG promise, not the blob, so the write starts inside the click (Safari refuses it after the gesture). Never throws. */
export async function copyImage(nav: ShareNavigator | undefined, png: Promise<Blob>): Promise<boolean> {
  try {
    if (!nav?.clipboard?.write) return false
    await nav.clipboard.write([new ClipboardItem({ 'image/png': png })])
    return true
  } catch {
    return false
  }
}

function canNativeShare(nav: ShareNavigator | undefined, payload: SharePayload): boolean {
  return typeof nav?.share === 'function' && (typeof nav.canShare !== 'function' || nav.canShare(payload))
}

export function canCopy(nav: ShareNavigator | undefined): boolean {
  return typeof nav?.clipboard?.writeText === 'function'
}

/** What Share does (#375): the share sheet only on touch devices, with the score card picture when the sheet takes one;
 *  on desktop the sheet offers little (macOS: Notes), so our menu instead. */
export function shareMode(nav: ShareNavigator | undefined, coarsePointer: boolean, payload: SharePayload): 'image' | 'native' | 'menu' {
  if (!coarsePointer) return 'menu'
  if (canShareImage(nav)) return 'image'
  return canNativeShare(nav, payload) ? 'native' : 'menu'
}

/** The card a phone saves is the story size (it goes to a story or a chat); a desktop's is the feed size. */
export function cardSizeFor(coarsePointer: boolean): CardSize {
  return coarsePointer ? 'story' : 'feed'
}

/** `failed` means the menu should open instead; a dismissed sheet is `cancelled`. Never throws. */
export async function nativeShare(nav: ShareNavigator | undefined, payload: SharePayload & { files?: File[] }): Promise<'shared' | 'cancelled' | 'failed'> {
  try {
    if (!nav?.share) return 'failed'
    await nav.share(payload)
    return 'shared'
  } catch (e) {
    return e instanceof Error && e.name === 'AbortError' ? 'cancelled' : 'failed'
  }
}

/** Runs `run` unless one is still in flight (`busy`), else resolves `null`: a second tap on Share while the sheet is
 * opening would call `share()` again, which iOS rejects and the menu would open over the sheet (#374). */
export async function exclusive<T>(busy: { current: boolean }, run: () => Promise<T>): Promise<T | null> {
  if (busy.current) return null
  busy.current = true
  try {
    return await run()
  } finally {
    busy.current = false
  }
}

/** Text + link to the clipboard. Never throws. */
export async function copyShare(nav: ShareNavigator | undefined, payload: SharePayload): Promise<boolean> {
  try {
    if (!nav?.clipboard?.writeText) return false
    await nav.clipboard.writeText(clipboardText(payload))
    return true
  } catch {
    return false
  }
}
