/**
 * Post-race winner announcement overlay.
 */

import type { Chariot } from '../game/types'

export interface WinnerScreenProps {
  winner: Chariot | null
  finishOrder: Chariot[]
}

export function WinnerScreen({ winner, finishOrder }: WinnerScreenProps) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(42, 24, 16, 0.95)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
    >
      <h1
        style={{
          fontFamily: 'ArcadeClassic, monospace',
          fontSize: 28,
          color: '#d4a84b',
          margin: 0,
          marginBottom: 8,
        }}
      >
        RACE FINISHED
      </h1>
      {winner ? (
        <div
          style={{
            fontSize: 36,
            color: {
              blue: '#2563eb',
              red: '#dc2626',
              green: '#16a34a',
              purple: '#9333ea',
              grey: '#6b7280',
              black: '#1f2937',
            }[winner.color] ?? '#d4a84b',
            textTransform: 'capitalize',
            marginBottom: 24,
          }}
        >
          {winner.color} WINS!
        </div>
      ) : (
        <div style={{ fontSize: 18, color: '#a67c3d', marginBottom: 24 }}>
          No survivors
        </div>
      )}
      <div
        style={{
          fontSize: 16,
          color: '#a67c3d',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          alignItems: 'center',
        }}
      >
        {finishOrder.map((c, i) => (
          <span key={c.id} style={{ textTransform: 'capitalize' }}>
            {i + 1}. {c.color}
          </span>
        ))}
      </div>
    </div>
  )
}
