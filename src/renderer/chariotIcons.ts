/**
 * Chariot status icon state management.
 * Handles timing, chaining, and dissolution when new icon chains appear.
 */

import type { ChariotIconEvent, ChariotIconType } from '../game/types'

export interface ActiveIcon {
  chariotId: string
  iconType: ChariotIconType
  startTime: number
  duration: number
  /** For slow icon: second half uses flicker phase. */
  phase: 'solid' | 'flicker'
}

interface ScheduledIcon {
  chariotId: string
  iconType: ChariotIconType
  startTime: number
  duration: number
  isSlow: boolean
}

/** Per-chariot queue of scheduled icons. */
const chariotQueues = new Map<string, ScheduledIcon[]>()

const FLICKER_PERIOD_MS = 120

/**
 * Process pending icon events. When new icons arrive for a chariot, dissolve
 * (clear) existing icons for that chariot, then schedule the new chain.
 */
export function processPendingIcons(
  pending: ChariotIconEvent[],
  now: number,
  tickIntervalMs: number
): void {
  if (pending.length === 0) return

  // Group by chariot to dissolve and replace per-chariot
  const byChariot = new Map<string, ChariotIconEvent[]>()
  for (const e of pending) {
    const list = byChariot.get(e.chariotId) ?? []
    list.push(e)
    byChariot.set(e.chariotId, list)
  }

  for (const [chariotId, events] of byChariot) {
    chariotQueues.set(chariotId, [])

    let nextStart = now
    for (let i = 0; i < events.length; i++) {
      const e = events[i]
      const isLast = i === events.length - 1
      const isSlow = e.iconType === 'slow'

      let duration: number
      if (isSlow) {
        duration = 2 * tickIntervalMs
      } else if (e.iconType === 'heal') {
        duration = 1 * tickIntervalMs
      } else if (e.iconType === 'bull' || e.iconType === 'speed') {
        duration = 5 * tickIntervalMs
      } else if (e.iconType === 'strike') {
        duration = 3 * tickIntervalMs
      } else if (isLast) {
        duration = 1.2 * tickIntervalMs
      } else {
        duration = 1 * tickIntervalMs
      }

      chariotQueues.get(chariotId)!.push({
        chariotId: e.chariotId,
        iconType: e.iconType,
        startTime: nextStart,
        duration,
        isSlow,
      })

      if (!isLast) {
        nextStart += tickIntervalMs
      }
    }
  }
}

/**
 * Get the currently visible icon for a chariot, if any.
 * Returns { iconType, flicker } or null.
 */
export function getActiveIcon(
  chariotId: string,
  now: number
): { iconType: ChariotIconType; flicker: boolean } | null {
  const queue = chariotQueues.get(chariotId)
  if (!queue || queue.length === 0) return null

  for (const scheduled of queue) {
    const elapsed = now - scheduled.startTime
    if (elapsed < 0) continue
    if (elapsed >= scheduled.duration) continue

    const isSlow = scheduled.isSlow
    const halfDuration = scheduled.duration / 2
    const inFlickerPhase = isSlow && elapsed >= halfDuration

    if (inFlickerPhase) {
      const flickerVisible = Math.floor(now / FLICKER_PERIOD_MS) % 2 === 0
      if (!flickerVisible) return null
    }

    return {
      iconType: scheduled.iconType,
      flicker: inFlickerPhase,
    }
  }

  return null
}

/**
 * Prune expired icons from all chariot queues.
 * Call periodically to avoid unbounded growth.
 */
export function pruneAllExpiredIcons(
  chariotIds: Iterable<string>,
  now: number
): void {
  for (const chariotId of chariotIds) {
    const queue = chariotQueues.get(chariotId)
    if (!queue) continue

    const stillActive = queue.filter(
      (s) => now - s.startTime < s.duration
    )
    if (stillActive.length === 0) {
      chariotQueues.delete(chariotId)
    } else {
      chariotQueues.set(chariotId, stillActive)
    }
  }
}
