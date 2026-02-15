/**
 * AI decision making: Tactics noise, scan, lane threats, action scoring.
 */

import type { Chariot, Race, Action, ScanResult, BarrierType, PowerupType } from './types'
import {
  SAME_LANE_BLOCK_RANGE,
  LANE_CHANGE_CLEARANCE,
  ATTACK_RANGE,
  VISION_BASE,
  REFLEXES_VISION_MULT,
  ADJACENT_VISION_BASE,
  TACTICS_VISION_MULT,
  AGGRESSION_FACTOR,
  FASTER_OPPONENT_AGGRESSION_BOOST,
  INERTIA_BONUS,
  BARRIER_DENSITY,
  PENALTY_EFFECT_MULT,
  TACTICS_NOISE_K,
  TACTICS_POSITIONAL_THRESHOLD,
  ATTACK_THRESHOLD_BASE,
  ATTACK_STAT_MULT,
  CRATE_RIDDEN_PENALTY_MULT,
} from './constants'
import { getEffectiveSpeed } from './penalties'
import { getLeadingChariot } from './leader'

function randomNormal(mean: number, sd: number): number {
  const u1 = Math.random()
  const u2 = Math.random()
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
  return mean + z * sd
}

function addTacticsNoise(stat: number, tactics: number): number {
  const noiseSd = (100 - tactics) * TACTICS_NOISE_K
  const perceived = stat + Math.round(randomNormal(0, noiseSd))
  return Math.max(0, Math.min(100, perceived))
}

function getOwnLaneVision(chariot: Chariot): number {
  return VISION_BASE + chariot.stats.reflexes * REFLEXES_VISION_MULT
}

function getAdjacentLaneVision(chariot: Chariot): number {
  const own = getOwnLaneVision(chariot)
  return own * (ADJACENT_VISION_BASE + chariot.stats.tactics * TACTICS_VISION_MULT)
}

function scan(race: Race, chariot: Chariot): ScanResult {
  const ownVision = getOwnLaneVision(chariot)
  const adjVision = getAdjacentLaneVision(chariot)
  const section = race.sections[chariot.section]
  if (!section) {
    return {
      ownLane: { barriers: [], powerups: [], blocker: null },
      leftLane: null,
      rightLane: null,
    }
  }

  const ownBarriers = section.barriers
    .filter(
      (b) =>
        b.lane === chariot.lane &&
        b.position > chariot.position &&
        b.position <= chariot.position + ownVision
    )
    .map((b) => ({ type: b.type, distance: b.position - chariot.position, ridden: b.ridden }))

  const ownPowerups = (section.powerups ?? [])
    .filter(
      (p) =>
        !p.collected &&
        p.lane === chariot.lane &&
        p.position > chariot.position &&
        p.position <= chariot.position + ownVision
    )
    .map((p) => ({ type: p.type, distance: p.position - chariot.position }))

  const blocker = race.chariots.find(
    (c) =>
      !c.destroyed &&
      c.section === chariot.section &&
      c.lane === chariot.lane &&
      c.position > chariot.position &&
      c.position - chariot.position <= SAME_LANE_BLOCK_RANGE
  ) ?? null

  const leftLane =
    chariot.lane > 0
      ? (() => {
          const lane = chariot.lane - 1
          const barriers = section.barriers
            .filter(
              (b) =>
                b.lane === lane &&
                b.position > chariot.position &&
                b.position <= chariot.position + adjVision
            )
            .map((b) => ({ type: b.type, distance: b.position - chariot.position, ridden: b.ridden }))
          const powerups = (section.powerups ?? [])
            .filter(
              (p) =>
                !p.collected &&
                p.lane === lane &&
                p.position > chariot.position &&
                p.position <= chariot.position + adjVision
            )
            .map((p) => ({ type: p.type, distance: p.position - chariot.position }))
          const free = !race.chariots.some(
            (c) =>
              !c.destroyed &&
              c.section === chariot.section &&
              c.lane === lane &&
              Math.abs(c.position - chariot.position) <= LANE_CHANGE_CLEARANCE
          )
          const attackable =
            race.chariots.find(
              (c) =>
                !c.destroyed &&
                c.section === chariot.section &&
                c.lane === lane &&
                Math.abs(c.position - chariot.position) <= ATTACK_RANGE
            ) ?? null
          return { free, barriers, powerups, attackable }
        })()
      : null

  const rightLane =
    chariot.lane < 5
      ? (() => {
          const lane = chariot.lane + 1
          const barriers = section.barriers
            .filter(
              (b) =>
                b.lane === lane &&
                b.position > chariot.position &&
                b.position <= chariot.position + adjVision
            )
            .map((b) => ({ type: b.type, distance: b.position - chariot.position, ridden: b.ridden }))
          const powerups = (section.powerups ?? [])
            .filter(
              (p) =>
                !p.collected &&
                p.lane === lane &&
                p.position > chariot.position &&
                p.position <= chariot.position + adjVision
            )
            .map((p) => ({ type: p.type, distance: p.position - chariot.position }))
          const free = !race.chariots.some(
              (c) =>
                !c.destroyed &&
                c.section === chariot.section &&
                c.lane === lane &&
                Math.abs(c.position - chariot.position) <= LANE_CHANGE_CLEARANCE
          )
          const attackable =
            race.chariots.find(
              (c) =>
                !c.destroyed &&
                c.section === chariot.section &&
                c.lane === lane &&
                Math.abs(c.position - chariot.position) <= ATTACK_RANGE
            ) ?? null
          return { free, barriers, powerups, attackable }
        })()
      : null

  return {
    ownLane: { barriers: ownBarriers, powerups: ownPowerups, blocker },
    leftLane,
    rightLane,
  }
}

function getDamageWeight(chariot: Chariot): number {
  return (
    1.0 +
    3.0 * (1.0 - chariot.currentDurability / chariot.maxDurability)
  )
}

function getBarrierCost(
  type: BarrierType,
  perceivedStat: number,
  sectionSpeed: number,
  damageWeight: number,
  avgAdjacentThreat: number,
  ridden?: boolean
): number {
  const failChance = (100 - perceivedStat) / 100
  switch (type) {
    case 'crate': {
      const baseCost = failChance * 0.6 * PENALTY_EFFECT_MULT * sectionSpeed
      return ridden ? baseCost * CRATE_RIDDEN_PENALTY_MULT : baseCost
    }
    case 'oil':
      return (
        failChance * 0.2 * PENALTY_EFFECT_MULT * sectionSpeed +
        failChance * 0.25 * avgAdjacentThreat
      )
    case 'spikes':
      return (
        failChance * 0.15 * PENALTY_EFFECT_MULT * sectionSpeed +
        failChance * 17 * damageWeight
      )
  }
}

function getThreatDiscount(distanceInMoves: number): number {
  if (distanceInMoves <= 1) return 1
  if (distanceInMoves <= 2) return 0.3
  return 0.1
}

const HEAL_VALUE_MULT = 80
const BULL_VALUE_MULT = 0.8
const SPEED_BASE_VALUE = 25
const SPEED_LEADER_BONUS = 15
const STRIKE_VALUE_BASE = 60
const STRIKE_SECOND_PLACE_BONUS = 80

function getPowerupValue(
  type: PowerupType,
  chariot: Chariot,
  race: Race,
  laneBarrierThreat: number
): number {
  const leader = getLeadingChariot(race)
  const isLeader = leader?.id === chariot.id
  const raceOrder = race.chariots
    .filter((c) => !c.destroyed && c.section < race.sections.length)
    .sort((a, b) => {
      if (b.section !== a.section) return b.section - a.section
      return b.position - a.position
    })
  const myRank = raceOrder.findIndex((c) => c.id === chariot.id) + 1
  const isSecondPlace = myRank === 2

  switch (type) {
    case 'heal':
      return (
        (1 - chariot.currentDurability / chariot.maxDurability) * HEAL_VALUE_MULT
      )
    case 'bull':
      return laneBarrierThreat * BULL_VALUE_MULT
    case 'speed':
      return (
        SPEED_BASE_VALUE +
        (isLeader ? 0 : SPEED_LEADER_BONUS)
      )
    case 'strike':
      if (isLeader) return 0
      return STRIKE_VALUE_BASE + (isSecondPlace ? STRIKE_SECOND_PLACE_BONUS : 0)
  }
}

function getPowerupBenefit(
  powerups: Array<{ type: PowerupType; distance: number }>,
  chariot: Chariot,
  race: Race,
  laneThreat: number,
  sectionSpeed: number
): number {
  let total = 0
  for (const p of powerups) {
    const distMoves = p.distance / sectionSpeed
    const discount = getThreatDiscount(distMoves)
    const value = getPowerupValue(p.type, chariot, race, laneThreat)
    total += value * discount
  }
  return total
}

function computeLaneThreat(
  barriers: Array<{ type: BarrierType; distance: number; ridden?: boolean }>,
  perceivedStats: { weight: number; maneuver: number; reflexes: number },
  sectionSpeed: number,
  damageWeight: number,
  avgAdjacentThreat: number,
  blockingCost: number
): number {
  let threat = blockingCost
  for (const b of barriers) {
    const distMoves = b.distance / sectionSpeed
    const discount = getThreatDiscount(distMoves)
    const stat =
      b.type === 'crate'
        ? perceivedStats.weight
        : b.type === 'oil'
          ? perceivedStats.maneuver
          : perceivedStats.reflexes
    const cost = getBarrierCost(
      b.type,
      stat,
      sectionSpeed,
      damageWeight,
      avgAdjacentThreat,
      b.ridden
    )
    threat += cost * discount
  }
  return threat
}

export function chooseAction(race: Race, chariot: Chariot): Action {
  const perceived = {
    maneuver: addTacticsNoise(chariot.stats.maneuver, chariot.stats.tactics),
    weight: addTacticsNoise(chariot.stats.weight, chariot.stats.tactics),
    reflexes: addTacticsNoise(chariot.stats.reflexes, chariot.stats.tactics),
  }

  const scanResult = scan(race, chariot)
  const damageWeight = getDamageWeight(chariot)
  const sectionSpeed = chariot.sectionSpeed

  const avgAdjacentThreat = 30
  const blockingCost = scanResult.ownLane.blocker
    ? Math.max(
        0,
        sectionSpeed - getEffectiveSpeed(scanResult.ownLane.blocker)
      ) * 2
    : 0

  const ownThreat = computeLaneThreat(
    scanResult.ownLane.barriers,
    perceived,
    sectionSpeed,
    damageWeight,
    avgAdjacentThreat,
    blockingCost
  )

  const ownPowerupBenefit = getPowerupBenefit(
    scanResult.ownLane.powerups,
    chariot,
    race,
    ownThreat,
    sectionSpeed
  )

  const leftThreat = scanResult.leftLane
    ? computeLaneThreat(
        scanResult.leftLane.barriers,
        perceived,
        sectionSpeed,
        damageWeight,
        avgAdjacentThreat,
        0
      )
    : Infinity

  const leftPowerupBenefit = scanResult.leftLane
    ? getPowerupBenefit(
        scanResult.leftLane.powerups,
        chariot,
        race,
        leftThreat,
        sectionSpeed
      )
    : 0

  const rightThreat = scanResult.rightLane
    ? computeLaneThreat(
        scanResult.rightLane.barriers,
        perceived,
        sectionSpeed,
        damageWeight,
        avgAdjacentThreat,
        0
      )
    : Infinity

  const rightPowerupBenefit = scanResult.rightLane
    ? getPowerupBenefit(
        scanResult.rightLane.powerups,
        chariot,
        race,
        rightThreat,
        sectionSpeed
      )
    : 0

  const unseenDist = Math.max(
    0,
    sectionSpeed - getAdjacentLaneVision(chariot)
  )
  const uncertaintyCost = unseenDist * BARRIER_DENSITY * 40

  const pClean = perceived.maneuver / 100
  const pSloppy = (1 - pClean) * 0.85
  const pBotch = (1 - pClean) * 0.15
  const sloppyPenaltyCost = 0.139 * PENALTY_EFFECT_MULT * sectionSpeed
  const botchPenaltyCost = 0.214 * PENALTY_EFFECT_MULT * sectionSpeed

  const costNothing = ownThreat - INERTIA_BONUS - ownPowerupBenefit

  const costs: { action: Action; cost: number }[] = [
    { action: 'nothing', cost: costNothing },
  ]

  if (scanResult.leftLane?.free) {
    let costSwitch =
      pClean * leftThreat +
      pSloppy * (sloppyPenaltyCost + leftThreat) +
      pBotch * (botchPenaltyCost + ownThreat) +
      uncertaintyCost -
      leftPowerupBenefit
    if (chariot.stats.tactics >= TACTICS_POSITIONAL_THRESHOLD) {
      const targetLane = chariot.lane - 1
      costSwitch -= -Math.abs(targetLane - 3.5) * 0.5
    }
    costs.push({ action: 'switch_left', cost: costSwitch })
  }

  if (scanResult.rightLane?.free) {
    let costSwitch =
      pClean * rightThreat +
      pSloppy * (sloppyPenaltyCost + rightThreat) +
      pBotch * (botchPenaltyCost + ownThreat) +
      uncertaintyCost -
      rightPowerupBenefit
    if (chariot.stats.tactics >= TACTICS_POSITIONAL_THRESHOLD) {
      const targetLane = chariot.lane + 1
      costSwitch -= -Math.abs(targetLane - 3.5) * 0.5
    }
    costs.push({ action: 'switch_right', cost: costSwitch })
  }

  const leftTarget = scanResult.leftLane?.attackable
  if (leftTarget) {
    const perceivedDefWeight = addTacticsNoise(
      leftTarget.stats.weight,
      chariot.stats.tactics
    )
    const threshold =
      ATTACK_THRESHOLD_BASE +
      (perceivedDefWeight - chariot.stats.attack) * ATTACK_STAT_MULT
    const pWin = Math.max(0.05, Math.min(0.95, (100 - threshold) / 100))
    const pLose = 1 - pWin
    const losePenaltyCost = 0.35 * PENALTY_EFFECT_MULT * sectionSpeed
    const loseDamageCost = 12 * damageWeight
    const oppPenaltyUnits =
      0.2 * PENALTY_EFFECT_MULT * leftTarget.sectionSpeed
    const oppDamageUnits = 20
    let strategicBenefit =
      (oppPenaltyUnits + oppDamageUnits) * AGGRESSION_FACTOR
    if (getEffectiveSpeed(leftTarget) > getEffectiveSpeed(chariot)) {
      strategicBenefit *= FASTER_OPPONENT_AGGRESSION_BOOST
    }
    const costAttack =
      pWin * (leftThreat - strategicBenefit) +
      pLose * (ownThreat + losePenaltyCost + loseDamageCost) +
      uncertaintyCost
    costs.push({ action: 'attack_left', cost: costAttack })
  }

  const rightTarget = scanResult.rightLane?.attackable
  if (rightTarget) {
    const perceivedDefWeight = addTacticsNoise(
      rightTarget.stats.weight,
      chariot.stats.tactics
    )
    const threshold =
      ATTACK_THRESHOLD_BASE +
      (perceivedDefWeight - chariot.stats.attack) * ATTACK_STAT_MULT
    const pWin = Math.max(0.05, Math.min(0.95, (100 - threshold) / 100))
    const pLose = 1 - pWin
    const losePenaltyCost = 0.35 * PENALTY_EFFECT_MULT * sectionSpeed
    const loseDamageCost = 12 * damageWeight
    const oppPenaltyUnits =
      0.2 * PENALTY_EFFECT_MULT * rightTarget.sectionSpeed
    const oppDamageUnits = 20
    let strategicBenefit =
      (oppPenaltyUnits + oppDamageUnits) * AGGRESSION_FACTOR
    if (getEffectiveSpeed(rightTarget) > getEffectiveSpeed(chariot)) {
      strategicBenefit *= FASTER_OPPONENT_AGGRESSION_BOOST
    }
    const costAttack =
      pWin * (rightThreat - strategicBenefit) +
      pLose * (ownThreat + losePenaltyCost + loseDamageCost) +
      uncertaintyCost
    costs.push({ action: 'attack_right', cost: costAttack })
  }

  costs.sort((a, b) => a.cost - b.cost)
  return costs[0].action
}
