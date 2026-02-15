/**
 * Speed penalty application and decay.
 * Penalties last 2 ticks with half-life on tick 1.
 */

import type { Chariot } from './types'
import { PENALTY_DURATION } from './constants'

export function applyPenalty(chariot: Chariot, amount: number): void {
  chariot.penalties.push({
    amount: Math.min(1, amount),
    remainingTicks: PENALTY_DURATION,
  })
}

export function getTotalPenalty(chariot: Chariot): number {
  let total = 0
  for (const p of chariot.penalties) {
    if (p.remainingTicks === 2) {
      total += p.amount
    } else if (p.remainingTicks === 1) {
      total += p.amount * 0.5
    }
  }
  return Math.min(1, total)
}

export function getEffectiveSpeed(chariot: Chariot): number {
  const penalty = getTotalPenalty(chariot)
  return chariot.sectionSpeed * (1 - penalty)
}

export function decayPenalties(chariot: Chariot): void {
  chariot.penalties = chariot.penalties
    .map((p) => ({ ...p, remainingTicks: p.remainingTicks - 1 }))
    .filter((p) => p.remainingTicks > 0)
}
