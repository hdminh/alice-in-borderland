import React, { useState } from 'react'
import RoomList from './RoomList.jsx'
import CreateRoomModal from '../components/popup/CreateRoomModal.jsx'

export default function Home({ ctx }) {
  const { createRoom, joinRoom, defaultPlayerName, lastError } = ctx

  const [name, setName] = useState(defaultPlayerName || '')
  const [roomType, setRoomType] = useState('public')
  const [createPassword, setCreatePassword] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  // const [joinPassword, setJoinPassword] = useState('') // ẩn để UI đơn giản
  const [gameMode, setGameMode] = useState('dead_or_alive')

  const onCreate = (e) => {
    e?.preventDefault?.()
    setShowCreateModal(true)
  }

  const confirmCreate = (e) => {
    e?.preventDefault?.()
    const playerName = (name || '').trim() || 'Player'
    const pwd = roomType === 'private' ? (createPassword || '') : null
    createRoom(playerName, roomType, pwd, gameMode)
    setShowCreateModal(false)
  }

  const onJoin = (e) => {
    e?.preventDefault?.()
    const playerName = (name || '').trim() || 'Player'
    const code = (joinCode || '').trim()
    if (!code) return alert('Nhập mã phòng để vào!')
    // const pwd = (joinPassword || '') || null
    joinRoom(playerName, code, null)
  }

  return (
    <div className="screen">
      <div className="room-header" style={{ flexDirection: 'column', alignItems: 'center' }}>
        <h1 className="game-title" style={{ margin: 0 }}>Alice in Borderland</h1>
        <h3 className="subtitle" style={{ margin: 0, opacity: 0.9 }}>Game Room</h3>
        {lastError && <div className="error-text" style={{ marginTop: 8 }}>{lastError}</div>}
      </div>

      <div className="home-content" style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 640, margin: '0 auto' }}>
        {/* Nhập tên */}
        <div className="room-form" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên của bạn" />
        </div>

        {/* Tham gia phòng + nút tạo phòng */}
        <form className="room-form" onSubmit={onJoin} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 10 }}>
          <input className="input-field" value={joinCode} onChange={(e)=>setJoinCode((e.target.value || '').toUpperCase())} placeholder="Nhập mã phòng" />
          <button className="btn btn-secondary" type="submit">Tham gia phòng</button>
          <button className="btn btn-primary btn-small" type="button" onClick={onCreate}>+ Tạo phòng mới</button>
        </form>
        
        {/* Danh sách phòng */}
        <div className="room-form">
          <h3 style={{ margin: 0 }}>Phòng đang hoạt động</h3>
          <div style={{ marginTop: 8 }}>
            <RoomList ctx={ctx} embedded={true} />
          </div>
        </div>
      </div>

      {/* Popup tạo phòng */}
      <CreateRoomModal
        visible={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onConfirm={confirmCreate}
        roomType={roomType}
        setRoomType={setRoomType}
        createPassword={createPassword}
        setCreatePassword={setCreatePassword}
        gameMode={gameMode}
        setGameMode={setGameMode}
      />
    </div>
  )
}