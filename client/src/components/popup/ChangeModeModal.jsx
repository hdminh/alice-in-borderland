import React from 'react'

export default function ChangeModeModal({
  visible,
  isHost,
  selectedMode,
  setSelectedMode,
  onClose,
  onConfirm,
}) {
  if (!visible) return null
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal change-mode-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">Đổi chế độ</div>
        <div className="modal-body create-modal-body">
          <div className="section-title">Chế độ chơi</div>
          <div className="game-mode-grid">
            <div
              className={`game-mode-option ${selectedMode==='dead_or_alive' ? 'selected' : ''}`}
              onClick={() => setSelectedMode('dead_or_alive')}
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
              className={`game-mode-option ${selectedMode==='red_light_green_light' ? 'selected' : ''}`}
              onClick={() => setSelectedMode('red_light_green_light')}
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
          <button className="btn btn-primary" onClick={onConfirm} disabled={!isHost}>Đổi</button>
        </div>
      </div>
    </div>
  )
}