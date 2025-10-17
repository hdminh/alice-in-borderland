import React from 'react'
import CommonArea from '../components/CommonArea.jsx'
import WaitingLeftArea from './WaitingLeftArea.jsx'
import '../styles/waiting.css';

export default function WaitingRoom({ ctx }) {
  const { room, player, messages, startGame, leaveRoom, lastError } = ctx

  return (
    <div className="screen">
      <div className="waiting-content">
        <WaitingLeftArea ctx={ctx} />
        {/* RoomInfoPanel đã move sang trái, không cần render ở CommonArea nữa */}
        <CommonArea ctx={ctx} hideRoomInfoPanel={true} />
      </div>
    </div>
  )
}