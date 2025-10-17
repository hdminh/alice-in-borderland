import React, { useMemo } from 'react'

export default function ResultLeftArea({ ctx }) {
  const { endMessage, survivors, gameStartTime, gameEndTime, playerStats } = ctx

  const onBackToWaiting = () => {
    // yêu cầu server reset room về trạng thái waiting để room list hiển thị lại
    ctx.socket?.emit('returnToWaiting')
    // chuyển UI về phòng chờ
    ctx.setScreen?.('waiting')
  }

  const winnerName = useMemo(() => {
    const list = Array.isArray(survivors) ? survivors : []
    if (list.length === 0) return null
    // Nếu có nhiều người sống sót, coi như đồng chiến thắng: hiển thị tên đầu tiên + số lượng
    if (list.length === 1) return list[0].name || '—'
    return `${list[0].name || '—'} và ${list.length - 1} người khác`
  }, [survivors])

  const completionTime = useMemo(() => {
    if (!gameStartTime || !gameEndTime) return null
    const ms = Math.max(0, gameEndTime - gameStartTime)
    const totalSec = Math.floor(ms / 1000)
    const m = Math.floor(totalSec / 60)
    const s = totalSec % 60
    return `${m}m ${s}s`
  }, [gameStartTime, gameEndTime])

  const detailedScores = useMemo(() => {
    // Map survivors to stats if available
    const list = Array.isArray(survivors) ? survivors : []
    return list.map((p) => {
      const key = (p.name || '').trim().toLowerCase()
      const st = (playerStats || {})[key] || { aliveRounds: 0, deaths: 0, correctChoices: 0, totalChoices: 0 }
      const accuracy = st.totalChoices > 0 ? Math.round((st.correctChoices / st.totalChoices) * 100) : 0
      return {
        id: p.id,
        name: p.name || '—',
        points: st.correctChoices || 0,
        aliveRounds: st.aliveRounds || 0,
        deaths: st.deaths || 0,
        totalChoices: st.totalChoices || 0,
        accuracy
      }
    })
  }, [survivors, playerStats])

  const specialAchievements = useMemo(() => {
    const ach = []
    const stats = playerStats || {}
    const entries = Object.values(stats)
    if (entries.length) {
      const maxCorrect = Math.max(...entries.map(e => e.correctChoices || 0))
      const maxAliveRounds = Math.max(...entries.map(e => e.aliveRounds || 0))
      const minDeaths = Math.min(...entries.map(e => e.deaths || 0))
      const topScorers = entries.filter(e => (e.correctChoices || 0) === maxCorrect).map(e => e.name)
      const ironMen = entries.filter(e => (e.aliveRounds || 0) === maxAliveRounds).map(e => e.name)
      const survivorsZeroDeath = entries.filter(e => (e.deaths || 0) === minDeaths).map(e => e.name)
      if (maxCorrect > 0) ach.push({ title: 'Điểm số cao nhất', desc: `${topScorers.join(', ')} (${maxCorrect} điểm)` })
      if (maxAliveRounds > 0) ach.push({ title: 'Sống dai nhất', desc: `${ironMen.join(', ')} (${maxAliveRounds} vòng sống)` })
      ach.push({ title: 'Ít chết nhất', desc: `${survivorsZeroDeath.join(', ')} (${minDeaths} lần chết)` })
    }
    return ach
  }, [playerStats])

  const hasWinner = !!winnerName

  return (
    <div className="left-area result-left">
      {/* Center winner banner */}
      <div className="winner-banner">
        <h1 className={`winner-title ${hasWinner ? 'has-winner' : 'no-winner'}`}>
          {hasWinner ? winnerName : 'Không có người chiến thắng'}
        </h1>
        {endMessage ? <p className="result-message center">{endMessage}</p> : null}
      </div>

      {/* Meta details */}
      <div className="result-meta-card">
        <div className="meta-row">
          <div className="meta-item">
            <div className="meta-label">Thời gian hoàn thành</div>
            <div className="meta-value">{completionTime ?? '—'}</div>
          </div>
        </div>
      </div>

      {/* Detailed scores */}
      <div className="result-details-card">
        <div className="card-header">
          <h4>Điểm số chi tiết</h4>
        </div>
        {detailedScores.length === 0 ? (
          <div className="empty-row">Không có dữ liệu điểm số</div>
        ) : (
          <div className="details-table">
            <div className="details-row details-header">
              <div className="col col-name">Tên</div>
              <div className="col col-points">Điểm</div>
              <div className="col col-accuracy">Độ chính xác</div>
              <div className="col col-alive">Vòng sống</div>
              <div className="col col-deaths">Số lần chết</div>
            </div>
            {detailedScores.map((r) => (
              <div className="details-row" key={r.id}>
                <div className="col col-name">{r.name}</div>
                <div className="col col-points">{r.points}</div>
                <div className="col col-accuracy">{r.accuracy}%</div>
                <div className="col col-alive">{r.aliveRounds}</div>
                <div className="col col-deaths">{r.deaths}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Achievements */}
      <div className="result-achievements-card">
        <div className="card-header">
          <h4>Các thành tích đặc biệt</h4>
        </div>
        {specialAchievements.length === 0 ? (
          <div className="empty-row">Chưa có thành tích đặc biệt</div>
        ) : (
          <div className="achievements-grid">
            {specialAchievements.map((a, idx) => (
              <div className="achievement-item" key={idx}>
                <div className="ach-title">{a.title}</div>
                <div className="ach-desc">{a.desc}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="result-actions">
        <button className="btn btn-secondary" onClick={onBackToWaiting}>Quay lại phòng chờ</button>
      </div>
    </div>
  )
}