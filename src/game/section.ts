/**
 * Section generation: barrier placement and tile order.
 */

import type { Section, Barrier, BarrierType, TileOrder } from './types'
import {
  SECTION_LENGTH,
  BARRIER_COUNT_MIN,
  BARRIER_COUNT_MAX,
  BARRIER_START_EXCLUDE,
} from './constants'

const BARRIER_TYPES: BarrierType[] = ['crate', 'oil', 'spikes']

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

/**
 * Generate a single section with random barriers and tile order.
 */
export function generateSection(): Section {
  const barrierCount = randomInt(BARRIER_COUNT_MIN, BARRIER_COUNT_MAX)
  const barriers: Barrier[] = []
  const usedPositions = new Set<string>()

  for (let i = 0; i < barrierCount; i++) {
    // Position: exclude the start (0 to BARRIER_START_EXCLUDE)
    const position = randomInt(BARRIER_START_EXCLUDE, SECTION_LENGTH - 1)
    const lane = randomInt(0, 5) // 0-indexed, 6 lanes
    const key = `${lane}-${position}`

    if (usedPositions.has(key)) continue
    usedPositions.add(key)

    const type = BARRIER_TYPES[randomInt(0, BARRIER_TYPES.length - 1)]
    barriers.push({ type, position, lane })
  }

  const tileOrder: TileOrder = Math.random() < 0.5 ? '12' : '21'

  return { barriers, tileOrder }
}

/**
 * Generate all sections for a race.
 */
export function generateSections(count: number): Section[] {
  const sections: Section[] = []
  for (let i = 0; i < count; i++) {
    sections.push(generateSection())
  }
  return sections
}
