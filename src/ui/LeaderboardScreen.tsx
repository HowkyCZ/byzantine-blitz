/**
 * Leaderboard: scrollable table of all chariots.
 */

import { useMemo } from 'react'
import type { GameSave, ChariotDefinition, ChariotStats, ChariotArchetype } from '../game/types'

const STAT_NAMES: (keyof ChariotStats)[] = [
  'speed',
  'maneuver',
  'reflexes',
  'weight',
  'attack',
  'tactics',
]

const ARCHETYPE_LABELS: Record<ChariotArchetype, string> = {
  double_down: 'Double Down',
  jack_of_all: 'Jack of All Trades',
  random: 'Random',
  copycat: 'Copycat',
  glass_cannon: 'Glass Cannon',
  tank: 'Tank',
  tactician: 'Tactician',
  brawler: 'Brawler',
}

const TOP_BAR_STYLE = {
  padding: '4px 10px',
  background: '#694635',
  border: '2px solid #d4a689',
  borderRadius: 4,
  fontFamily: '"ArcadeClassic", monospace',
  fontSize: 14,
  color: '#fff',
  WebkitFontSmoothing: 'none' as const,
  MozOsxFontSmoothing: 'unset' as const,
}

function getValue(def: ChariotDefinition): number {
  const statSum =
    def.stats.speed +
    def.stats.maneuver +
    def.stats.reflexes +
    def.stats.weight +
    def.stats.attack +
    def.stats.tactics
  return statSum + (def.unallocatedPoints ?? 0)
}

export interface LeaderboardScreenProps {
  save: GameSave
  onBack: () => void
}

export function LeaderboardScreen({ save, onBack }: LeaderboardScreenProps) {
  const sorted = useMemo(() => {
    return [...save.chariots].sort((a, b) => getValue(b) - getValue(a))
  }, [save.chariots])

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: '#694635',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 100,
      }}
    >
      <div
        style={{
          padding: '8px 24px',
          flexShrink: 0,
        }}
      >
        <button
          onClick={onBack}
          style={{
            ...TOP_BAR_STYLE,
            cursor: 'pointer',
          }}
        >
          Back
        </button>
      </div>
      <div
        style={{
          flex: 1,
          overflow: 'auto',
          padding: '0 24px 24px',
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: '"ArcadeClassic", monospace', fontSize: 12 }}>
          <thead>
            <tr style={{ color: '#d4a689', textAlign: 'left' }}>
              <th style={{ padding: '6px 8px' }}>Name</th>
              <th style={{ padding: '6px 8px' }}>Team</th>
              <th style={{ padding: '6px 8px' }}>Archetype</th>
              {STAT_NAMES.map((s) => (
                <th key={s} style={{ padding: '6px 8px' }}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </th>
              ))}
              <th style={{ padding: '6px 8px' }}>Value</th>
              <th style={{ padding: '6px 8px' }}>Games</th>
              <th style={{ padding: '6px 8px' }}>Wins</th>
              <th style={{ padding: '6px 8px' }}>Win %</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((def, i) => (
              <tr
                key={def.id}
                style={{
                  background: i % 2 === 1 ? 'rgba(212, 166, 137, 0.15)' : 'transparent',
                  color: '#fff',
                }}
              >
                <td style={{ padding: '6px 8px' }}>{def.name}</td>
                <td style={{ padding: '6px 8px', textTransform: 'capitalize' }}>{def.color}</td>
                <td style={{ padding: '6px 8px' }}>{ARCHETYPE_LABELS[def.archetype]}</td>
                {STAT_NAMES.map((s) => (
                  <td key={s} style={{ padding: '6px 8px' }}>
                    {def.stats[s]}
                  </td>
                ))}
                <td style={{ padding: '6px 8px' }}>{getValue(def)}</td>
                <td style={{ padding: '6px 8px' }}>{def.races}</td>
                <td style={{ padding: '6px 8px' }}>{def.wins}</td>
                <td style={{ padding: '6px 8px' }}>
                  {def.races > 0 ? (def.wins / def.races * 100).toFixed(1) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
