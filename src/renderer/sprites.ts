/**
 * Sprite loading and frame selection for chariots and background tiles.
 */

import type { ChariotColor, BarrierType, ChariotIconType, PowerupType } from '../game/types'
import { BACKGROUND_TILE_COUNT } from '../game/constants'

const COLOR_TO_BASE: Record<ChariotColor, number> = {
  blue: 1,
  red: 11,
  green: 21,
  purple: 31,
  grey: 41,
  black: 51,
}

const COLOR_TO_FOLDER: Record<ChariotColor, string> = {
  blue: 'blue',
  red: 'red',
  green: 'green',
  purple: 'purple',
  grey: 'grey',
  black: 'black',
}

const BARRIER_ASSETS: Array<{ type: BarrierType; ridden: boolean; url: string }> = [
  { type: 'crate', ridden: false, url: '/assets/barrier-crate.png' },
  { type: 'crate', ridden: true, url: '/assets/barrier-crate-rid.png' },
  { type: 'oil', ridden: false, url: '/assets/barrier-oil.png' },
  { type: 'oil', ridden: true, url: '/assets/barrier-oil-rid.png' },
  { type: 'spikes', ridden: false, url: '/assets/barrier-spikes.png' },
  { type: 'spikes', ridden: true, url: '/assets/barrier-spikes-rid.png' },
]


export interface SpriteCache {
  chariotFrames: Map<string, HTMLImageElement>
  backgroundTiles: HTMLImageElement[]
  barrierSprites: Map<string, HTMLImageElement>
  powerupSprites: Map<PowerupType, HTMLImageElement>
  cinematicOverlay: HTMLImageElement | null
  attackOverlay: HTMLImageElement | null
  dustCloud: HTMLImageElement | null
  tileOverlay: HTMLImageElement | null
  chariotIcons: Map<string, HTMLImageElement>
  loaded: boolean
}

const POWERUP_TYPES: PowerupType[] = ['heal', 'bull', 'speed', 'strike']

const cache: SpriteCache = {
  chariotFrames: new Map(),
  backgroundTiles: [],
  barrierSprites: new Map(),
  powerupSprites: new Map(),
  cinematicOverlay: null,
  attackOverlay: null,
  dustCloud: null,
  tileOverlay: null,
  chariotIcons: new Map(),
  loaded: false,
}

function getChariotFrameKey(color: ChariotColor, frameIndex: number): string {
  return `${color}-${frameIndex}`
}

export function loadSprites(): Promise<void> {
  if (cache.loaded) return Promise.resolve()

  const promises: Promise<void>[] = []

  for (const color of Object.keys(COLOR_TO_BASE) as ChariotColor[]) {
    const folder = COLOR_TO_FOLDER[color]
    for (let i = 0; i < 10; i++) {
      const fileNum = COLOR_TO_BASE[color] + i
      const url = `/assets/animationPngs/${folder}/${fileNum}.png`
      const img = new Image()
      const key = getChariotFrameKey(color, i)
      promises.push(
        new Promise((resolve, reject) => {
          img.onload = () => {
            cache.chariotFrames.set(key, img)
            resolve()
          }
          img.onerror = () => reject(new Error(`Failed to load ${url}`))
          img.src = url
        })
      )
    }
  }

  for (let i = 0; i < BACKGROUND_TILE_COUNT; i++) {
    const img = new Image()
    const idx = i
    promises.push(
      new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () =>
          reject(new Error(`Failed to load BackgroundTile${idx + 1}`))
        img.src = `/assets/BackgroundTile${idx + 1}.png`
      })
    )
    cache.backgroundTiles.push(img)
  }

  for (const { type, ridden, url } of BARRIER_ASSETS) {
    const img = new Image()
    const key = `${type}-${ridden ? 'rid' : 'active'}`
    promises.push(
      new Promise<void>((resolve, reject) => {
        img.onload = () => {
          cache.barrierSprites.set(key, img)
          resolve()
        }
        img.onerror = () => reject(new Error(`Failed to load ${url}`))
        img.src = url
      })
    )
  }

  for (const type of POWERUP_TYPES) {
    const img = new Image()
    promises.push(
      new Promise<void>((resolve) => {
        img.onload = () => {
          cache.powerupSprites.set(type, img)
          resolve()
        }
        img.onerror = () => resolve()
        img.src = `/assets/${type}.png`
      })
    )
  }

  const cinematicImg = new Image()
  promises.push(
    new Promise<void>((resolve) => {
      cinematicImg.onload = () => {
        cache.cinematicOverlay = cinematicImg
        resolve()
      }
      cinematicImg.onerror = () => {
        // Non-fatal: cinematic overlay is optional
        resolve()
      }
      cinematicImg.src = '/assets/cinematic-overlay.png'
    })
  )

  const attackOverlayImg = new Image()
  promises.push(
    new Promise<void>((resolve) => {
      attackOverlayImg.onload = () => {
        cache.attackOverlay = attackOverlayImg
        resolve()
      }
      attackOverlayImg.onerror = () => {
        // Non-fatal: attack overlay is optional
        resolve()
      }
      attackOverlayImg.src = '/assets/attack-overlay.png'
    })
  )

  const dustCloudImg = new Image()
  promises.push(
    new Promise<void>((resolve) => {
      dustCloudImg.onload = () => {
        cache.dustCloud = dustCloudImg
        resolve()
      }
      dustCloudImg.onerror = () => {
        // Non-fatal: dust cloud is optional
        resolve()
      }
      dustCloudImg.src = '/assets/dust-cloud.png'
    })
  )

  const tileOverlayImg = new Image()
  promises.push(
    new Promise<void>((resolve) => {
      tileOverlayImg.onload = () => {
        cache.tileOverlay = tileOverlayImg
        resolve()
      }
      tileOverlayImg.onerror = () => {
        resolve()
      }
      tileOverlayImg.src = '/assets/tile-overlay.png'
    })
  )

  const iconTypes: ChariotIconType[] = [
    'defend',
    'attack',
    'success',
    'lane',
    'forcedlane',
    'slow',
    'heal',
    'bull',
    'speed',
    'strike',
  ]
  for (const iconType of iconTypes) {
    const img = new Image()
    promises.push(
      new Promise<void>((resolve) => {
        img.onload = () => {
          cache.chariotIcons.set(iconType, img)
          resolve()
        }
        img.onerror = () => {
          resolve()
        }
        img.src = `/assets/${iconType}.png`
      })
    )
  }

  return Promise.all(promises).then(() => {
    cache.loaded = true
  })
}

export function getChariotFrame(
  color: ChariotColor,
  frameIndex: number
): HTMLImageElement | undefined {
  const key = getChariotFrameKey(color, frameIndex % 10)
  return cache.chariotFrames.get(key)
}

export function getBackgroundTile(index: number): HTMLImageElement {
  const i = Math.max(0, Math.min(index, cache.backgroundTiles.length - 1))
  return cache.backgroundTiles[i]
}

export function getBarrierSprite(
  type: BarrierType,
  ridden: boolean
): HTMLImageElement | undefined {
  const key = `${type}-${ridden ? 'rid' : 'active'}`
  return cache.barrierSprites.get(key)
}

export function getPowerupSprite(
  type: PowerupType
): HTMLImageElement | undefined {
  return cache.powerupSprites.get(type)
}

export function getCinematicOverlay(): HTMLImageElement | null {
  return cache.cinematicOverlay
}

export function getAttackOverlay(): HTMLImageElement | null {
  return cache.attackOverlay
}

export function getDustCloud(): HTMLImageElement | null {
  return cache.dustCloud
}

export function getTileOverlay(): HTMLImageElement | null {
  return cache.tileOverlay
}

export function getChariotIcon(
  iconType: ChariotIconType
): HTMLImageElement | undefined {
  return cache.chariotIcons.get(iconType)
}

export function isSpritesLoaded(): boolean {
  return cache.loaded
}
