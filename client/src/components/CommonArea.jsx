import React, { useState } from 'react'
import RankingPanel from './RankingPanel.jsx'
import ChatPanel from './ChatPanel.jsx'
import '../styles/common-area.css';

export default function CommonArea({ ctx, hideRoomInfoPanel = false, title = null, showCopy = false }) {
  const { room, player, messages, lastError } = ctx
  const [chatCollapsed, setChatCollapsed] = useState(false)

  const onSend = (text) => {
    const roomId = room?.roomCode
    if (!roomId) return
    ctx.socket.emit('sendChat', { roomId, text })
  }

  const toggleChat = () => setChatCollapsed(v => !v)

  return (
    <div className="common-area">
      {/* RoomInfoPanel đã được chuyển sang WaitingLeftArea */}
      {!hideRoomInfoPanel && (
        <RoomInfoPanel room={room} title={title} showCopy={showCopy} />
      )}
      <RankingPanel room={room} stats={ctx.playerStats || {}} />
      <ChatPanel
        title={<><span>Chat </span><span className="room-code-title">#{room?.roomCode || '----'}</span></>}
        messages={messages}
        onSend={onSend}
        meName={player?.name}
        collapsed={chatCollapsed}
        onToggle={setChatCollapsed}
      />
    </div>
  )
}