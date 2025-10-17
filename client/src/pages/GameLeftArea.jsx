import React, { useMemo } from 'react'
import '../game-left.css'

export default function GameLeftArea({ ctx }) {
  const { player, room, round, maxRounds, hints, questionText, playerChoices, correctDoor, setScreen, endRound, timeLeft } = ctx

  const myChoice = useMemo(() => {
    if (!player) return null
    return playerChoices[player.id] || null
  }, [player, playerChoices])

  const selectable = player?.isAlive && room?.gameState === 'playing' && correctDoor == null
  const showResultButton = room?.gameState === 'result' && correctDoor != null

  const currentModeLabel = useMemo(() => {
    const m = room?.gameMode || 'dead_or_alive'
    const map = { 
      dead_or_alive: 'Dead or Alive',
      red_light_green_light: 'Red Light Green Light'
    }
    return map[m] || m
  }, [room?.gameMode])

  const cardInfo = useMemo(() => {
    const gm = room?.gameMode || 'dead_or_alive'
    const map = { 
      dead_or_alive: { label: '3♣', suitClass: 'suit-black' },
      red_light_green_light: { label: '1♠', suitClass: 'suit-red' }
    }
    return map[gm] || { label: '?', suitClass: 'suit-black' }
  }, [room?.gameMode])

  const pickDoor = (doorNumber) => {
    // Chỉ cho phép click khi còn thời gian và người chơi đang sống
    const canPick = player?.isAlive && room?.gameState === 'playing' && correctDoor == null
    if (!canPick) return
    ctx.selectDoor(doorNumber)
  }

  const doorClass = (doorNumber) => {
    let cls = 'door'
    if (myChoice === doorNumber) cls += ' selected'
    if (correctDoor != null) {
      if (doorNumber === correctDoor) {
        cls += ' correct'
        if (myChoice === doorNumber) {
          cls += ' you-survive'
        } else {
          // Nếu người chơi chọn sai, nhấn mạnh viền 2px xanh cho đáp án đúng
          cls += ' correct-emphasis'
        }
      } else if (myChoice === doorNumber) {
        // Ô người chơi đã chọn sai: nền đỏ
        cls += ' wrong you-dead'
      }
    }
    return cls
  }

  const aliveCount = (room?.players || []).filter(p => p.isAlive).length
  const isPlayingRound = room?.gameState === 'playing' && correctDoor == null
  const isCritical = isPlayingRound && (timeLeft ?? 0) <= 3
  const countdownWidth = isPlayingRound ? Math.max(0, Math.min(100, ((timeLeft ?? 0) / 10) * 100)) : 0

  return (
    <div className="left-area game-left">
      <div className="game-header panel">
        <div className="header-top">
          <div className={`card-badge ${cardInfo.suitClass}`}>
            <div className="card-rank">{cardInfo.label.replace(/[^0-9A-Z]/gi, '').replace('3', '3')}</div>
            <div className="card-suit">{cardInfo.label.replace(/[0-9A-Z]/gi, '') || '♣'}</div>
          </div>
          <h2 className="mode-title">{currentModeLabel}</h2>
        </div>
        <div className="meta-panels">
          <div className="round-panel">
            <div className="meta-title">Vòng</div>
            <div className="meta-value">{round}/{maxRounds}</div>
          </div>
          <div className={`timer-panel ${isCritical ? 'critical-time' : ''}`}>
            <div className="meta-title">Thời gian</div>
            <div className="countdown">
              <div className="countdown-bar" style={{ width: `${countdownWidth}%` }} />
            </div>
            <div className="countdown-text">{isPlayingRound ? `Còn ${timeLeft ?? 0}s` : '—'}</div>
          </div>
        </div>
        <div className="game-controls">
          <button className="btn btn-secondary btn-small" onClick={() => setScreen('waiting')}>Về phòng chờ</button>
          {showResultButton && (
            <button className="btn btn-primary btn-small" onClick={() => setScreen('result')}>Xem kết quả</button>
          )}
          {player?.isHost && (
            <button className="btn btn-danger btn-small" onClick={endRound} disabled={correctDoor != null}>Kết thúc vòng</button>
          )}
        </div>
      </div>
      <div className="game-main">
        <div className="question-area">
          <h3>{questionText || 'Chọn cửa để sống sót!'}</h3>
        </div>
        <div className={`doors-container ${room?.gameState === 'playing' ? 'playing' : 'show-result'} ${(!player?.isAlive && room?.gameState === 'playing') ? 'disabled' : ''}`}>
          <div className={doorClass(1)} data-door="1" onClick={() => pickDoor(1)}>
            <div className="door-hint">{hints[1] || ''}</div>
          </div>
          <div className={doorClass(2)} data-door="2" onClick={() => pickDoor(2)}>
            <div className="door-hint">{hints[2] || ''}</div>
          </div>
          <div className={doorClass(3)} data-door="3" onClick={() => pickDoor(3)}>
            <div className="door-hint">{hints[3] || ''}</div>
          </div>
        </div>

        {!player?.isAlive && (
          <div className="spectator-view" id="spectator-view">
            <h4>Bạn đã chết - Chế độ quan sát (Vòng {round}, {aliveCount} người còn sống)</h4>
            <p>Bạn không thể chọn cửa, hãy theo dõi lựa chọn của mọi người bên dưới.</p>
          </div>
        )}

        <div id="spectator-choices" className="spectator-choices">
          <h4>Lựa chọn của người chơi</h4>
          {(room?.players || []).map(p => {
            const choiceNum = playerChoices[p.id]
            const choiceText = choiceNum != null ? (hints[choiceNum] || `Cửa ${choiceNum}`) : '-'
            return (
              <div key={p.id} className={`spectator-choice ${choiceNum != null ? 'choice-' + choiceNum : 'choice-none'}`}>
                <div className="player-name">{p.name}</div>
                <div className="player-choice">{choiceText}</div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}