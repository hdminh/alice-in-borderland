import React, { useEffect, useMemo, useState, useRef } from 'react'
import { io } from 'socket.io-client'
import Home from './pages/Home.jsx'
import WaitingRoom from './pages/WaitingRoom.jsx'
import GameScreen from './pages/GameScreen.jsx'
import RedLightGreenLightGame from './pages/RedLightGreenLightGame.jsx'
import ResultScreen from './pages/ResultScreen.jsx'
import RoomList from './pages/RoomList.jsx'
import './styles.css'
import InfoModal from './components/popup/InfoModal.jsx'

const socket = io('http://localhost:3001')

export default function App() {
  const [screen, setScreen] = useState('home')
  const [room, setRoom] = useState(null)
  const [player, setPlayer] = useState(null)
  const playerRef = useRef(null)
  const [messages, setMessages] = useState([])
  // Persisted default player name
  const [defaultPlayerName, setDefaultPlayerName] = useState(() => {
    try { return localStorage.getItem('playerName') || '' } catch { return '' }
  })
  // Rooms list for RoomList page
  const [roomsList, setRoomsList] = useState([])
  const [lastError, setLastError] = useState('')
  const [popupMessage, setPopupMessage] = useState('')
  const [deathPopupVisible, setDeathPopupVisible] = useState(false)

  // Yêu cầu danh sách phòng ngay khi socket kết nối
  useEffect(() => {
    const onConnect = () => {
      socket.emit('getRoomList')
    }
    socket.on('connect', onConnect)
    // Trường hợp đã kết nối sẵn, gọi ngay
    try { socket.emit('getRoomList') } catch {}
    return () => socket.off('connect', onConnect)
  }, [])

  // Khi chuyển về màn Home hoặc Rooms, yêu cầu làm mới danh sách phòng
  useEffect(() => {
    if (screen === 'home' || screen === 'rooms') {
      try { socket.emit('getRoomList') } catch {}
    }
  }, [screen])

  // Game states
  const [round, setRound] = useState(1)
  const [maxRounds, setMaxRounds] = useState(3)
  const [hints, setHints] = useState({ 1: '', 2: '', 3: '' })
  const [questionText, setQuestionText] = useState('')
  const [playerChoices, setPlayerChoices] = useState({}) // { playerId: doorNumber }
  const [correctDoor, setCorrectDoor] = useState(null)
  const [survivors, setSurvivors] = useState([])
  const [casualties, setCasualties] = useState([])
  const [endMessage, setEndMessage] = useState('')
  const [playerStats, setPlayerStats] = useState({})
  // NEW: track game start/end time for result screen
  const [gameStartTime, setGameStartTime] = useState(null)
  const [gameEndTime, setGameEndTime] = useState(null)

  // Helpers for leaderboard persistence & name normalization
  const normalizeName = (n) => (n || '').trim().toLowerCase()
  const loadStatsForRoom = (roomCode) => {
    if (!roomCode) return {}
    try { const raw = localStorage.getItem(`stats_${roomCode}`); return raw ? JSON.parse(raw) : {} } catch { return {} }
  }
  const saveStatsForRoom = (roomCode, statsObj) => {
    if (!roomCode) return
    try { localStorage.setItem(`stats_${roomCode}`, JSON.stringify(statsObj || {})) } catch {}
  }
  const clearStatsForRoom = (roomCode) => {
    if (!roomCode) return
    try { localStorage.removeItem(`stats_${roomCode}`) } catch {}
  }

  // Chat listeners
  useEffect(() => {
    socket.on('chatMessage', (msg) => {
      setMessages((prev) => [...prev, msg])
    })
    socket.on('chatHistory', (history = []) => {
      setMessages(history)
    })
    return () => {
      socket.off('chatMessage')
      socket.off('chatHistory')
    }
  }, [])

  // Listen room list updates
  useEffect(() => {
    const onRoomListUpdated = (list) => {
      setRoomsList(Array.isArray(list) ? list : [])
    }
    socket.on('roomListUpdated', onRoomListUpdated)
    return () => socket.off('roomListUpdated', onRoomListUpdated)
  }, [])

  // Core game & room listeners
  useEffect(() => {
    const onRoomCreated = ({ roomCode, player, room }) => {
      setPlayer(player)
      setRoom(room)
      setMaxRounds(room.maxRounds || 3)
      // persist name
      try { localStorage.setItem('playerName', player?.name || '') } catch {}
      setDefaultPlayerName(player?.name || '')
      // Load previous leaderboard by roomCode so newcomers see past results
      setPlayerStats(loadStatsForRoom(roomCode))
      // Ensure all current players are in stats with initial 0
      setPlayerStats((prev) => {
        const next = { ...prev }
        for (const p of (room?.players || [])) {
          const name = (p.name || '').trim()
          if (!name) continue
          const key = normalizeName(name)
          const s = next[key] || { name, aliveRounds: 0, deaths: 0, correctChoices: 0, totalChoices: 0 }
          s.name = name
          next[key] = s
        }
        saveStatsForRoom(roomCode, next)
        return next
      })
      setLastError('')
      setScreen('waiting')
    }
    const onJoinRoomResult = (res) => {
      if (res.success) {
        setPlayer(res.player)
        setRoom(res.room)
        setMaxRounds(res.room?.maxRounds || 3)
        // persist name
        try { localStorage.setItem('playerName', res?.player?.name || '') } catch {}
        setDefaultPlayerName(res?.player?.name || '')
        // Load previous leaderboard for this room
        setPlayerStats(loadStatsForRoom(res?.room?.roomCode))
        // Ensure all current players are in stats with initial 0
        setPlayerStats((prev) => {
          const next = { ...prev }
          for (const p of (res?.room?.players || [])) {
            const name = (p.name || '').trim()
            if (!name) continue
            const key = normalizeName(name)
            const s = next[key] || { name, aliveRounds: 0, deaths: 0, correctChoices: 0, totalChoices: 0 }
            s.name = name
            next[key] = s
          }
          saveStatsForRoom(res?.room?.roomCode, next)
          return next
        })
        setLastError('')
        setScreen('waiting')
      } else {
        setLastError(res.message || 'Join failed')
      }
    }
    const onPlayerJoined = ({ player: joined, room }) => {
      setRoom(room)
      // Ensure joined player and all current players appear in stats with initial 0
      setPlayerStats((prev) => {
        const next = { ...prev }
        for (const p of (room?.players || [])) {
          const name = (p.name || '').trim()
          if (!name) continue
          const key = normalizeName(name)
          const s = next[key] || { name, aliveRounds: 0, deaths: 0, correctChoices: 0, totalChoices: 0 }
          s.name = name
          next[key] = s
        }
        saveStatsForRoom(room?.roomCode, next)
        return next
      })
    }
    const onRoundStarted = ({ round, maxRounds, hints, questionText }) => {
      setRound(round)
      setMaxRounds(maxRounds || 3)
      setHints(hints || { 1: '', 2: '', 3: '' })
      setQuestionText(questionText || '')
      setCorrectDoor(null)
      setPlayerChoices({})
      setScreen('game')
      setRoom((prev) => prev ? { ...prev, gameState: 'playing', currentRound: round } : prev)
      // Ẩn popup chết cho vòng mới
      setDeathPopupVisible(false)
      // NEW: mark the first round start as game start time
      setGameStartTime((prev) => prev ?? Date.now())
      // tăng aliveRounds cho người đang sống ở đầu vòng (aggregate by name)
      setPlayerStats((prev) => {
        const next = { ...prev }
        for (const p of (room?.players || [])) {
          const nm = (p.name || '').trim()
          if (!nm) continue
          const key = normalizeName(nm)
          const s = next[key] || { name: nm, aliveRounds: 0, deaths: 0, correctChoices: 0, totalChoices: 0 }
          if (p.isAlive) s.aliveRounds = (s.aliveRounds || 0) + 1
          s.name = nm
          next[key] = s
        }
        saveStatsForRoom(room?.roomCode, next)
        return next
      })
    }
    const onPlayerMadeChoice = ({ playerId, choice }) => {
      setPlayerChoices((prev) => ({ ...prev, [playerId]: choice }))
      setPlayerStats((prev) => {
        const next = { ...prev }
        // find player name by id from current room
        const playerObj = (room?.players || []).find(p => p.id === playerId)
        const nm = (playerObj?.name || '').trim()
        if (!nm) return prev
        const key = normalizeName(nm)
        const s = next[key] || { name: nm, aliveRounds: 0, deaths: 0, correctChoices: 0, totalChoices: 0 }
        s.totalChoices = (s.totalChoices || 0) + 1
        s.name = nm
        next[key] = s
        saveStatsForRoom(room?.roomCode, next)
        return next
      })
    }
    const onRoundEnded = ({ correctDoor, survivors = [], casualties = [], allDead }) => {
      setCorrectDoor(correctDoor)
      setSurvivors(survivors)
      setCasualties(casualties)
      // Update room players alive status
      setRoom((prev) => {
        if (!prev) return prev
        const updatedPlayers = prev.players.map(p => {
          if (casualties.some(c => c.id === p.id)) {
            return { ...p, isAlive: false }
          }
          if (survivors.some(s => s.id === p.id)) {
            return { ...p, isAlive: true }
          }
          return p
        })
        return { ...prev, players: updatedPlayers }
      })
      // update stats: deaths and correctChoices (aggregate by name)
      setPlayerStats((prev) => {
        const next = { ...prev }
        // deaths
        for (const c of casualties) {
          const nm = (c.name || '').trim()
          if (!nm) continue
          const key = normalizeName(nm)
          const s = next[key] || { name: nm, aliveRounds: 0, deaths: 0, correctChoices: 0, totalChoices: 0 }
          s.deaths = (s.deaths || 0) + 1
          s.name = nm
          next[key] = s
        }
        // correct choices
        for (const s of survivors) {
          const nm = (s.name || '').trim()
          if (!nm) continue
          const key = normalizeName(nm)
          const stat = next[key] || { name: nm, aliveRounds: 0, deaths: 0, correctChoices: 0, totalChoices: 0 }
          stat.correctChoices = (stat.correctChoices || 0) + 1
          stat.name = nm
          next[key] = stat
        }
        saveStatsForRoom(room?.roomCode, next)
        return next
      })

      // Nếu tôi là người vừa chết và game vẫn còn người chơi sống -> hiển thị popup
      const meJustDied = !!(playerRef.current && casualties.some(c => c.id === playerRef.current.id))
      if (meJustDied && !allDead) {
        setDeathPopupVisible(true)
      }
    }
    const onGameEnded = ({ message, survivors = [] }) => {
      setEndMessage(message || '')
      setSurvivors(survivors)
      // Không chuyển màn hình ngay lập tức; hiển thị kết quả vòng cuối ở GameScreen trước
      setRoom((prev) => prev ? { ...prev, gameState: 'result' } : prev)
      // NEW: record game end time
      setGameEndTime(Date.now())
      setTimeout(() => setScreen('result'), 2000)
      // Ẩn popup chết khi game kết thúc
      setDeathPopupVisible(false)
    }
    const onPlayerLeft = (data) => {
      const leavingId = data?.playerId
      const r = data?.room
      let isMeLeaving = false

      // Cập nhật trạng thái player: nếu tôi là người rời phòng thì reset player; nếu không, đồng bộ quyền host mới
      setPlayer((prev) => {
        if (prev && leavingId && prev.id === leavingId) {
          isMeLeaving = true
          return null
        }
        if (prev && r) {
          const me = (r.players || []).find(p => p.id === prev.id)
          if (me) {
            return { ...prev, isHost: !!me.isHost, disconnected: !!me.disconnected, isAlive: me.isAlive }
          }
        }
        return prev
      })

      // Nếu tôi là người rời phòng: chuyển về trang chính
      if (isMeLeaving) {
        setRoom(null)
        setMessages([])
        setScreen('home')
        return
      }

      // Cập nhật room cho người còn lại
      if (r) {
        setRoom(r)
      } else if (leavingId) {
        setRoom((prev) => {
          if (!prev) return prev
          return { ...prev, players: prev.players.filter(p => p.id !== leavingId) }
        })
      }
    }
    const onPlayerDisconnected = (data) => {
      const { playerId } = data || {}
      if (!playerId) return
      setRoom((prev) => {
        if (!prev) return prev
        return { ...prev, players: prev.players.map(p => p.id === playerId ? { ...p, disconnected: true } : p) }
      })
    }
    const onRoomClosed = ({ message }) => {
      // Khi phòng bị đóng do không hoạt động: đưa tất cả người chơi về Home và hiện popup
      const code = room?.roomCode
      if (code) clearStatsForRoom(code)
      setPlayerStats({})
      setPopupMessage(message || 'Phòng đã bị đóng do không hoạt động.')
      setRoom(null)
      setPlayer(null)
      setMessages([])
      setCorrectDoor(null)
      setPlayerChoices({})
      setScreen('home')
    }

    socket.on('roomCreated', onRoomCreated)
    socket.on('joinRoomResult', onJoinRoomResult)
    socket.on('playerJoined', onPlayerJoined)
    socket.on('roundStarted', onRoundStarted)
    socket.on('playerMadeChoice', onPlayerMadeChoice)
    socket.on('roundEnded', onRoundEnded)
    socket.on('gameEnded', onGameEnded)
    socket.on('playerLeft', onPlayerLeft)
    socket.on('playerDisconnected', onPlayerDisconnected)
    socket.on('roomClosed', onRoomClosed)
    // NEW: game mode updated
    const onGameModeUpdated = (data) => {
      const r = data?.room
      if (r) setRoom(r)
    }
    socket.on('gameModeUpdated', onGameModeUpdated)
  
    return () => {
      socket.off('roomCreated', onRoomCreated)
      socket.off('joinRoomResult', onJoinRoomResult)
      socket.off('playerJoined', onPlayerJoined)
      socket.off('roundStarted', onRoundStarted)
      socket.off('playerMadeChoice', onPlayerMadeChoice)
      socket.off('roundEnded', onRoundEnded)
      socket.off('gameEnded', onGameEnded)
      socket.off('playerLeft', onPlayerLeft)
      socket.off('playerDisconnected', onPlayerDisconnected)
      socket.off('roomClosed', onRoomClosed)
      // NEW: cleanup
      socket.off('gameModeUpdated', onGameModeUpdated)
    }
  }, [])

  // Actions
  const createRoom = (playerName, roomType = 'public', password = null, gameMode = 'dead_or_alive') => socket.emit('createRoom', { playerName, roomType, password, gameMode })
  const joinRoom = (playerName, roomCode, password = null) => socket.emit('joinRoom', { playerName, roomCode, password })
  const startGame = () => socket.emit('startGame')
  const selectDoor = (doorNumber) => socket.emit('playerChoice', { doorNumber })
  const endRound = () => {
    // Chỉ host mới được gửi yêu cầu kết thúc vòng và chỉ khi đang playing
    if (!room || !player || !player.isHost || room.gameState !== 'playing') return
    // Tránh gửi trùng nếu đã có cửa đúng
    if (correctDoor != null) return
    socket.emit('requestRoundResult')
  }
  const leaveRoom = () => socket.emit('leaveRoom')
  const updateGameMode = (mode) => socket.emit('updateGameMode', { gameMode: mode })

  const ctx = useMemo(() => ({
    socket,
    room,
    setRoom,
    player,
    setPlayer,
    messages,
    setMessages,
    screen,
    setScreen,
    // game
    round,
    maxRounds,
    hints,
    questionText,
    playerChoices,
    correctDoor,
    survivors,
    casualties,
    endMessage,
    playerStats,
    setPlayerStats,
    // NEW: expose game times
    gameStartTime,
    gameEndTime,
    // lists & defaults
    roomsList,
    defaultPlayerName,
    setRoomsList,
    lastError,
    setLastError,
    // actions
    createRoom,
    joinRoom,
    startGame,
    selectDoor,
    endRound,
    leaveRoom,
    updateGameMode
  }), [room, player, messages, screen, round, maxRounds, hints, questionText, playerChoices, correctDoor, survivors, casualties, endMessage, roomsList, defaultPlayerName, playerStats, gameStartTime, gameEndTime])

  return (
    <div className="app">

      <InfoModal
        visible={!!popupMessage}
        title="Thông báo"
        message={popupMessage || ''}
        onClose={() => setPopupMessage('')}
        confirmText="Đóng"
      />
      <InfoModal
        visible={!!lastError}
        title="Lỗi"
        message={lastError || ''}
        onClose={() => setLastError('')}
        confirmText="Đóng"
      />
      <InfoModal
        visible={deathPopupVisible}
        title="Thông báo"
        message="Bạn đã chết"
        onClose={() => setDeathPopupVisible(false)}
        confirmText="Xem tiếp"
      />
      {screen === 'home' && <Home ctx={ctx} />}
      {screen === 'waiting' && <WaitingRoom ctx={ctx} />}
      {screen === 'game' && (
        room?.gameMode === 'red_light_green_light' ? 
          <RedLightGreenLightGame ctx={ctx} /> : 
          <GameScreen ctx={ctx} />
      )}
      {screen === 'redlightgreenlight' && <RedLightGreenLightGame ctx={ctx} />}
      {screen === 'result' && <ResultScreen ctx={ctx} />}
      {screen === 'rooms' && <RoomList ctx={ctx} />}
    </div>
  )
}