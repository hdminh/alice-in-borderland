import React, { useState, useRef } from 'react'

export default function ChatInput({ onSend }) {
  const [text, setText] = useState('')
  const [showPicker, setShowPicker] = useState(false)
  const inputRef = useRef(null)

  const emojiList = [
    '😀','😁','😂','😊','😍','🤔','😎','👍','🎉','❤️','🔥','⭐',
    '😄','😅','🥹','😉','😮','🤩','😏','🙏','👏','👌','🤝','💯',
    '🥳','😇','🤗','😤','😴','🤤','🤨','😐','😕','🙃','😬','😢'
  ]

  const send = () => {
    const t = text.trim()
    if (!t) return
    onSend(t)
    setText('')
    setShowPicker(false)
  }

  const insertAtCursor = (emoji) => {
    const el = inputRef.current
    if (!el) {
      setText(prev => prev + emoji)
      return
    }
    const start = el.selectionStart ?? text.length
    const end = el.selectionEnd ?? text.length
    const newText = text.slice(0, start) + emoji + text.slice(end)
    setText(newText)
    requestAnimationFrame(() => {
      el.focus()
      try {
        el.setSelectionRange(start + emoji.length, start + emoji.length)
      } catch {}
    })
  }

  const onKeyDown = (e) => {
    // Support Command/Ctrl + A to select all text in input
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault()
      if (inputRef.current) inputRef.current.select()
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      send()
    }
  }

  return (
    <>
      <input ref={inputRef} type="text" placeholder="Nhập tin nhắn..." value={text} onChange={e => setText(e.target.value)} onKeyDown={onKeyDown} />
      <button type="button" className="btn emoji-btn" aria-haspopup="dialog" aria-expanded={showPicker} onClick={() => setShowPicker(v => !v)}>🙂</button>
      <button className="btn btn-primary btn-small" onClick={send}>Gửi</button>

      {showPicker && (
        <div className="emoji-popup" role="dialog" aria-label="Bảng chọn emoji">
          <div className="emoji-popup-header">
            <span>Emoji</span>
            <button className="emoji-close" onClick={() => setShowPicker(false)} aria-label="Đóng">×</button>
          </div>
          <div className="emoji-grid">
            {emojiList.map((em, idx) => (
              <button key={idx} type="button" className="emoji-item" onClick={() => insertAtCursor(em)}>{em}</button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}