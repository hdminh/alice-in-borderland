import React, { useEffect } from 'react'
import '../styles/room-list.css';

export default function RoomList({ ctx, embedded = false }) {
  const { roomsList, setRoomsList, setScreen, joinRoom, defaultPlayerName } = ctx

  useEffect(() => {
    // Fallback: lấy danh sách phòng từ API nếu socket chưa gửi
    (async () => {
      try {
        const res = await fetch('/api/rooms')
        if (res.ok) {
          const data = await res.json()
          if (Array.isArray(data)) setRoomsList(data)
        }
      } catch (e) {
        // ignore errors
      }
    })()
  }, [])

  const onJoinClick = (room) => {
    const name = defaultPlayerName || prompt('Tên của bạn?') || 'Player'
    let pwd = null
    if (room.isPrivate) {
      pwd = prompt('Mật khẩu phòng private?') || null
    }
    joinRoom(name, room.roomCode, pwd)
  }

  const StateBadge = ({ state }) => {
    const map = {
      waiting: { text: 'Đang chờ', className: 'state waiting' },
      playing: { text: 'Đang chơi', className: 'state playing' },
      result: { text: 'Kết quả', className: 'state result' },
    }
    const info = map[state] || { text: state, className: 'state unknown' }
    return <span className={info.className}>{info.text}</span>
  }

  const PrivacyBadge = ({ isPrivate }) => (
    <span className={`privacy ${isPrivate ? 'private' : 'public'}`}>{isPrivate ? '🔒 Private' : '🌐 Public'}</span>
  )

  const List = (
    <div className="room-list room-list-horizontal">
      {(roomsList || []).length === 0 && <div className="empty-room-hint">Chưa có phòng hoạt động</div>}
      {(roomsList || []).map((room) => {
        const hostName = room.players?.find(p => p.id === room.hostId)?.name
          || room.players?.find(p => p.isHost)?.name
          || null
        return (
          <div key={room.roomCode} className="room-card">
            <div className="room-card-header">
              <div className="room-card-title">
                <div className="room-code-title">#{room.roomCode}</div>
                <div className="room-host"><span className="host-name">{hostName ? `👑 ${hostName}` : '—'}</span></div>
                <div className="room-players">👥 {room.players?.length || 0}/20</div>
              </div>
              <div className="room-card-right">
                <StateBadge state={room.gameState} />
                <PrivacyBadge isPrivate={room.isPrivate} />
              </div>
            </div>
            <div className="room-card-actions">
              <button className="btn btn-primary btn-small" onClick={() => onJoinClick(room)} disabled={(room.players?.length || 0) >= 20}>Vào</button>
            </div>
          </div>
        )
      })}
    </div>
  )

  if (embedded) {
    return <div>{List}</div>
  }

  return (
    <div className="screen">
      <div className="room-header">
        <h2>Phòng đang hoạt động</h2>
        <button onClick={() => setScreen('waiting')}>Về phòng chờ</button>
      </div>
      {List}
    </div>
  )
}