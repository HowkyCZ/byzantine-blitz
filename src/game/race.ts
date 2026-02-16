/**
 * Race state machine: init, tick, section transitions, race end.
 */

import type { Action, Chariot, ChariotColor, ChariotDefinition, PowerupType, Race } from './types'
import { createChariots, chariotFromDefinition } from './chariot'
import { generateSections, generateTileSequence } from './section'
import { decayPenalties, getEffectiveSpeed } from './penalties'
import {
  crateCheck,
  oilSpillCheck,
  spikesCheck,
  laneChangeCheck,
  attackCheck,
  applyAttackResult,
} from './checks'
import { chooseAction } from './ai'
import { getLeadingChariot } from './leader'
import {
  SECTION_LENGTH,
  SECTION_COUNT,
  LANE_COUNT,
  SPEED_BASE,
  SPEED_STAT_MULT,
  WEIGHT_SPEED_PENALTY,
  SPEED_RANDOM_RANGE,
  SPEED_FLOOR,
  INITIATIVE_RANDOM_RANGE,
  LANE_CHANGE_CLEARANCE,
  ATTACK_RANGE,
  POWERUP_BULL_DURATION,
  POWERUP_SPEED_DURATION,
  POWERUP_STRIKE_STUN_DURATION,
} from './constants'

function rollSectionSpeed(chariot: Chariot): number {
  const baseMove =
    SPEED_BASE +
    chariot.stats.speed * SPEED_STAT_MULT -
    chariot.stats.weight * WEIGHT_SPEED_PENALTY
  const randomMod = Math.round(
    baseMove * (Math.random() * 2 * SPEED_RANDOM_RANGE - SPEED_RANDOM_RANGE)
  )
  let speed = Math.max(SPEED_FLOOR, baseMove + randomMod)

  // Cross-section momentum
  if (chariot.previousSectionSpeed !== undefined) {
    const newBaseMove =
      SPEED_BASE +
      chariot.stats.speed * SPEED_STAT_MULT -
      chariot.stats.weight * WEIGHT_SPEED_PENALTY
    const speedDrop = chariot.previousSectionSpeed - newBaseMove
    if (speedDrop > 0) {
      const carry = speedDrop * (chariot.stats.weight / 250)
      speed += carry
    }
  }

  return Math.max(SPEED_FLOOR, Math.round(speed))
}

const CHARIOT_COLORS: ChariotColor[] = ['blue', 'red', 'green', 'purple', 'grey', 'black']

/**
 * Pick one chariot per color for the race. Blue = player chariot; others = random of 3.
 */
export function pickRaceLineup(pool: ChariotDefinition[]): ChariotDefinition[] {
  const lineup: ChariotDefinition[] = []
  for (const color of CHARIOT_COLORS) {
    const ofColor = pool.filter((c) => c.color === color)
    if (color === 'blue') {
      const player = ofColor.find((c) => c.isPlayer)
      lineup.push(player ?? ofColor[0])
    } else {
      lineup.push(ofColor[Math.floor(Math.random() * ofColor.length)])
    }
  }
  return lineup
}

export function createRaceFromPool(
  pool: ChariotDefinition[],
  lineup?: ChariotDefinition[]
): Race {
  const resolvedLineup = lineup ?? pickRaceLineup(pool)
  const chariots = resolvedLineup.map((def) => chariotFromDefinition(def))

  // Assign lanes 0-5 to each chariot
  chariots.forEach((c, i) => {
    c.lane = i
    c.section = 0
    c.position = 0
    c.sectionSpeed = rollSectionSpeed(c)
  })

  const sections = generateSections(SECTION_COUNT)
  const tileSequence = generateTileSequence(SECTION_COUNT)

  return {
    chariots,
    sections,
    tileSequence,
    currentTick: 0,
    finished: false,
    winner: null,
    finishOrder: [],
    pendingVisualEffects: [],
    pendingChariotIcons: [],
    pendingDurabilityBars: [],
    leaderReachedEnd: false,
    chariotDefinitionIds: resolvedLineup.map((d) => d.id),
  }
}

export function createRace(): Race {
  const chariots = createChariots()
  const sections = generateSections(SECTION_COUNT)
  const tileSequence = generateTileSequence(SECTION_COUNT)

  // Assign lanes 0-5 to each chariot
  chariots.forEach((c, i) => {
    c.lane = i
    c.section = 0
    c.position = 0
    c.sectionSpeed = rollSectionSpeed(c)
  })

  return {
    chariots,
    sections,
    tileSequence,
    currentTick: 0,
    finished: false,
    winner: null,
    finishOrder: [],
    pendingVisualEffects: [],
    pendingChariotIcons: [],
    pendingDurabilityBars: [],
    leaderReachedEnd: false,
  }
}

export { getLeadingChariot } from './leader'

function decayActiveEffects(chariot: Chariot): void {
  const effects = chariot.activeEffects
  if (!effects) return
  if (effects.bull) {
    effects.bull.remainingTicks--
    if (effects.bull.remainingTicks <= 0) delete effects.bull
  }
  if (effects.speed) {
    effects.speed.remainingTicks--
    if (effects.speed.remainingTicks <= 0) delete effects.speed
  }
  if (effects.strikeStunned) {
    effects.strikeStunned.remainingTicks--
    if (effects.strikeStunned.remainingTicks <= 0) delete effects.strikeStunned
  }
}

function applyPowerup(
  race: Race,
  chariot: Chariot,
  type: PowerupType
): void {
  switch (type) {
    case 'heal': {
      const before = chariot.currentDurability
      chariot.currentDurability = chariot.maxDurability
      race.pendingDurabilityBars.push({
        chariotId: chariot.id,
        maxDurability: chariot.maxDurability,
        durabilityBefore: before,
        durabilityAfter: chariot.currentDurability,
      })
      race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'heal' })
      break
    }
    case 'bull': {
      if (!chariot.activeEffects) chariot.activeEffects = {}
      chariot.activeEffects.bull = { remainingTicks: POWERUP_BULL_DURATION }
      race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'bull' })
      break
    }
    case 'speed': {
      if (!chariot.activeEffects) chariot.activeEffects = {}
      chariot.activeEffects.speed = { remainingTicks: POWERUP_SPEED_DURATION }
      race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'speed' })
      break
    }
    case 'strike': {
      const leader = getLeadingChariot(race)
      if (leader && leader.id !== chariot.id) {
        if (!leader.activeEffects) leader.activeEffects = {}
        leader.activeEffects.strikeStunned = {
          remainingTicks: POWERUP_STRIKE_STUN_DURATION,
        }
        race.pendingChariotIcons.push({ chariotId: leader.id, iconType: 'strike' })
      }
      break
    }
  }
}

function checkPowerupPickups(race: Race, previousPositions: Map<string, number>): void {
  for (const chariot of race.chariots) {
    if (chariot.destroyed) continue
    const prevPos = previousPositions.get(chariot.id) ?? chariot.position
    const section = race.sections[chariot.section]
    if (!section?.powerups) continue

    for (const powerup of section.powerups) {
      if (powerup.collected) continue
      if (powerup.lane !== chariot.lane) continue
      const hit =
        prevPos < powerup.position && chariot.position >= powerup.position
      if (!hit) continue

      applyPowerup(race, chariot, powerup.type)
      powerup.collected = true
    }
  }
}

function forceRandomLaneChange(chariot: Chariot): void {
  const options: number[] = []
  if (chariot.lane > 0) options.push(chariot.lane - 1)
  if (chariot.lane < LANE_COUNT - 1) options.push(chariot.lane + 1)
  if (options.length > 0) {
    chariot.lane = options[Math.floor(Math.random() * options.length)]
  }
}

function checkBarrierCollisions(race: Race, previousPositions: Map<string, number>): void {
  for (const chariot of race.chariots) {
    if (chariot.destroyed) continue
    const prevPos = previousPositions.get(chariot.id) ?? chariot.position
    const section = race.sections[chariot.section]
    if (!section) continue

    for (const barrier of section.barriers) {
      if (barrier.lane !== chariot.lane) continue
      const hit =
        prevPos < barrier.position && chariot.position >= barrier.position
      if (!hit) continue

      const bullActive =
        chariot.activeEffects?.bull &&
        chariot.activeEffects.bull.remainingTicks > 0
      if (bullActive) {
        barrier.ridden = true
        continue
      }

      switch (barrier.type) {
        case 'crate': {
          const result = crateCheck(chariot, race, barrier.ridden)
          if (result.passed) {
            race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'success' })
          }
          race.pendingVisualEffects.push({
            type: 'barrier-shake',
            chariotId: chariot.id,
            intensity: result.passed ? 0.3 : 0.6 + result.severity * 0.4,
          })
          break
        }
        case 'oil': {
          const prevLane = chariot.lane
          const result = oilSpillCheck(chariot, forceRandomLaneChange, race)
          const laneChanged = chariot.lane !== prevLane
          if (result.passed) {
            race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'success' })
          }
          // forcedlane and slow are pushed by oilSpillCheck when fail + forced lane change
          race.pendingVisualEffects.push({
            type: 'oil-swerve',
            chariotId: chariot.id,
            intensity: result.passed ? 0.2 : 0.5 + result.severity * 0.5,
            direction: laneChanged
              ? Math.sign(chariot.lane - prevLane)
              : Math.random() < 0.5 ? -1 : 1,
          })
          break
        }
        case 'spikes': {
          const result = spikesCheck(chariot, race)
          if (result.passed) {
            race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'success' })
          }
          race.pendingVisualEffects.push({
            type: 'barrier-shake',
            chariotId: chariot.id,
            intensity: result.passed ? 0.3 : 0.6 + result.severity * 0.4,
          })
          break
        }
      }
      barrier.ridden = true
    }
  }
}

function getAliveChariotsInSection(race: Race, sectionIndex: number): Chariot[] {
  return race.chariots.filter(
    (c) => !c.destroyed && c.section === sectionIndex
  )
}

/**
 * Movement phase: move chariots, decay penalties, check barriers,
 * handle section transitions, check race end.
 */
export function runTickMovement(race: Race): void {
  if (race.finished) return

  const previousPositions = new Map<string, number>()
  for (const c of race.chariots) {
    previousPositions.set(c.id, c.position)
  }

  // 1. Move (using effective speed; decay happens after)
  const sectionIndices = new Set(race.chariots.map((c) => c.section))
  for (const si of sectionIndices) {
    const inSection = getAliveChariotsInSection(race, si)
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      const inLane = inSection
        .filter((c) => c.lane === lane)
        .sort((a, b) => b.position - a.position) // front first
      const speeds: number[] = []
      for (let i = 0; i < inLane.length; i++) {
        const base = getEffectiveSpeed(inLane[i])
        speeds.push(
          i === 0 ? base : Math.min(base, speeds[i - 1])
        )
      }
      for (let i = 0; i < inLane.length; i++) {
        inLane[i].position += speeds[i]
      }
    }
  }

  // 2. Decay penalties
  for (const chariot of race.chariots) {
    decayPenalties(chariot)
  }

  // 3. Check barrier collisions (before effect decay so bull is still active)
  checkBarrierCollisions(race, previousPositions)

  // 4. Check powerup pickups
  checkPowerupPickups(race, previousPositions)

  // 5. Decay active effects (after barrier check so bull blocks barriers)
  for (const chariot of race.chariots) {
    decayActiveEffects(chariot)
  }

  // 6. Section transitions
  for (const chariot of race.chariots) {
    if (chariot.destroyed) continue
    while (
      chariot.section < race.sections.length &&
      chariot.position >= SECTION_LENGTH
    ) {
      chariot.previousSectionSpeed = chariot.sectionSpeed
      chariot.position -= SECTION_LENGTH
      chariot.section++
      if (chariot.section < race.sections.length) {
        chariot.sectionSpeed = rollSectionSpeed(chariot)
      }
    }
  }

  // 7. Check race end (chariot finished section 8, i.e. section index 7)
  const finishedChariots = race.chariots.filter(
    (c) => !c.destroyed && c.section >= SECTION_COUNT
  )
  for (const c of finishedChariots) {
    if (!race.finishOrder.includes(c)) {
      race.finishOrder.push(c)
    }
  }

  if (finishedChariots.length > 0) {
    if (!race.leaderReachedEnd) {
      race.leaderReachedEnd = true
      race.winner = race.finishOrder[0] ?? null
    }
    const allDone = race.chariots.every(
      (c) => c.destroyed || c.section >= SECTION_COUNT
    )
    if (allDone && !race.finished) {
      race.finished = true
    }
  }
}

export interface InitiativeAction {
  chariot: Chariot
  action: Action
  attackData?: ExecuteActionResult['attackData']
}

/**
 * Roll initiative and execute actions in order. Each chariot scans, evaluates,
 * and acts; the next chariot sees the updated state (per design doc).
 * @param deferAttacks When true (cinematic mode), attack resolution is deferred for visual playback.
 */
export function getInitiativeActions(
  race: Race,
  deferAttacks = false
): InitiativeAction[] {
  if (race.finished) return []

  const racingChariots = race.chariots.filter(
    (c) => !c.destroyed && c.section < SECTION_COUNT
  )
  const initiativeRolls = new Map<string, number>()
  for (const c of racingChariots) {
    initiativeRolls.set(
      c.id,
      c.stats.speed +
        Math.floor(Math.random() * (2 * INITIATIVE_RANDOM_RANGE + 1)) -
        INITIATIVE_RANDOM_RANGE
    )
  }
  racingChariots.sort(
    (a, b) => (initiativeRolls.get(b.id) ?? 0) - (initiativeRolls.get(a.id) ?? 0)
  )

  const result: InitiativeAction[] = []
  for (const chariot of racingChariots) {
    if (chariot.destroyed) continue
    const action = chooseAction(race, chariot)
    const isAttack = action === 'attack_left' || action === 'attack_right'
    const shouldDefer = isAttack && deferAttacks
    const execResult = executeSingleAction(race, chariot, action, shouldDefer)
    result.push({ chariot, action, attackData: execResult.attackData })
  }
  return result
}

export interface ExecuteActionResult {
  attackData?: {
    attackerId: string
    defenderId: string
    attackerWins: boolean
    attackerLane: number
    defenderLane: number
    margin: number
  }
}

/**
 * Execute a single action for a chariot.
 * If deferAttackResolution is true, attack results are returned but not applied.
 */
export function executeSingleAction(
  race: Race,
  chariot: Chariot,
  action: Action,
  deferAttackResolution = false
): ExecuteActionResult {
  switch (action) {
    case 'nothing':
      break
    case 'switch_left': {
      if (chariot.lane <= 0) break
      const targetLane = chariot.lane - 1
      const blocked = race.chariots.some(
        (c) =>
          !c.destroyed &&
          c.section === chariot.section &&
          c.lane === targetLane &&
          Math.abs(c.position - chariot.position) <= LANE_CHANGE_CLEARANCE
      )
      if (blocked) break
      const result = laneChangeCheck(chariot, race)
      if (result.switched) {
        chariot.lane = targetLane
        if (result.outcome === 'clean') {
          race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'lane' })
        }
      } else {
        // forcedlane + slow pushed by laneChangeCheck
        race.pendingVisualEffects.push({
          type: 'failed-lane-change',
          chariotId: chariot.id,
          intensity: 1,
          direction: -1, // trying to go left (up on screen)
        })
      }
      break
    }
    case 'switch_right': {
      if (chariot.lane >= LANE_COUNT - 1) break
      const targetLane = chariot.lane + 1
      const blocked = race.chariots.some(
        (c) =>
          !c.destroyed &&
          c.section === chariot.section &&
          c.lane === targetLane &&
          Math.abs(c.position - chariot.position) <= LANE_CHANGE_CLEARANCE
      )
      if (blocked) break
      const result = laneChangeCheck(chariot, race)
      if (result.switched) {
        chariot.lane = targetLane
        if (result.outcome === 'clean') {
          race.pendingChariotIcons.push({ chariotId: chariot.id, iconType: 'lane' })
        }
      } else {
        // forcedlane + slow pushed by laneChangeCheck
        race.pendingVisualEffects.push({
          type: 'failed-lane-change',
          chariotId: chariot.id,
          intensity: 1,
          direction: 1, // trying to go right (down on screen)
        })
      }
      break
    }
    case 'attack_left': {
      if (chariot.lane <= 0) break
      const targetLane = chariot.lane - 1
      const target = race.chariots.find(
        (c) =>
          !c.destroyed &&
          c.section === chariot.section &&
          c.lane === targetLane &&
          Math.abs(c.position - chariot.position) <= ATTACK_RANGE
      )
      if (!target) break
      const result = attackCheck(chariot, target)
      const attackerLane = chariot.lane
      const defenderLane = target.lane
      if (!deferAttackResolution) {
        applyAttackResult(chariot, target, result, race)
      }
      return {
        attackData: {
          attackerId: chariot.id,
          defenderId: target.id,
          attackerWins: result.attackerWins,
          attackerLane,
          defenderLane,
          margin: result.margin,
        },
      }
    }
    case 'attack_right': {
      if (chariot.lane >= LANE_COUNT - 1) break
      const targetLane = chariot.lane + 1
      const target = race.chariots.find(
        (c) =>
          !c.destroyed &&
          c.section === chariot.section &&
          c.lane === targetLane &&
          Math.abs(c.position - chariot.position) <= ATTACK_RANGE
      )
      if (!target) break
      const result = attackCheck(chariot, target)
      const attackerLane = chariot.lane
      const defenderLane = target.lane
      if (!deferAttackResolution) {
        applyAttackResult(chariot, target, result, race)
      }
      return {
        attackData: {
          attackerId: chariot.id,
          defenderId: target.id,
          attackerWins: result.attackerWins,
          attackerLane,
          defenderLane,
          margin: result.margin,
        },
      }
    }
  }
  return {}
}

/**
 * Apply a deferred attack result (swap lanes, penalties, damage).
 */
export function applyDeferredAttackResult(
  race: Race,
  attackData: {
    attackerId: string
    defenderId: string
    attackerWins: boolean
    attackerLane: number
    defenderLane: number
    margin: number
  }
): void {
  const attacker = race.chariots.find((c) => c.id === attackData.attackerId)
  const defender = race.chariots.find((c) => c.id === attackData.defenderId)
  if (!attacker || !defender) return

  applyAttackResult(attacker, defender, {
    attackerWins: attackData.attackerWins,
    margin: attackData.margin,
  }, race)
}

export function runTick(race: Race): void {
  runTickMovement(race)
  getInitiativeActions(race) // executes in initiative order
  race.currentTick++
}
