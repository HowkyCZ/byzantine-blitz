/**
 * Post-race winner announcement overlay.
 */

import type { Chariot } from '../game/types'

export interface WinnerScreenProps {
  winner: Chariot | null
  finishOrder: Chariot[]
  onBackToMenu: () => void
}

export function WinnerScreen({ winner, finishOrder, onBackToMenu }: WinnerScreenProps) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(45, 35, 30, 0.95)',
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
          fontSize: 36,
          color: '#e8d4b8',
          margin: 0,
          marginBottom: 4,
          textShadow: '2px 2px 0 #5c3d1e',
        }}
      >
        RACE FINISHED
      </h1>
      {winner ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            marginBottom: 12,
          }}
        >
          <img
            src="/assets/success.png"
            alt=""
            style={{
              width: 36,
              height: 36,
              imageRendering: 'pixelated',
            }}
          />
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
              }[winner.color] ?? '#e8d4b8',
              textTransform: 'capitalize',
              textShadow:
                '1px 1px 0 #fff, -1px 1px 0 #fff, 1px -1px 0 #fff, -1px -1px 0 #fff, 0 1px 0 #fff, 0 -1px 0 #fff, 1px 0 0 #fff, -1px 0 0 #fff',
              marginLeft: 8,
              marginRight: -6,
            }}
          >
            {winner.color} WINS!
          </div>
          <img
            src="/assets/success.png"
            alt=""
            style={{
              width: 36,
              height: 36,
              imageRendering: 'pixelated',
            }}
          />
        </div>
      ) : (
        <div style={{ fontSize: 18, color: '#e8d4b8', marginBottom: 12 }}>
          No survivors
        </div>
      )}
      <div
        style={{
          fontSize: 16,
          color: '#e8d4b8',
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          alignItems: 'center',
        }}
      >
        {finishOrder.slice(1).map((c, i) => (
          <span key={c.id} style={{ textTransform: 'capitalize' }}>
            {i + 2}. {c.color}
          </span>
        ))}
      </div>
      <button
        onClick={onBackToMenu}
        style={{
          marginTop: 16,
          fontFamily: '"ArcadeClassic", monospace',
          fontSize: 24,
          padding: '14px 48px',
          background: '#694635',
          color: '#fff',
          border: '3px solid #d4a689',
          borderRadius: 4,
          cursor: 'pointer',
          boxShadow: '4px 4px 0 rgba(0,0,0,0.5)',
        }}
      >
        Back to Menu
      </button>
    </div>
  )
}
