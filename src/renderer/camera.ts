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
 */
export function computeCamera(race: Race): CameraState {
  const leader = getLeadingChariot(race)
  if (!leader) {
    return { sectionIndex: 0 }
  }
  return {
    sectionIndex: Math.min(leader.section, race.sections.length - 1),
  }
}
