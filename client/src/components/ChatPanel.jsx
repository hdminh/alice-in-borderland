import React, { useEffect, useRef, useState } from 'react'
import ChatMessage from './ChatMessage.jsx'
import ChatInput from './ChatInput.jsx'
import '../styles/chat.css';

export default function ChatPanel({ title, messages, onSend, meName, collapsed, onToggle, headerHidden = false }) {
  const [internalCollapsed, setInternalCollapsed] = useState(false)
  const isControlled = typeof collapsed !== 'undefined'
  const isCollapsed = isControlled ? !!collapsed : internalCollapsed

  const [lastReadIndex, setLastReadIndex] = useState(0)
  const messagesElRef = useRef(null)

  useEffect(() => {
    if (!isCollapsed) {
      setLastReadIndex(messages.length)
    }
  }, [isCollapsed, messages.length])

  useEffect(() => {
    if (!messagesElRef.current) return
    messagesElRef.current.scrollTop = messagesElRef.current.scrollHeight
  }, [messages])

  const unread = messages.slice(lastReadIndex).filter(m => m.sender !== meName).length

  const handleToggle = () => {
    const newState = !isCollapsed
    if (onToggle) {
      onToggle(newState)
    } else {
      setInternalCollapsed(newState)
    }
    if (!newState) {
      if (unread > 0 && messagesElRef.current) {
        const divider = document.createElement('div')
        divider.className = 'chat-divider'
        messagesElRef.current.appendChild(divider)
      }
    }
  }

  return (
    <div className={`chat-panel ${isCollapsed ? 'collapsed' : ''}`}>
      {!headerHidden && (
        <div className="chat-header">
          <h4>
            {title}
            <span className="unread-dot" style={{ visibility: isCollapsed && unread > 0 ? 'visible' : 'hidden' }}></span>
          </h4>
          <button className="chat-toggle" onClick={handleToggle} aria-label="Ẩn/Hiện">{isCollapsed ? '▲' : '▼'}</button>
        </div>
      )}
      {!isCollapsed && (
        <>
          <div className="chat-messages" ref={messagesElRef}>
            {messages.map((msg, idx) => (
              <ChatMessage key={idx} msg={msg} prevMsg={messages[idx - 1]} meName={meName} />
            ))}
          </div>
          <div className="chat-input-row">
            <ChatInput onSend={onSend} />
          </div>
        </>
      )}
    </div>
  )
}