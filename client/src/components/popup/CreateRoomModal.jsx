import React from 'react'

export default function CreateRoomModal({
  visible,
  onClose,
  onConfirm,
  roomType,
  setRoomType,
  createPassword,
  setCreatePassword,
  gameMode,
  setGameMode,
}) {
  if (!visible) return null
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal create-room-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">Tạo phòng mới</div>
        <div className="modal-body create-modal-body">
          <div className="section-title">Chế độ phòng</div>
          <div className="privacy-select">
            <button
              type="button"
              className={`privacy privacy-option ${roomType==='public' ? 'public selected' : ''}`}
              onClick={()=>setRoomType('public')}
            >
              🌐 Public
            </button>
            <button
              type="button"
              className={`privacy privacy-option ${roomType==='private' ? 'private selected' : ''}`}
              onClick={()=>setRoomType('private')}
            >
              🔒 Private
            </button>
          </div>

          <div className="field-block password-block">
            {roomType==='private' && (
              <input
                className="input-field"
                type="password"
                value={createPassword}
                onChange={(e)=>setCreatePassword(e.target.value)}
                placeholder="Nhập mật khẩu phòng"
              />
            )}
          </div>

          <div className="section-title">Chế độ chơi</div>
          <div className="game-mode-grid">
            <div
              className={`game-mode-option ${gameMode==='dead_or_alive' ? 'selected' : ''}`}
              onClick={() => setGameMode('dead_or_alive')}
              role="button"
              aria-label="Dead or Alive"
            >
              <div className="mode-option-title">Dead or Alive</div>
              <div className="mode-option-card">
                <div className="card-badge suit-black small">
                  <div className="card-rank">3</div>
                  <div className="card-suit">♣</div>
                </div>
              </div>
            </div>
            <div
              className={`game-mode-option ${gameMode==='red_light_green_light' ? 'selected' : ''}`}
              onClick={() => setGameMode('red_light_green_light')}
              role="button"
              aria-label="Red Light Green Light"
            >
              <div className="mode-option-title">Red Light Green Light</div>
              <div className="mode-option-card">
                <div className="card-badge suit-red small">
                  <div className="card-rank">1</div>
                  <div className="card-suit">♠</div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onClose}>Hủy</button>
          <button className="btn btn-primary" onClick={onConfirm}>+ Tạo phòng</button>
        </div>
      </div>
    </div>
  )
}