/**
 * Game save persistence via localStorage.
 */

import type { GameSave } from './types'
import { createChariotPool } from './chariot'

const SAVE_KEY = 'byzantine-blitz-save'
const SAVE_VERSION = 4

function getDefaultSave(): GameSave {
  const pool = createChariotPool()
  const playerChariot = pool.find((c) => c.isPlayer)
  return {
    solidi: 0,
    chariots: pool,
    playerChariotId: playerChariot?.id ?? pool[0].id,
    saveVersion: SAVE_VERSION,
  }
}

export function loadSave(): GameSave {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return getDefaultSave()
    const parsed = JSON.parse(raw) as GameSave
    if (parsed.saveVersion !== SAVE_VERSION) return getDefaultSave()
    if (!parsed.chariots || !Array.isArray(parsed.chariots)) return getDefaultSave()
    return parsed
  } catch {
    return getDefaultSave()
  }
}

export function saveGame(save: GameSave): void {
  try {
    const toSave = { ...save, saveVersion: SAVE_VERSION }
    localStorage.setItem(SAVE_KEY, JSON.stringify(toSave))
  } catch {
    // Ignore storage errors (quota, private mode, etc.)
  }
}
