/**
 * Sprite loading and frame selection for chariots and background tiles.
 */

import type { ChariotColor } from '../game/types'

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

export interface SpriteCache {
  chariotFrames: Map<string, HTMLImageElement>
  backgroundTiles: [HTMLImageElement, HTMLImageElement]
  loaded: boolean
}

const cache: SpriteCache = {
  chariotFrames: new Map(),
  backgroundTiles: [new Image(), new Image()],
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

  promises.push(
    new Promise<void>((resolve, reject) => {
      cache.backgroundTiles[0].onload = () => resolve()
      cache.backgroundTiles[0].onerror = () =>
        reject(new Error('Failed to load BackgroundTile1'))
      cache.backgroundTiles[0].src = '/assets/BackgroundTile1.png'
    })
  )
  promises.push(
    new Promise<void>((resolve, reject) => {
      cache.backgroundTiles[1].onload = () => resolve()
      cache.backgroundTiles[1].onerror = () =>
        reject(new Error('Failed to load BackgroundTile2'))
      cache.backgroundTiles[1].src = '/assets/BackgroundTile2.png'
    })
  )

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

export function getBackgroundTile(index: 0 | 1): HTMLImageElement {
  return cache.backgroundTiles[index]
}

export function isSpritesLoaded(): boolean {
  return cache.loaded
}
