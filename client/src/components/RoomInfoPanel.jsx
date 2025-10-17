import React, { useState } from 'react'
import ChangeModeModal from '../components/popup/ChangeModeModal.jsx'
import '../styles/room-info-panel.css';

export default function RoomInfoPanel({ room, lastError, title = null, showCopy = false, player = null, onChangeMode = null }) {
  const [showModeModal, setShowModeModal] = useState(false)
  const [selectedMode, setSelectedMode] = useState(room?.gameMode || 'dead_or_alive')

  const isHost = !!(player?.isHost) && room?.gameState === 'waiting'
  const playerCount = room?.players?.length || 0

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

  const currentModeLabel = (() => {
    const gm = room?.gameMode || 'dead_or_alive'
    const map = {
      dead_or_alive: 'Dead or Alive',
      red_light_green_light: 'Red Light Green Light'
    }
    return map[gm] || gm
  })()

  const cardInfo = (() => {
    const gm = room?.gameMode || 'dead_or_alive'
    const map = {
      dead_or_alive: { label: '3♣', suitClass: 'suit-black' },
      red_light_green_light: { label: '1♠', suitClass: 'suit-red' }
    }
    return map[gm] || { label: '?', suitClass: 'suit-black' }
  })()

  const openChangeMode = () => {
    if (!isHost) return
    setSelectedMode(room?.gameMode || 'dead_or_alive')
    setShowModeModal(true)
  }

  const confirmChangeMode = () => {
    if (!isHost || !onChangeMode) {
      setShowModeModal(false)
      return
    }
    onChangeMode(selectedMode)
    setShowModeModal(false)
  }

  return (
    <div className="room-info-panel">
      <div className="room-header header-split">
        <div className="header-left" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 8, alignItems: 'center' }}>
          {/* Lá bài tương ứng với chế độ chơi */}
          <div className={`card-badge ${cardInfo.suitClass}`} aria-label={`card ${cardInfo.label}`} title={`Chế độ: ${currentModeLabel}`}>
            <div className="card-rank">{cardInfo.label.replace(/[^0-9A-Z]/gi, '').replace('3', '3')}</div>
            <div className="card-suit">{cardInfo.label.replace(/[0-9A-Z]/gi, '') || '♣'}</div>
          </div>
          <div>
            {title && <h2>{title}</h2>}
            <div className="mode-box">
              <div className="mode-row">
                <span className="mode-name">{currentModeLabel}</span>
                <button className="btn btn-secondary btn-small" onClick={openChangeMode} disabled={!isHost}>Đổi</button>
              </div>
            </div>
          </div>
        </div>

        <div className="header-right">
          <div className="room-code-display">
            <button
              className="current-room-code code-button"
              onClick={copyCode}
              disabled={!room?.roomCode}
              aria-label="nhấn để copy"
              title="nhấn để copy"
            >
              #{room?.roomCode || '----'}
            </button>
            <span className={`privacy-badge ${room?.isPrivate ? 'private' : 'public'}`}>{room?.isPrivate ? '🔒 Private' : '🌐 Public'}</span>
            <span className="players-badge">👥 {playerCount}/20</span>
          </div>
        </div>
      </div>
      {lastError && <div className="error-text">{lastError}</div>}

      {showModeModal && (
        <ChangeModeModal
          visible={showModeModal}
          isHost={isHost}
          selectedMode={selectedMode}
          setSelectedMode={setSelectedMode}
          onClose={() => setShowModeModal(false)}
          onConfirm={confirmChangeMode}
        />
       )}
    </div>
  )
}