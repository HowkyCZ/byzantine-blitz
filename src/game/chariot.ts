/**
 * Chariot creation and stat generation.
 * Base 10 for all stats, then 80 points randomly allocated.
 */

import type { Chariot, ChariotColor, ChariotStats } from './types'
import { BASE_DURABILITY, WEIGHT_DURABILITY_FACTOR } from './constants'

const STAT_NAMES: (keyof ChariotStats)[] = [
  'speed',
  'maneuver',
  'reflexes',
  'weight',
  'attack',
  'tactics',
]

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

/**
 * Distribute `points` randomly across the 6 stats.
 * Each stat gets base 10 + some bonus. Bonus is 0-90 per stat (total max 100).
 */
function distributePoints(points: number): Partial<ChariotStats> {
  const result: Record<string, number> = {}
  for (const name of STAT_NAMES) {
    result[name] = 0
  }
  for (let i = 0; i < points; i++) {
    const idx = randomInt(0, STAT_NAMES.length - 1)
    const name = STAT_NAMES[idx]
    if (result[name] < 90) {
      result[name]++
    } else {
      // Find another stat that can take it
      for (const n of STAT_NAMES) {
        if (result[n] < 90) {
          result[n]++
          break
        }
      }
    }
  }
  return result as Partial<ChariotStats>
}

/**
 * Create a chariot with base 10 stats + 80 randomly allocated points.
 */
export function createChariot(color: ChariotColor): Chariot {
  const bonus = distributePoints(80)
  const stats: ChariotStats = {
    speed: 10 + (bonus.speed ?? 0),
    maneuver: 10 + (bonus.maneuver ?? 0),
    reflexes: 10 + (bonus.reflexes ?? 0),
    weight: 10 + (bonus.weight ?? 0),
    attack: 10 + (bonus.attack ?? 0),
    tactics: 10 + (bonus.tactics ?? 0),
  }

  // Clamp stats to 0-100
  for (const key of STAT_NAMES) {
    stats[key] = Math.max(0, Math.min(100, stats[key]))
  }

  const maxDurability = BASE_DURABILITY + stats.weight * WEIGHT_DURABILITY_FACTOR

  return {
    id: `chariot-${color}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    color,
    stats,
    maxDurability,
    currentDurability: maxDurability,
    position: 0,
    lane: 0, // Will be set when initializing race (0-5)
    section: 0,
    sectionSpeed: 0, // Will be calculated at section start
    penalties: [],
    destroyed: false,
  }
}

/**
 * Create 6 chariots, one per color, with random stat allocation.
 */
export function createChariots(): Chariot[] {
  const colors: ChariotColor[] = ['blue', 'red', 'green', 'purple', 'grey', 'black']
  return colors.map((color) => createChariot(color))
}
