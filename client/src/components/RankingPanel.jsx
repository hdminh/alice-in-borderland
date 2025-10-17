import React, { useMemo } from 'react'
import '../styles/ranking.css';

// stats: { [normalizedName]: { name, aliveRounds, deaths, correctChoices, totalChoices } }
export default function RankingPanel({ room, stats = {}, expandHeight = 300 }) {
  const rows = useMemo(() => {
    const normalize = (n) => (n || '').trim().toLowerCase()
    const players = (room?.players || []).filter(p => (p.name || '').trim().length > 0)

    // Map by normalized name from stats
    const byName = {}
    Object.entries(stats).forEach(([key, s]) => {
      const displayName = (s.name || key)
      const norm = normalize(displayName)
      if (!norm) return // loại bỏ entries không có tên
      byName[norm] = {
        id: norm,
        name: displayName,
        points: s.correctChoices || 0,
        aliveRounds: s.aliveRounds || 0,
        correctChoices: s.correctChoices || 0,
        totalChoices: s.totalChoices || 0,
        deaths: s.deaths || 0,
        isAlive: !!players.find(p => normalize(p.name) === norm)?.isAlive,
      }
    })

    // Ensure all current room players appear with initial 0 points
    for (const p of players) {
      const norm = normalize(p.name)
      if (!byName[norm]) {
        byName[norm] = {
          id: norm,
          name: p.name,
          points: 0,
          aliveRounds: 0,
          correctChoices: 0,
          totalChoices: 0,
          deaths: 0,
          isAlive: !!p.isAlive,
        }
      } else {
        // prefer latest casing from room and sync alive state
        byName[norm].name = p.name || byName[norm].name
        byName[norm].isAlive = !!p.isAlive
      }
    }

    const arr = Object.values(byName)
    // Ranking by: points desc, name asc
    arr.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points
      return (a.name || '').localeCompare(b.name || '')
    })
    return arr
  }, [stats, room])

  return (
    <div className="ranking-panel" style={{ height: expandHeight }}>
      <div className="ranking-header">
        <h4>
          Bảng xếp hạng <span className="room-code-title">#{room?.roomCode || '----'}</span>
        </h4>
      </div>
      <div className="ranking-table">
        <div className="ranking-row ranking-row-header">
          <div className="col col-name">Người chơi</div>
          <div className="col col-points">Điểm</div>
        </div>
        {rows.map((r) => (
          <div key={r.id} className={`ranking-row`}>
            <div className="col col-name">{r.name}</div>
            <div className="col col-points">{r.points}</div>
          </div>
        ))}
      </div>
    </div>
  )
}