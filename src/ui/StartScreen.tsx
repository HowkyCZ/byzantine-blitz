/**
 * Pre-race start screen: chariot lineup, stats, START button.
 */

import type { Chariot } from '../game/types'

export interface StartScreenProps {
  chariots: Chariot[]
  onStart: () => void
}

export function StartScreen({ chariots, onStart }: StartScreenProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 24,
        padding: 32,
        maxWidth: 800,
      }}
    >
      <h1
        style={{
          fontFamily: 'ArcadeClassic, monospace',
          fontSize: 32,
          color: '#d4a84b',
          margin: 0,
          textShadow: '2px 2px 0 #5c3d1e',
        }}
      >
        BYZANTINE BLITZ
      </h1>
      <p
        style={{
          fontFamily: 'ArcadeClassic, monospace',
          fontSize: 14,
          color: '#a67c3d',
          margin: 0,
        }}
      >
        6 chariots · 8 sections · Base 10 + 80 random stats
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 16,
          width: '100%',
        }}
      >
        {chariots.map((c) => (
          <div
            key={c.id}
            style={{
              background: '#3d2914',
              border: '2px solid #8b6914',
              borderRadius: 4,
              padding: 12,
              color: '#d4a84b',
            }}
          >
            <div
              style={{
                fontSize: 16,
                fontWeight: 'bold',
                textTransform: 'capitalize',
                marginBottom: 8,
                color: {
                  blue: '#2563eb',
                  red: '#dc2626',
                  green: '#16a34a',
                  purple: '#9333ea',
                  grey: '#6b7280',
                  black: '#1f2937',
                }[c.color] ?? '#d4a84b',
              }}
            >
              {c.color}
            </div>
            <div
              style={{
                fontSize: 11,
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 4,
              }}
            >
              <span>Spd: {c.stats.speed}</span>
              <span>Mnv: {c.stats.maneuver}</span>
              <span>Rfx: {c.stats.reflexes}</span>
              <span>Wgt: {c.stats.weight}</span>
              <span>Atk: {c.stats.attack}</span>
              <span>Tac: {c.stats.tactics}</span>
            </div>
          </div>
        ))}
      </div>
      <button
        onClick={onStart}
        style={{
          fontFamily: 'ArcadeClassic, monospace',
          fontSize: 24,
          padding: '16px 48px',
          background: '#5c3d1e',
          color: '#d4a84b',
          border: '3px solid #8b6914',
          borderRadius: 4,
          cursor: 'pointer',
          boxShadow: '4px 4px 0 #2a1810',
        }}
      >
        START
      </button>
    </div>
  )
}
