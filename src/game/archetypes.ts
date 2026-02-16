/**
 * Archetype-based stat allocation for opponent chariots.
 */

import type { ChariotDefinition, ChariotStats } from './types'

const STAT_NAMES: (keyof ChariotStats)[] = [
  'speed',
  'maneuver',
  'reflexes',
  'weight',
  'attack',
  'tactics',
]

function randomStat(): keyof ChariotStats {
  return STAT_NAMES[Math.floor(Math.random() * STAT_NAMES.length)]
}

function pickHighestStat(stats: ChariotStats): keyof ChariotStats {
  let max = -1
  const candidates: (keyof ChariotStats)[] = []
  for (const k of STAT_NAMES) {
    const v = stats[k]
    if (v > max) {
      max = v
      candidates.length = 0
      candidates.push(k)
    } else if (v === max) {
      candidates.push(k)
    }
  }
  return candidates[Math.floor(Math.random() * candidates.length)]
}

function pickLowestStat(stats: ChariotStats): keyof ChariotStats {
  let min = 101
  const candidates: (keyof ChariotStats)[] = []
  for (const k of STAT_NAMES) {
    const v = stats[k]
    if (v < min) {
      min = v
      candidates.length = 0
      candidates.push(k)
    } else if (v === min) {
      candidates.push(k)
    }
  }
  return candidates[Math.floor(Math.random() * candidates.length)]
}

function pickByPreference(
  stats: ChariotStats,
  prefer: (keyof ChariotStats)[],
  avoid: (keyof ChariotStats)[]
): keyof ChariotStats {
  const allowed = STAT_NAMES.filter((k) => !avoid.includes(k))
  const preferred = prefer.filter((k) => allowed.includes(k))
  const pool = preferred.length > 0 ? preferred : allowed
  const sorted = [...pool].sort((a, b) => stats[b] - stats[a])
  const lowest = sorted.filter((k) => stats[k] === stats[sorted[sorted.length - 1]])
  return lowest[Math.floor(Math.random() * lowest.length)]
}

/**
 * Allocate `points` to the chariot's stats according to its archetype.
 * Mutates def.stats. Clamps to 0-100.
 */
export function allocateByArchetype(
  def: ChariotDefinition,
  points: number,
  lastPlayerStat?: keyof ChariotStats
): void {
  for (let i = 0; i < points; i++) {
    let stat: keyof ChariotStats
    switch (def.archetype) {
      case 'double_down':
        stat = pickHighestStat(def.stats)
        break
      case 'jack_of_all':
        stat = pickLowestStat(def.stats)
        break
      case 'random':
        stat = randomStat()
        break
      case 'copycat':
        stat = lastPlayerStat ?? randomStat()
        break
      case 'glass_cannon':
        stat = pickByPreference(
          def.stats,
          ['speed', 'reflexes', 'maneuver'],
          ['weight']
        )
        break
      case 'tank':
        stat = pickByPreference(def.stats, ['weight', 'attack'], ['speed'])
        break
      case 'tactician':
        stat = pickByPreference(
          def.stats,
          ['reflexes', 'maneuver', 'tactics'],
          []
        )
        break
      case 'brawler':
        stat = pickByPreference(def.stats, ['attack', 'weight'], ['reflexes'])
        break
      default:
        stat = randomStat()
    }
    if (def.stats[stat] < 100) {
      def.stats[stat]++
    }
  }
  for (const k of STAT_NAMES) {
    def.stats[k] = Math.max(0, Math.min(100, def.stats[k]))
  }
}
