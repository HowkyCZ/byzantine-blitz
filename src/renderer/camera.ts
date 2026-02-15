/**
 * Section-based camera tracking.
 * Tracks the leading chariot to determine which section to display.
 */

import type { Chariot, Race } from '../game/types'

export interface CameraState {
  sectionIndex: number
}

/**
 * Get the leading chariot (highest section, then highest position).
 */
function getLeadingChariot(race: Race): Chariot | null {
  const alive = race.chariots.filter((c) => !c.destroyed)
  if (alive.length === 0) return null
  return alive.reduce((a, b) => {
    if (b.section > a.section) return b
    if (b.section < a.section) return a
    return b.position > a.position ? b : a
  })
}

/**
 * Compute camera state from race.
 * Camera follows the leading chariot's section.
 * When focusChariotId is provided (e.g. during cinematic), follows that chariot instead.
 */
export function computeCamera(race: Race, focusChariotId?: string): CameraState {
  if (focusChariotId) {
    const focus = race.chariots.find((c) => c.id === focusChariotId && !c.destroyed)
    if (focus) {
      return {
        sectionIndex: Math.min(focus.section, race.sections.length - 1),
      }
    }
  }
  const leader = getLeadingChariot(race)
  if (!leader) {
    return { sectionIndex: 0 }
  }
  return {
    sectionIndex: Math.min(leader.section, race.sections.length - 1),
  }
}
