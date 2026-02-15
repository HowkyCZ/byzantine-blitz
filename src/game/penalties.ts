/**
 * Speed penalty application and decay.
 * Penalties last PENALTY_DURATION ticks with half-life decay each tick.
 */

import type { Chariot, Race } from './types'
import {
  PENALTY_DURATION,
  POWERUP_BULL_SPEED_REDUCTION,
  POWERUP_SPEED_BOOST,
  DURABILITY_SPEED_PENALTY_MAX,
} from './constants'

export function applyPenalty(chariot: Chariot, amount: number, race?: Race): void {
  chariot.penalties.push({
    amount: Math.min(1, amount),
    remainingTicks: PENALTY_DURATION,
  })
  if (race) {
    race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'slow' })
  }
}

export function getTotalPenalty(chariot: Chariot): number {
  let total = 0
  for (const p of chariot.penalties) {
    if (p.remainingTicks >= 1) {
      const factor = 0.5 ** (PENALTY_DURATION - p.remainingTicks)
      total += p.amount * factor
    }
  }
  return Math.min(1, total)
}

export function getEffectiveSpeed(chariot: Chariot): number {
  if (
    chariot.activeEffects?.strikeStunned &&
    chariot.activeEffects.strikeStunned.remainingTicks > 0
  ) {
    return 0
  }
  const penalty = getTotalPenalty(chariot)
  let speed = chariot.sectionSpeed * (1 - penalty)
  const durabilityRatio = chariot.currentDurability / chariot.maxDurability
  const durabilityPenalty = DURABILITY_SPEED_PENALTY_MAX * (1 - durabilityRatio)
  speed *= 1 - durabilityPenalty
  if (chariot.activeEffects?.bull && chariot.activeEffects.bull.remainingTicks > 0) {
    speed *= 1 - POWERUP_BULL_SPEED_REDUCTION
  }
  if (chariot.activeEffects?.speed && chariot.activeEffects.speed.remainingTicks > 0) {
    speed *= 1 + POWERUP_SPEED_BOOST
  }
  return Math.max(0, Math.round(speed))
}

export function decayPenalties(chariot: Chariot): void {
  chariot.penalties = chariot.penalties
    .map((p) => ({ ...p, remainingTicks: p.remainingTicks - 1 }))
    .filter((p) => p.remainingTicks > 0)
}
