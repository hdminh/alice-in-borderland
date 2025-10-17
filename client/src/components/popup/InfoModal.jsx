import React from 'react'

export default function InfoModal({
  visible,
  title = 'Thông báo',
  message = '',
  onClose,
  confirmText = 'Đóng',
}) {
  if (!visible) return null
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal info-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">{title}</div>
        <div className="modal-body">{message}</div>
        <div className="modal-actions">
          <button className="btn btn-primary" onClick={onClose}>{confirmText}</button>
        </div>
      </div>
    </div>
  )
}