import React, { useState, useEffect, useRef } from 'react'
import Player from './Player.jsx'
import './GameField.css'

export default function GameField({ players, gameState, onPlayerMove, onPlayerCaught, currentPlayerId, socket, roomCode }) {
  const [playerPositions, setPlayerPositions] = useState({})
  const [movingPlayers, setMovingPlayers] = useState(new Set())
  const [caughtPlayers, setCaughtPlayers] = useState(new Set())
  const gameFieldRef = useRef(null)
  const [fieldDimensions, setFieldDimensions] = useState({ width: 800, height: 400 })
  const FINISH_LINE = fieldDimensions.width - 120 // More space after finish
  const START_LINE = 120 // More space before start

  // Khởi tạo vị trí ban đầu cho tất cả người chơi
  useEffect(() => {
    if (players && players.length > 0) {
      const initialPositions = {}
      players.forEach((player, index) => {
        if (!playerPositions[player.id]) {
          initialPositions[player.id] = {
            x: START_LINE - 60, // Đứng xa hơn khỏi vạch start (phía sau)
            y: 50 + (index * 60) // Xếp người chơi theo hàng dọc
          }
        }
      })
      setPlayerPositions(prev => ({ ...prev, ...initialPositions }))
    }
  }, [players])

  // Handle field resizing
  useEffect(() => {
    const updateFieldSize = () => {
      if (gameFieldRef.current) {
        const container = gameFieldRef.current.parentElement
        if (container) {
          const containerWidth = container.clientWidth
          const containerHeight = container.clientHeight
          
          // Maintain aspect ratio (3:2)
          const aspectRatio = 3 / 2
          let newWidth = containerWidth - 40 // Padding
          let newHeight = newWidth / aspectRatio
          
          if (newHeight > containerHeight - 40) {
            newHeight = containerHeight - 40
            newWidth = newHeight * aspectRatio
          }
          
          setFieldDimensions({ width: newWidth, height: newHeight })
        }
      }
    }
    
    updateFieldSize()
    window.addEventListener('resize', updateFieldSize)
    
    return () => window.removeEventListener('resize', updateFieldSize)
  }, [])

  // Listen for position updates from other players
  useEffect(() => {
    if (!socket) return

    const onPositionUpdate = ({ playerId, position }) => {
      if (playerId !== currentPlayerId) {
        setPlayerPositions(prev => ({
          ...prev,
          [playerId]: position
        }))
      }
    }

    const onPlayerEliminatedSync = ({ playerId }) => {
      setCaughtPlayers(prev => new Set([...prev, playerId]))
    }

    socket.on('playerPositionUpdate', onPositionUpdate)
    socket.on('playerEliminated', onPlayerEliminatedSync)

    return () => {
      socket.off('playerPositionUpdate', onPositionUpdate)
      socket.off('playerEliminated', onPlayerEliminatedSync)
    }
  }, [socket, currentPlayerId])

  // Xử lý di chuyển người chơi
  const movePlayer = (playerId, direction) => {
    // Ngăn di chuyển nếu người chơi đã bị bắt
    if (caughtPlayers.has(playerId)) return
    
    // Ngăn di chuyển khi hết giờ
    if (gameState === 'timeup') return
    
    // Check if player has finished - they can move freely
    const currentPos = playerPositions[playerId] || { x: START_LINE - 60, y: 50 }
    const hasFinished = currentPos.x >= FINISH_LINE
    
    // Instant elimination nếu đang Red Light và trong danger zone (but not if finished)
    if (gameState === 'red' && !hasFinished) {
      if (currentPos.x >= START_LINE && currentPos.x < FINISH_LINE) {
        setCaughtPlayers(prev => new Set([...prev, playerId]))
        onPlayerCaught && onPlayerCaught(playerId)
        
        // Emit elimination to server for sync
        if (socket && roomCode) {
          socket.emit('playerEliminated', {
            roomId: roomCode,
            playerId
          })
        }
        return // Ngăn di chuyển và kết thúc function
      }
    }
    
    // Restrict movement in preparation phase - cannot go past start line (unless finished)
    if (gameState === 'preparation' && !hasFinished) {
      if (direction === 'right') {
        const newX = currentPos.x + 10
        if (newX >= START_LINE) {
          return // Cannot move forward past start line in preparation
        }
      }
      // Also prevent any movement that would cross start line from any direction
      if (currentPos.x >= START_LINE) {
        return // Already past start line, no movement allowed in preparation
      }
    }

    setPlayerPositions(prev => {
      const currentPos = prev[playerId] || { x: START_LINE, y: 50 }
      let newX = currentPos.x
      let newY = currentPos.y

      switch (direction) {
        case 'right':
          newX = Math.min(currentPos.x + 10, FINISH_LINE)
          break
        case 'left':
          newX = Math.max(currentPos.x - 10, 0) // Cho phép về phía sau start line
          break
        case 'up':
          newY = Math.min(currentPos.y + 10, fieldDimensions.height - 80)
          break
        case 'down':
          newY = Math.max(currentPos.y - 10, 20)
          break
      }

      // Kiểm tra nếu người chơi đến đích
      if (newX >= FINISH_LINE) {
        onPlayerMove && onPlayerMove(playerId, 'finished')
      }

      const newPos = { x: newX, y: newY }
      
      // Emit position update to server for sync
      if (socket && roomCode && playerId === currentPlayerId) {
        socket.emit('playerPositionUpdate', {
          roomId: roomCode,
          playerId,
          position: newPos
        })
      }
      
      return {
        ...prev,
        [playerId]: newPos
      }
    })

    // Đánh dấu người chơi đang di chuyển
    setMovingPlayers(prev => new Set([...prev, playerId]))
    
    // Instant check nếu đang Red Light
    if (gameState === 'red') {
      const playerPos = playerPositions[playerId] || { x: newX, y: newY }
      if (playerPos.x >= START_LINE && playerPos.x < FINISH_LINE) {
        setCaughtPlayers(prev => new Set([...prev, playerId]))
        onPlayerCaught && onPlayerCaught(playerId)
        
        // Emit elimination to server for sync
        if (socket && roomCode) {
          socket.emit('playerEliminated', {
            roomId: roomCode,
            playerId
          })
        }
      }
    }
    
    setTimeout(() => {
      setMovingPlayers(prev => {
        const newSet = new Set(prev)
        newSet.delete(playerId)
        return newSet
      })
    }, 300)
  }

  // Xử lý khi chuyển sang red light - bắt tất cả người chơi đang di chuyển trừ khi đã qua vạch đích
  useEffect(() => {
    if (gameState === 'red') {
      const caught = new Set()
      movingPlayers.forEach(playerId => {
        const playerPos = playerPositions[playerId]
        // Chỉ bắt người chơi trong khu vực nguy hiểm (giữa start line và finish line)
        if (playerPos && playerPos.x >= START_LINE && playerPos.x < FINISH_LINE) {
          caught.add(playerId)
          onPlayerCaught && onPlayerCaught(playerId)
          
          // Emit elimination to server for sync
          if (socket && roomCode) {
            socket.emit('playerEliminated', {
              roomId: roomCode,
              playerId
            })
          }
        }
      })
      setCaughtPlayers(prev => new Set([...prev, ...caught]))
      setMovingPlayers(new Set())
    }
  }, [gameState, movingPlayers, onPlayerCaught, playerPositions])

  // Xử lý phím bấm
  useEffect(() => {
    const handleKeyPress = (e) => {
      if (!players || players.length === 0 || !currentPlayerId) return
      
      // Tìm người chơi hiện tại dựa trên currentPlayerId
      const currentPlayer = players.find(p => p.id === currentPlayerId)
      if (!currentPlayer || caughtPlayers.has(currentPlayer.id)) return

      switch (e.key) {
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault()
          movePlayer(currentPlayer.id, 'right')
          break
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault()
          movePlayer(currentPlayer.id, 'left')
          break
        case 'ArrowUp':
        case 'w':
        case 'W':
          e.preventDefault()
          movePlayer(currentPlayer.id, 'up')
          break
        case 'ArrowDown':
        case 's':
        case 'S':
          e.preventDefault()
          movePlayer(currentPlayer.id, 'down')
          break
      }
    }

    window.addEventListener('keydown', handleKeyPress)
    return () => window.removeEventListener('keydown', handleKeyPress)
  }, [players, gameState, caughtPlayers, currentPlayerId])

  return (
    <div 
      className="game-field" 
      ref={gameFieldRef}
      style={{
        width: fieldDimensions.width,
        height: fieldDimensions.height,
        position: 'relative'
      }}
    >
      {/* Nền game field */}
      <div className="field-background" style={{
        width: '100%',
        height: '100%'
      }}>
        {/* Đường start */}
        <div className="start-line" style={{ left: START_LINE }}>
          <span>START</span>
        </div>
        
        {/* Đường finish */}
        <div className="finish-line" style={{ left: FINISH_LINE }}>
          <span>FINISH</span>
        </div>
        
        {/* Grid pattern */}
        <div className="field-grid"></div>
      </div>

      {/* Hiển thị tất cả người chơi */}
      {players && players.map(player => {
        const position = playerPositions[player.id] || { x: START_LINE, y: 50 }
        const isMoving = movingPlayers.has(player.id)
        const isDead = caughtPlayers.has(player.id)
        
        return (
          <Player
            key={player.id}
            player={player}
            position={position}
            isMoving={isMoving}
            isDead={isDead}
          />
        )
      })}

      {/* Game state indicator */}
      <div className={`game-state-indicator ${gameState}`}>
        <div className="state-light"></div>
        <div className="state-text">
          {gameState === 'green' ? 'GREEN LIGHT - DI CHUYỂN!' : 
           gameState === 'red' ? 'RED LIGHT - DỪNG LẠI!' : 'CHUẨN BỊ...'}
        </div>
      </div>

      {/* Controls hint */}
      <div className="controls-hint">
        <p>Điều khiển: ← → ↑ ↓ hoặc WASD</p>
        <p>Chỉ di chuyển khi GREEN LIGHT!</p>
      </div>
    </div>
  )
}