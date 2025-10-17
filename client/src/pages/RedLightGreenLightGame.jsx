import React, { useState, useEffect, useCallback } from 'react'
import GameField from '../components/GameField.jsx'
import CommonArea from '../components/CommonArea.jsx'
import './RedLightGreenLightGame.css'

export default function RedLightGreenLightGame({ ctx }) {
  const { socket, room, player, messages, setScreen } = ctx
  
  const [gameState, setGameState] = useState('waiting') // 'waiting', 'green', 'red', 'finished'
  const [gameTimer, setGameTimer] = useState(0)
  const [roundTime, setRoundTime] = useState(30) // Thời gian mỗi vòng
  const [survivors, setSurvivors] = useState([])
  const [eliminated, setEliminated] = useState([])
  const [gamePhase, setGamePhase] = useState('preparation') // 'preparation', 'playing', 'results'
  const [gameTimeUp, setGameTimeUp] = useState(false) // Track when time is up
  const [gameFinished, setGameFinished] = useState(false) // Track when someone finished
  
  // Lắng nghe sự kiện từ server
  useEffect(() => {
    if (!socket) return

    const onRedLightGreenLightStarted = (data) => {
      setGamePhase('playing')
      setGameState('waiting')
      setGameTimer(0)
      setEliminated([])
      setSurvivors([])
    }

    const onRedLightGreenLightEnded = (data) => {
      setGamePhase('results')
    }

    socket.on('redLightGreenLightStarted', onRedLightGreenLightStarted)
    socket.on('redLightGreenLightEnded', onRedLightGreenLightEnded)

    return () => {
      socket.off('redLightGreenLightStarted', onRedLightGreenLightStarted)
      socket.off('redLightGreenLightEnded', onRedLightGreenLightEnded)
    }
  }, [socket])

  // Tạo danh sách người chơi với thông tin bổ sung
  const gamePlayers = (room?.players || []).map(p => ({
    ...p,
    isCurrentPlayer: p.id === player?.id,
    isAlive: !eliminated.includes(p.id)
  }))

  // Game logic - Chuyển đổi giữa green light và red light
  useEffect(() => {
    if (gamePhase !== 'playing') return

    const gameInterval = setInterval(() => {
      setGameState(prevState => {
        if (prevState === 'waiting') {
          return 'green'
        } else if (prevState === 'green') {
          return 'red'
        } else {
          return 'green'
        }
      })
    }, Math.random() * 3000 + 2000) // Random interval between 2-5 seconds

    return () => clearInterval(gameInterval)
  }, [gamePhase])

  // Game timer
  useEffect(() => {
    if (gamePhase !== 'playing') return

    const timer = setInterval(() => {
      setGameTimer(prev => {
        if (prev >= roundTime) {
          setGamePhase('results')
          return roundTime
        }
        return prev + 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [gamePhase, roundTime])

  // Xử lý khi người chơi bị bắt
  const handlePlayerCaught = useCallback((playerId) => {
    setEliminated(prev => {
      if (!prev.includes(playerId)) {
        const newEliminated = [...prev, playerId]
        
        // Emit to server
        if (socket && room?.roomCode) {
          socket.emit('playerEliminated', {
            roomId: room.roomCode,
            playerId,
            eliminatedBy: 'redLight'
          })
        }
        
        return newEliminated
      }
      return prev
    })
  }, [socket, room?.roomCode])

  // Xử lý khi người chơi di chuyển
  const handlePlayerMove = useCallback((playerId, action) => {
    if (action === 'finished') {
      setSurvivors(prev => {
        if (!prev.includes(playerId)) {
          const newSurvivors = [...prev, playerId]
          
          // Mark that someone finished but don't end game yet
          setGameFinished(true)
          
          // Emit to server
          if (socket && room?.roomCode) {
            socket.emit('playerFinished', {
              roomId: room.roomCode,
              playerId
            })
          }
          
          return newSurvivors
        }
        return prev
      })
    }
  }, [socket, room?.roomCode])

  // Check if all players are eliminated - end game with delay for animation
  useEffect(() => {
    if (gamePhase === 'playing' && gamePlayers.length > 0) {
      const aliveCount = gamePlayers.filter(p => !eliminated.includes(p.id)).length
      if (aliveCount === 0) {
        // All players eliminated - wait 2 seconds for elimination animation
        setTimeout(() => {
          setGamePhase('results')
          
          // Emit to server
          if (socket && room?.roomCode) {
            socket.emit('allPlayersEliminated', {
              roomId: room.roomCode
            })
          }
        }, 2000) // 2 second delay for animation
      }
    }
  }, [eliminated, gamePlayers, gamePhase, socket, room?.roomCode])

  // Handle game timer and end conditions
  useEffect(() => {
    if (gamePhase === 'playing') {
      const timer = setInterval(() => {
        setGameTimer(prev => {
          const newTime = prev + 1
          
          // Check if time is up (e.g., 60 seconds)
          if (newTime >= 60) {
            setGameTimeUp(true)
            
            // Eliminate all players who haven't finished
            const playersNotFinished = gamePlayers.filter(p => !survivors.includes(p.id))
            setEliminated(prev => {
              const newEliminated = [...prev, ...playersNotFinished.map(p => p.id)]
              return [...new Set(newEliminated)] // Remove duplicates
            })
            
            // End game after 2 second delay
            setTimeout(() => {
              setGamePhase('results')
              
              // Emit to server
              if (socket && room?.roomCode) {
                socket.emit('gameTimeUp', {
                  roomId: room.roomCode
                })
              }
            }, 2000)
            
            clearInterval(timer)
          }
          
          return newTime
        })
      }, 1000)
      
      return () => clearInterval(timer)
    }
  }, [gamePhase, gamePlayers, survivors, socket, room?.roomCode])

  // Bắt đầu game
  const startGame = useCallback(() => {
    if (!ctx.socket) {
      console.error('Socket not available');
      return;
    }
    
    if (!room?.roomCode) {
      console.error('Room code not available');
      return;
    }
    
    console.log('Starting Red Light Green Light game...');
    ctx.socket.emit('startRedLightGreenLight', {
      roomId: room.roomCode
    });
  }, [ctx.socket, room?.roomCode])

  // Reset game
  const resetGame = () => {
    setGamePhase('preparation')
    setGameState('waiting')
    setGameTimer(0)
    setEliminated([])
    setSurvivors([])
  }

  // Xử lý chat
  const onSend = (text) => {
    const roomId = room?.roomCode
    if (!roomId) return
    socket.emit('sendChat', { roomId, text })
  }

  const aliveCount = gamePlayers.filter(p => p.isAlive).length
  const timeLeft = Math.max(0, roundTime - gameTimer)

  return (
    <div className="screen red-light-green-light-screen">
      <div className="game-content">
        <div className="game-left-area">
          {/* Game Header */}
          <div className="game-header panel">
            <div className="header-top">
              <div className="card-badge suit-red">
                <div className="card-rank">1</div>
                <div className="card-suit">♠</div>
              </div>
              <h2 className="mode-title">Red Light Green Light</h2>
            </div>
            
            <div className="meta-panels">
              <div className="timer-panel">
                <div className="meta-title">Thời gian còn lại</div>
                <div className="meta-value">{timeLeft}s</div>
              </div>
              <div className="survivors-panel">
                <div className="meta-title">Còn sống</div>
                <div className="meta-value">{aliveCount}/{gamePlayers.length}</div>
              </div>
            </div>
            
            <div className="game-controls">
              <button 
                className="btn btn-secondary btn-small" 
                onClick={() => setScreen('waiting')}
              >
                Về phòng chờ
              </button>
              
              {player?.isHost && (
                <button 
                  className="btn btn-primary btn-small" 
                  onClick={startGame}
                  disabled={false}
                >
                  Bắt đầu game ({room?.players?.length || 0} người)
                </button>
              )}
              
              {player?.isHost && gamePhase === 'results' && (
                <button 
                  className="btn btn-success btn-small" 
                  onClick={resetGame}
                >
                  Chơi lại
                </button>
              )}
            </div>
          </div>

          {/* Game Field */}
          <div className="game-field-container">
            {gamePhase === 'preparation' && (
              <div className="preparation-screen">
                <h3>Chuẩn bị game Red Light Green Light</h3>
                <p>Quy tắc:</p>
                <ul>
                  <li>Khi đèn xanh (GREEN LIGHT): Di chuyển về phía đích</li>
                  <li>Khi đèn đỏ (RED LIGHT): Dừng lại ngay lập tức</li>
                  <li>Nếu di chuyển khi đèn đỏ: BỊ LOẠI</li>
                  <li>Người đầu tiên về đích sẽ thắng</li>
                </ul>
                <p>Điều khiển: Phím mũi tên hoặc WASD</p>
                {player?.isHost && (
                  <p className="host-instruction">
                    Có thể chơi với 1 người hoặc nhiều người
                  </p>
                )}
              </div>
            )}
            
            {gamePhase === 'playing' && (
              <GameField
                  players={gamePlayers}
                  gameState={gameTimeUp ? 'timeup' : gameState}
                  onPlayerMove={handlePlayerMove}
                  onPlayerCaught={handlePlayerCaught}
                  currentPlayerId={player?.id}
                  socket={ctx.socket}
                  roomCode={room?.roomCode}
                />
            )}
            
            {gamePhase === 'results' && (
              <div className="results-screen">
                <h3>Kết quả game</h3>
                
                {survivors.length > 0 && (
                  <div className="survivors-list">
                    <h4>🏆 Người thắng cuộc:</h4>
                    {survivors.map(playerId => {
                      const survivorPlayer = gamePlayers.find(p => p.id === playerId)
                      return (
                        <div key={playerId} className="survivor-item">
                          {survivorPlayer?.name || 'Unknown'}
                        </div>
                      )
                    })}
                  </div>
                )}
                
                {eliminated.length > 0 && (
                  <div className="eliminated-list">
                    <h4>💀 Đã bị loại:</h4>
                    {eliminated.map(playerId => {
                      const eliminatedPlayer = gamePlayers.find(p => p.id === playerId)
                      return (
                        <div key={playerId} className="eliminated-item">
                          {eliminatedPlayer?.name || 'Unknown'}
                        </div>
                      )
                    })}
                  </div>
                )}
                
                {survivors.length === 0 && eliminated.length === gamePlayers.length && (
                  <div className="no-winners">
                    <h4>😱 Không có người thắng cuộc!</h4>
                    <p>Tất cả đều bị loại</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        
        <CommonArea ctx={ctx} hideRoomInfoPanel={true} />
      </div>
    </div>
  )
}