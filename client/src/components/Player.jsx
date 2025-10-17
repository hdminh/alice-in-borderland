import React from 'react'
import './Player.css'

export default function Player({ player, position, isMoving, isDead }) {
  const { id, name, isAlive } = player
  
  const playerStyle = {
    left: `${position.x}px`,
    bottom: `${position.y}px`,
    transform: isMoving ? 'scale(1.1)' : 'scale(1)',
    transition: 'all 0.3s ease'
  }

  return (
    <div 
      className={`player ${!isAlive || isDead ? 'dead' : ''} ${isMoving ? 'moving' : ''}`}
      style={playerStyle}
    >
      {/* Hình dạng nhân vật */}
      <div className="player-body">
        <div className="player-head"></div>
        <div className="player-torso"></div>
        <div className="player-arms">
          <div className="arm left"></div>
          <div className="arm right"></div>
        </div>
        <div className="player-legs">
          <div className="leg left"></div>
          <div className="leg right"></div>
        </div>
      </div>
      
      {/* Tên người chơi */}
      <div className="player-name">{name}</div>
      
      {/* Hiệu ứng khi chết */}
      {(!isAlive || isDead) && (
        <div className="death-effect">
          <div className="blood-splatter"></div>
          <div className="death-text">✕</div>
        </div>
      )}
    </div>
  )
}