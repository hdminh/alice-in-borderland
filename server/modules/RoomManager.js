const { v4: uuidv4 } = require('uuid');
const CONFIG = require('../config.js');

class RoomManager {
  constructor() {
    this.rooms = new Map();
    this.playerSockets = new Map(); // Map player ID to socket ID
    
    // Cleanup inactive rooms every 5 minutes
    setInterval(() => {
      this.cleanupInactiveRooms();
    }, CONFIG.cleanupIntervalMs);
  }

  // Generate unique room code
  generateRoomCode() {
    let code;
    do {
      code = Math.random().toString(36).substring(2, 8).toUpperCase();
    } while (this.rooms.has(code));
    return code;
  }

  // Create new room
  createRoom(hostName, roomType = 'public', password = null, gameMode = 'dead_or_alive') {
    const roomCode = this.generateRoomCode();
    const hostId = uuidv4();
    
    const room = {
      roomCode,
      isPrivate: roomType === 'private',
      password,
      gameMode,
      gameState: 'waiting',
      players: [{
        id: hostId,
        name: hostName,
        isHost: true,
        isAlive: true,
        disconnected: false
      }],
      round: 0,
      maxRounds: 3,
      hints: {},
      questionText: '',
      playerChoices: {},
      correctDoor: null,
      lastUpdate: Date.now()
    };
    
    this.rooms.set(roomCode, room);
    return { room, hostId };
  }

  // Join existing room
  joinRoom(playerName, roomCode, password = null) {
    const room = this.rooms.get(roomCode);
    if (!room) {
      return { error: 'Phòng không tồn tại!' };
    }
    
    if (room.isPrivate && room.password !== password) {
      return { error: 'Mật khẩu không đúng!' };
    }
    
    if (room.players.length >= 20) {
      return { error: 'Phòng đã đầy!' };
    }
    
    if (room.gameState === 'playing') {
      return { error: 'Game đang diễn ra, không thể tham gia!' };
    }
    
    const playerId = uuidv4();
    const player = {
      id: playerId,
      name: playerName,
      isHost: false,
      isAlive: true,
      disconnected: false
    };
    
    room.players.push(player);
    room.lastUpdate = Date.now();
    
    return { room, playerId };
  }

  // Rejoin room (for reconnection)
  rejoinRoom(playerName, playerId, roomCode) {
    const room = this.rooms.get(roomCode);
    if (!room) {
      return { error: 'Phòng không tồn tại!' };
    }
    
    const existingPlayer = room.players.find(p => p.id === playerId);
    if (!existingPlayer) {
      return { error: 'Người chơi không tồn tại trong phòng!' };
    }
    
    // Update player info and mark as reconnected
    existingPlayer.name = playerName;
    existingPlayer.disconnected = false;
    room.lastUpdate = Date.now();
    
    return { room, playerId };
  }

  // Get room by code
  getRoom(roomCode) {
    return this.rooms.get(roomCode);
  }

  // Get all active rooms
  getActiveRooms() {
    return Array.from(this.rooms.values()).filter(r => 
      r.gameState === 'waiting' || r.gameState === 'playing'
    );
  }

  // Update game mode
  updateGameMode(roomCode, gameMode, hostId) {
    const room = this.rooms.get(roomCode);
    if (!room) return { error: 'Phòng không tồn tại!' };
    
    const player = room.players.find(p => p.id === hostId);
    if (!player || !player.isHost) {
      return { error: 'Chỉ chủ phòng mới có thể thay đổi chế độ!' };
    }
    
    const allowedModes = ['dead_or_alive', 'red_light_green_light'];
    if (!allowedModes.includes(gameMode)) {
      return { error: 'Chế độ game không hợp lệ!' };
    }
    
    if (room.gameState !== 'waiting') {
      return { error: 'Không thể thay đổi chế độ khi game đang diễn ra!' };
    }
    
    room.gameMode = gameMode;
    room.lastUpdate = Date.now();
    
    return { room };
  }

  // Handle player leave
  handlePlayerLeave(roomCode, playerId) {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    
    const playerIndex = room.players.findIndex(p => p.id === playerId);
    if (playerIndex === -1) return null;
    
    const player = room.players[playerIndex];
    
    // If host leaves, transfer host to another player or delete room
    if (player.isHost) {
      if (room.players.length > 1) {
        // Transfer host to next player
        const nextHost = room.players.find(p => p.id !== playerId);
        if (nextHost) {
          nextHost.isHost = true;
        }
      } else {
        // Delete room if host is the only player
        this.rooms.delete(roomCode);
        return { roomDeleted: true };
      }
    }
    
    // Remove player from room
    room.players.splice(playerIndex, 1);
    room.lastUpdate = Date.now();
    
    // If no players left, delete room
    if (room.players.length === 0) {
      this.rooms.delete(roomCode);
      return { roomDeleted: true };
    }
    
    return { room };
  }

  // Handle player disconnect (mark as disconnected but keep in room)
  handlePlayerDisconnect(roomCode, playerId) {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    
    const player = room.players.find(p => p.id === playerId);
    if (!player) return null;
    
    player.disconnected = true;
    room.lastUpdate = Date.now();
    
    return { room };
  }

  // Map player to socket
  mapPlayerToSocket(playerId, socketId) {
    this.playerSockets.set(playerId, socketId);
  }

  // Unmap player from socket
  unmapPlayerFromSocket(playerId) {
    this.playerSockets.delete(playerId);
  }

  // Get socket ID by player ID
  getSocketByPlayerId(playerId) {
    return this.playerSockets.get(playerId);
  }

  // Cleanup inactive rooms
  cleanupInactiveRooms() {
    const now = Date.now();
    const inactiveThreshold = CONFIG.roomInactiveThresholdMs; // 30 minutes
    
    for (const [roomCode, room] of this.rooms.entries()) {
      if (now - room.lastUpdate > inactiveThreshold) {
        console.log(`🧹 Cleaning up inactive room: ${roomCode}`);
        this.rooms.delete(roomCode);
      }
    }
  }

  // Get room count
  getRoomCount() {
    return this.rooms.size;
  }

  // Get total player count
  getTotalPlayerCount() {
    let total = 0;
    for (const room of this.rooms.values()) {
      total += room.players.length;
    }
    return total;
  }
}

module.exports = RoomManager;