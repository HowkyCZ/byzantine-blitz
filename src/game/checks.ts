/**
 * Universal ability check and attack check.
 * All checks use roll <= stat for pass, else severity-based outcomes.
 */

import type { Chariot, Race } from './types'
import { applyPenalty } from './penalties'
import {
  LANE_CHANGE_BOTCH_SEVERITY,
  ATTACK_THRESHOLD_BASE,
  ATTACK_STAT_MULT,
  CRATE_RIDDEN_PENALTY_MULT,
} from './constants'

function roll(): number {
  return Math.floor(Math.random() * 100) + 1
}

export interface CheckResult {
  passed: boolean
  severity: number
}

/**
 * Universal ability check: roll <= stat = pass.
 * On fail, severity = (roll - stat) / (100 - stat), 0..1.
 */
export function abilityCheck(stat: number): CheckResult {
  const r = roll()
  if (r <= stat) {
    return { passed: true, severity: 0 }
  }
  const severity = (r - stat) / (100 - stat)
  return { passed: false, severity }
}

/**
 * Crate barrier: tests Weight. Fail = 50% * (0.5 + severity) speed penalty.
 * Ridden crates (already passed through) give reduced penalty.
 */
export function crateCheck(chariot: Chariot, race?: Race, barrierRidden?: boolean): CheckResult {
  const result = abilityCheck(chariot.stats.weight)
  if (!result.passed) {
    const basePenalty = 0.6 * (0.5 + result.severity)
    const penalty =
      barrierRidden ? basePenalty * CRATE_RIDDEN_PENALTY_MULT : basePenalty
    applyPenalty(chariot, penalty, race)
  }
  return result
}

/**
 * Oil spill: tests Maneuver. Fail = 15% penalty + severity*50% chance of forced lane change.
 */
export function oilSpillCheck(
  chariot: Chariot,
  forceLaneChange: (chariot: Chariot) => void,
  race?: Race
): CheckResult {
  const result = abilityCheck(chariot.stats.maneuver)
  if (!result.passed) {
    const laneChangeChance = result.severity * 0.5
    const willForceLaneChange = Math.random() < laneChangeChance
    if (willForceLaneChange && race) {
      race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'forcedlane' })
    }
    const penalty = 0.2 * (0.5 + result.severity)
    applyPenalty(chariot, penalty, race)
    if (willForceLaneChange) {
      forceLaneChange(chariot)
    }
  }
  return result
}

/**
 * Spikes: tests Reflexes. Fail = 10% penalty + 5..20 damage.
 */
export function spikesCheck(chariot: Chariot, race?: Race): CheckResult {
  const result = abilityCheck(chariot.stats.reflexes)
  if (!result.passed) {
    const penalty = 0.15 * (0.5 + result.severity)
    applyPenalty(chariot, penalty, race)
    const damage = 8 + result.severity * 18
    const durabilityBefore = chariot.currentDurability
    chariot.currentDurability = Math.max(0, chariot.currentDurability - damage)
    if (race && durabilityBefore > chariot.currentDurability) {
      race.pendingDurabilityBars.push({
        chariotId: chariot.id,
        maxDurability: chariot.maxDurability,
        durabilityBefore,
        durabilityAfter: chariot.currentDurability,
      })
    }
    if (chariot.currentDurability <= 0) {
      chariot.destroyed = true
    }
  }
  return result
}

export type LaneChangeOutcome = 'clean' | 'sloppy' | 'botched'

export interface LaneChangeResult {
  outcome: LaneChangeOutcome
  switched: boolean
  penalty: number
}

/**
 * Lane change: tests Maneuver.
 * Clean = pass. Sloppy = switch + penalty. Botched = stay + penalty (severity > 0.85).
 */
export function laneChangeCheck(chariot: Chariot, race?: Race): LaneChangeResult {
  const result = abilityCheck(chariot.stats.maneuver)
  if (result.passed) {
    return { outcome: 'clean', switched: true, penalty: 0 }
  }
  const penalty = 0.15 * (0.5 + result.severity)
  if (result.severity > LANE_CHANGE_BOTCH_SEVERITY) {
    if (race) {
      race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'forcedlane' })
    }
    applyPenalty(chariot, penalty, race)
    return { outcome: 'botched', switched: false, penalty }
  }
  if (race) {
    race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'lane' })
  }
  applyPenalty(chariot, penalty, race)
  return { outcome: 'sloppy', switched: true, penalty }
}

export interface AttackResult {
  attackerWins: boolean
  margin: number
}

/**
 * Attack contested check: attacker Attack vs defender Weight.
 * threshold = 45 + (defender_weight - attacker_attack) * 0.5
 * attacker_wins = roll > threshold
 */
export function attackCheck(attacker: Chariot, defender: Chariot): AttackResult {
  const r = roll()
  const threshold =
    ATTACK_THRESHOLD_BASE +
    (defender.stats.weight - attacker.stats.attack) * ATTACK_STAT_MULT
  const attackerWins = r > threshold
  const margin = Math.abs(r - threshold) / 100
  return { attackerWins, margin }
}

/**
 * Apply attack outcomes: swap lanes, penalties, damage.
 */
export function applyAttackResult(
  attacker: Chariot,
  defender: Chariot,
  result: AttackResult,
  race?: Race
): void {
  if (result.attackerWins) {
    const tempLane = attacker.lane
    attacker.lane = defender.lane
    defender.lane = tempLane

    if (race) {
      race.pendingChariotIcons.push({ chariotId: attacker.id, iconType: 'attack' })
      race.pendingChariotIcons.push({ chariotId: defender.id, iconType: 'forcedlane' })
    }
    const defenderPenalty = 0.2 * (0.5 + result.margin)
    applyPenalty(defender, defenderPenalty, race)
    const defenderDamage = 20 * (0.5 + result.margin)
    const defenderDurabilityBefore = defender.currentDurability
    defender.currentDurability = Math.max(0, defender.currentDurability - defenderDamage)
    if (race && defenderDurabilityBefore > defender.currentDurability) {
      race.pendingDurabilityBars.push({
        chariotId: defender.id,
        maxDurability: defender.maxDurability,
        durabilityBefore: defenderDurabilityBefore,
        durabilityAfter: defender.currentDurability,
      })
    }
    if (defender.currentDurability <= 0) defender.destroyed = true
  } else {
    const attackerPenalty = 0.35 * (0.5 + result.margin)
    applyPenalty(attacker, attackerPenalty, race)
    const attackerDamage = 12 * (0.5 + result.margin)
    const attackerDurabilityBefore = attacker.currentDurability
    attacker.currentDurability = Math.max(0, attacker.currentDurability - attackerDamage)
    if (race && attackerDurabilityBefore > attacker.currentDurability) {
      race.pendingDurabilityBars.push({
        chariotId: attacker.id,
        maxDurability: attacker.maxDurability,
        durabilityBefore: attackerDurabilityBefore,
        durabilityAfter: attacker.currentDurability,
      })
    }
    if (attacker.currentDurability <= 0) attacker.destroyed = true

    if (race) {
      race.pendingChariotIcons.push({ chariotId: defender.id, iconType: 'defend' })
    }
  }
}
