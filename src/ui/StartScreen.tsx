/**
 * Pre-race start screen: title, track with chariots, START button.
 * Layout matches reference: title top, track middle, button bottom.
 */

import type { Race } from '../game/types'
import { RaceCanvas } from '../renderer/RaceCanvas'

export interface StartScreenProps {
  onStart: () => void
  race: Race
}

export function StartScreen({ onStart, race }: StartScreenProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        height: '100%',
        padding: '16px 24px',
      }}
    >
      <h1
        style={{
          fontFamily: 'ArcadeClassic, monospace',
          fontSize: 36,
          color: '#e8d4b8',
          margin: 0,
          marginBottom: 8,
          textShadow: '2px 2px 0 #5c3d1e',
        }}
      >
        BYZANTINE BLITZ
      </h1>
      <div
        style={{
          flex: 1,
          width: '100%',
          minHeight: 0,
          background: '#3d2914',
          border: '3px solid #8b6914',
          borderRadius: 4,
          overflow: 'hidden',
        }}
      >
        <RaceCanvas race={race} running={false} onTick={() => {}} />
      </div>
      <button
        onClick={onStart}
        style={{
          fontFamily: 'ArcadeClassic, monospace',
          fontSize: 24,
          padding: '16px 48px',
          marginTop: 16,
          background: '#A1775E',
          color: '#e8d4b8',
          border: '3px solid #8b6914',
          borderRadius: 4,
          cursor: 'pointer',
          boxShadow: '4px 4px 0 #5c3d1e',
        }}
      >
        START
      </button>
    </div>
  )
}
