import React, { useEffect, useMemo, useState } from 'react'
import CommonArea from '../components/CommonArea.jsx'
import GameLeftArea from './GameLeftArea.jsx'

export default function GameScreen({ ctx }) {
  const { socket, room, player, messages, setScreen, round, maxRounds, hints, questionText, playerChoices, correctDoor, endRound } = ctx

  const [timeLeft, setTimeLeft] = useState(15)

  useEffect(() => {
    // Start countdown when a new round starts (hints change)
    setTimeLeft(10)
    const t = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(t)
          // Khi hết giờ, nếu là chủ phòng thì yêu cầu server kết thúc vòng để hiển thị kết quả
          if (ctx.player?.isHost && ctx.room?.gameState === 'playing') {
            ctx.endRound()
          }
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(t)
  }, [round, hints])

  // Legacy-like dynamic background based on current round
  useEffect(() => {
    const body = document.body
    const idx = ((round - 1) % 3) + 1 // 1..3
    const cls = `room-${idx}`
    body.classList.add(cls)
    return () => {
      body.classList.remove('room-1')
      body.classList.remove('room-2')
      body.classList.remove('room-3')
    }
  }, [round])

  const myChoice = useMemo(() => {
    if (!player) return null
    return playerChoices[player.id] || null
  }, [player, playerChoices])

  const selectable = player?.isAlive && room?.gameState === 'playing' && correctDoor == null

  // Nút "Xem kết quả" chỉ hiện khi đã có kết quả vòng (đã biết cửa đúng) và gameState là 'result'
  const showResultButton = room?.gameState === 'result' && correctDoor != null

  const onSend = (text) => {
    const roomId = room?.roomCode
    if (!roomId) return
    socket.emit('sendChat', { roomId, text })
  }

  const pickDoor = (doorNumber) => {
    if (!selectable) return
    ctx.selectDoor(doorNumber)
  }

  const doorClass = (doorNumber) => {
    let cls = 'door'
    if (myChoice === doorNumber) cls += ' selected'
    if (correctDoor != null) {
      if (doorNumber === correctDoor) cls += ' correct'
      else cls += ' wrong'
      if (myChoice === doorNumber) {
        cls += (doorNumber === correctDoor) ? ' you-survive' : ' you-dead'
      }
    }
    return cls
  }

  const aliveCount = (room?.players || []).filter(p => p.isAlive).length

  return (
    <div className="screen">
      <div className="game-content">
        <GameLeftArea ctx={{...ctx, timeLeft}} />
        <CommonArea ctx={ctx} hideRoomInfoPanel={true} />
      </div>
    </div>
  )
}