/**
 * Race position utilities.
 */

import type { Chariot, Race } from './types'

/**
 * Get the leading chariot (highest section, then highest position).
 */
export function getLeadingChariot(race: Race): Chariot | null {
  const alive = race.chariots.filter((c) => !c.destroyed)
  if (alive.length === 0) return null
  return alive.reduce((a, b) => {
    if (b.section > a.section) return b
    if (b.section < a.section) return a
    return b.position > a.position ? b : a
  })
}
