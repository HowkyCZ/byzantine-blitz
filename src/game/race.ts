/**
 * Race state machine: init, tick, section transitions, race end.
 */

import type { Chariot, Race } from './types'
import { createChariots } from './chariot'
import { generateSections } from './section'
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

export function createRace(): Race {
  const chariots = createChariots()
  const sections = generateSections(SECTION_COUNT)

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
    currentTick: 0,
    finished: false,
    winner: null,
    finishOrder: [],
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

      switch (barrier.type) {
        case 'crate':
          crateCheck(chariot)
          break
        case 'oil':
          oilSpillCheck(chariot, forceRandomLaneChange)
          break
        case 'spikes':
          spikesCheck(chariot)
          break
      }
    }
  }
}

function getAliveChariotsInSection(race: Race, sectionIndex: number): Chariot[] {
  return race.chariots.filter(
    (c) => !c.destroyed && c.section === sectionIndex
  )
}

function tick(race: Race): void {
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

  // 3. Check barrier collisions
  checkBarrierCollisions(race, previousPositions)

  // 4. Section transitions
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

  // 5. Check race end (chariot finished section 8, i.e. section index 7)
  const finishedChariots = race.chariots.filter(
    (c) => !c.destroyed && c.section >= SECTION_COUNT
  )
  for (const c of finishedChariots) {
    if (!race.finishOrder.includes(c)) {
      race.finishOrder.push(c)
    }
  }

  const allFinished =
    race.chariots.every((c) => c.destroyed || c.section >= SECTION_COUNT)
  if (allFinished) {
    race.finished = true
    race.winner = race.finishOrder[0] ?? null
  }

  // 6. Initiative order: scan and act (only for chariots still racing)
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

  for (const chariot of racingChariots) {
    if (chariot.destroyed) continue
    const action = chooseAction(race, chariot)
    executeAction(race, chariot, action)
  }

  race.currentTick++
}

function executeAction(
  race: Race,
  chariot: Chariot,
  action: import('./types').Action
): void {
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
      const result = laneChangeCheck(chariot)
      if (result.switched) {
        chariot.lane = targetLane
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
      const result = laneChangeCheck(chariot)
      if (result.switched) {
        chariot.lane = targetLane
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
      applyAttackResult(chariot, target, result)
      break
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
      applyAttackResult(chariot, target, result)
      break
    }
  }
}

export function runTick(race: Race): void {
  tick(race)
}
