import React from 'react'
import RoomInfoPanel from '../components/RoomInfoPanel.jsx'

export default function WaitingLeftArea({ ctx }) {
  const { room, player, startGame, leaveRoom, lastError } = ctx

  const copyCode = async () => {
    const code = room?.roomCode
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      alert('Đã copy mã phòng: ' + code)
    } catch {
      window.confirm('Copy thất bại. Mã phòng: ' + code + '\nBấm OK để đóng.')
    }
  }

  const canStart = room && player && player.isHost && room.gameState === 'waiting'

  const onStartGame = () => {
    startGame()
  }

  const onLeave = () => {
    leaveRoom()
    // Redirect ngay lập tức về trang chính để UX tốt hơn
    ctx.setRoom(null)
    ctx.setScreen('home')
  }

  // Chuẩn bị 20 ô hiển thị người chơi (host luôn ở vị trí số 1)
  const players = (room?.players || [])
  const orderedPlayers = [...players].sort((a, b) => {
    if (a.isHost && !b.isHost) return -1
    if (!a.isHost && b.isHost) return 1
    return 0
  })
  const slots = Array.from({ length: 20 }, (_, i) => orderedPlayers[i] || null)

  const currentModeLabel = (() => {
    const m = room?.gameMode || 'dead_or_alive'
    const map = { 
      dead_or_alive: 'Dead or Alive',
      red_light_green_light: 'Red Light Green Light'
    }
    return map[m] || m
  })()

  const onChangeMode = (mode) => {
    if (!player?.isHost) return
    ctx.updateGameMode?.(mode)
  }

  return (
    <div className="left-area waiting-left">
      {/* Di chuyển RoomInfoPanel sang trái của phòng chờ */}
      <div style={{ marginBottom: 16 }}>
        <RoomInfoPanel room={room} lastError={lastError} title={"Phòng chờ"} showCopy={true} player={player} onChangeMode={onChangeMode} />
      </div>

      {/* Tiêu đề đã được chuyển lên RoomInfoPanel */}
      {/* <div className="left-title"><h2>Phòng chờ</h2></div> */}

      <div className="players-grid">
        {slots.map((p, idx) => (
          p ? (
            <div key={p.id} className={`player-slot filled ${p.id === player?.id ? 'me' : ''}`}>
              <div className="player-name-highlight">{p.name}{p.disconnected ? ' (mất kết nối)' : ''}</div>
              <div className={`player-role ${p.isHost ? 'role-host' : 'role-player'}`}>{p.isHost ? 'Chủ phòng' : 'Người chơi'}</div>
            </div>
          ) : (
            <div key={`empty-${idx}`} className="player-slot empty">
              <div className="empty-icon">+</div>
              <div className="slot-number">{idx + 1}</div>
            </div>
          )
        ))}
      </div>

      <div className="room-controls" style={{ marginTop: 16 }}>
        <button className="btn btn-secondary" onClick={onLeave} disabled={!room}>Rời phòng</button>
        <button className="btn btn-danger" onClick={onStartGame} disabled={!canStart}>
          {player?.isHost ? 'Bắt đầu trò chơi' : 'Chờ chủ phòng bắt đầu trò chơi...'}
        </button>
      </div>
    </div>
  )
}

// Xóa các khai báo thừa ở cuối file (đã di chuyển lên trong component)