/**
 * Chariot creation and stat generation.
 * Base 10 for all stats, then 80 points randomly allocated (legacy).
 * Pool chariots: 10 + 50 random allocation.
 */

import type {
  Chariot,
  ChariotColor,
  ChariotDefinition,
  ChariotStats,
  ChariotArchetype,
} from './types'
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

const ARCHETYPES: ChariotArchetype[] = [
  'double_down',
  'jack_of_all',
  'random',
  'copycat',
  'glass_cannon',
  'tank',
  'tactician',
  'brawler',
]

const RIDER_NAMES = [
  'Alexios', 'Anastasios', 'Andronikos', 'Arsenios', 'Athanasios', 'Basileios',
  'Demetrios', 'Eudokimos', 'Eustathios', 'Georgios', 'Gregorios', 'Herakleios',
  'Christophoros', 'Ioannes', 'Isaakios', 'Iustinianos', 'Konstantinos', 'Leon',
  'Manuel', 'Michael', 'Nikephoros', 'Panteleimon', 'Phokas', 'Romanos',
  'Stephanos', 'Stylianos', 'Theodoros', 'Theodosios', 'Tiberios', 'Zeno',
  'Abramios', 'Akakios', 'Anthenios', 'Bardas', 'Belisarios', 'Christopher',
  'Damianos', 'Dorotheos', 'Eirenaios', 'Germanos', 'Ignatios', 'Kallinikos',
  'Kyros', 'Leontios', 'Methodios', 'Nikon', 'Philotheos', 'Prokopios', 'Symeon',
]

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/**
 * Create a chariot definition. Player: all stats 10, 50 unallocated. Others: 10 + 50 random.
 */
export function createChariotDefinition(
  color: ChariotColor,
  index: number,
  isPlayer: boolean,
  name: string
): ChariotDefinition {
  let stats: ChariotStats
  if (isPlayer) {
    stats = {
      speed: 10,
      maneuver: 10,
      reflexes: 10,
      weight: 10,
      attack: 10,
      tactics: 10,
    }
  } else {
    const bonus = distributePoints(50)
    stats = {
      speed: 10 + (bonus.speed ?? 0),
      maneuver: 10 + (bonus.maneuver ?? 0),
      reflexes: 10 + (bonus.reflexes ?? 0),
      weight: 10 + (bonus.weight ?? 0),
      attack: 10 + (bonus.attack ?? 0),
      tactics: 10 + (bonus.tactics ?? 0),
    }
    for (const key of STAT_NAMES) {
      stats[key] = Math.max(0, Math.min(100, stats[key]))
    }
  }

  const id = `chariot-${color}-${index}`
  return {
    id,
    color,
    name,
    stats: { ...stats },
    archetype: pickRandom(ARCHETYPES),
    wins: 0,
    races: 0,
    isPlayer,
    unallocatedPoints: isPlayer ? 50 : undefined,
  }
}

/**
 * Create the full chariot pool: 6 colors x 3 chariots. First blue is player.
 * Names are randomly assigned, one instance per name across the full list.
 */
export function createChariotPool(): ChariotDefinition[] {
  const colors: ChariotColor[] = ['blue', 'red', 'green', 'purple', 'grey', 'black']
  const shuffledNames = shuffleArray(RIDER_NAMES).slice(0, 18)
  const pool: ChariotDefinition[] = []
  let nameIdx = 0
  for (const color of colors) {
    for (let i = 0; i < 3; i++) {
      pool.push(
        createChariotDefinition(
          color,
          i,
          color === 'blue' && i === 0,
          shuffledNames[nameIdx++] ?? 'Unknown'
        )
      )
    }
  }
  return pool
}

/**
 * Create a runtime Chariot from a ChariotDefinition (for race use).
 */
export function chariotFromDefinition(def: ChariotDefinition): Chariot {
  const maxDurability = BASE_DURABILITY + def.stats.weight * WEIGHT_DURABILITY_FACTOR
  return {
    id: def.id,
    color: def.color,
    stats: { ...def.stats },
    maxDurability,
    currentDurability: maxDurability,
    position: 0,
    lane: 0,
    section: 0,
    sectionSpeed: 0,
    penalties: [],
    destroyed: false,
  }
}

/**
 * Create 6 chariots, one per color, with random stat allocation (legacy).
 */
export function createChariots(): Chariot[] {
  const colors: ChariotColor[] = ['blue', 'red', 'green', 'purple', 'grey', 'black']
  return colors.map((color) => createChariot(color))
}
