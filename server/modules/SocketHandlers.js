class SocketHandlers {
  constructor(io, roomManager, gameLogic, questionManager, redLightGreenLightGame) {
    this.io = io;
    this.roomManager = roomManager;
    this.gameLogic = gameLogic;
    this.questionManager = questionManager;
    this.redLightGreenLightGame = redLightGreenLightGame;
  }

  // Initialize socket event handlers
  initializeHandlers(socket) {
    console.log('User connected:', socket.id);

    // Room management events
    socket.on('createRoom', (data) => this.handleCreateRoom(socket, data));
    socket.on('joinRoom', (data) => this.handleJoinRoom(socket, data));
    socket.on('rejoinRoom', (data) => this.handleRejoinRoom(socket, data));
    socket.on('leaveRoom', () => this.handleLeaveRoom(socket));
    socket.on('getRoomList', () => this.handleGetRoomList(socket));
    socket.on('updateGameMode', (data) => this.handleUpdateGameMode(socket, data));

    // Dead or Alive game events
    socket.on('startGame', () => this.handleStartGame(socket));
    socket.on('playerChoice', (data) => this.handlePlayerChoice(socket, data));
    socket.on('requestRoundResult', () => this.handleRequestRoundResult(socket));
    socket.on('returnToWaiting', () => this.handleReturnToWaiting(socket));

    // Red Light Green Light game events
    socket.on('startRedLightGreenLight', (data) => this.handleStartRedLightGreenLight(socket, data));
    socket.on('playerPositionUpdate', (data) => this.handlePlayerPositionUpdate(socket, data));
    socket.on('playerEliminated', (data) => this.handlePlayerEliminated(socket, data));
    socket.on('playerFinished', (data) => this.handlePlayerFinished(socket, data));
    socket.on('allPlayersEliminated', (data) => this.handleAllPlayersEliminated(socket, data));

    // Chat events
    socket.on('sendChat', (data) => this.handleSendChat(socket, data));

    // Connection events
    socket.on('disconnect', () => this.handleDisconnect(socket));
  }

  // Handle create room
  handleCreateRoom(socket, data) {
    const { playerName, roomType = 'public', password = null, gameMode = 'dead_or_alive' } = data || {};
    
    if (!playerName?.trim()) {
      socket.emit('error', { message: 'Tên người chơi không hợp lệ!' });
      return;
    }

    const result = this.roomManager.createRoom(playerName.trim(), roomType, password, gameMode);
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }

    const { room, hostId } = result;
    
    // Set socket properties
    socket.roomCode = room.roomCode;
    socket.playerId = hostId;
    socket.join(room.roomCode);
    
    // Map player to socket
    this.roomManager.mapPlayerToSocket(hostId, socket.id);
    
    const player = room.players.find(p => p.id === hostId);
    socket.emit('roomCreated', { 
      success: true,
      roomCode: room.roomCode, 
      player: player,
      room: room 
    });
    this.io.emit('roomListUpdated', this.roomManager.getActiveRooms());
    
    console.log(`🏠 Room created: ${room.roomCode} by ${playerName}`);
  }

  // Handle join room
  handleJoinRoom(socket, data) {
    const { playerName, roomCode, password = null } = data || {};
    
    if (!playerName?.trim() || !roomCode?.trim()) {
      socket.emit('error', { message: 'Thông tin không hợp lệ!' });
      return;
    }

    const result = this.roomManager.joinRoom(playerName.trim(), roomCode.trim().toUpperCase(), password);
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }

    const { room, playerId } = result;
    
    // Set socket properties
    socket.roomCode = room.roomCode;
    socket.playerId = playerId;
    socket.join(room.roomCode);
    
    // Map player to socket
    this.roomManager.mapPlayerToSocket(playerId, socket.id);
    
    const player = room.players.find(p => p.id === playerId);
    socket.emit('joinRoomResult', { 
      success: true,
      player: player,
      room: room 
    });
    socket.to(room.roomCode).emit('playerJoined', { 
      player: player,
      room: room 
    });
    this.io.emit('roomListUpdated', this.roomManager.getActiveRooms());
    
    console.log(`👥 ${playerName} joined room: ${room.roomCode}`);
  }

  // Handle rejoin room
  handleRejoinRoom(socket, data) {
    const { playerName, playerId, roomCode } = data || {};
    
    if (!playerName?.trim() || !playerId || !roomCode?.trim()) {
      socket.emit('error', { message: 'Thông tin không hợp lệ!' });
      return;
    }

    const result = this.roomManager.rejoinRoom(playerName.trim(), playerId, roomCode.trim().toUpperCase());
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }

    const { room } = result;
    
    // Set socket properties
    socket.roomCode = room.roomCode;
    socket.playerId = playerId;
    socket.join(room.roomCode);
    
    // Map player to socket
    this.roomManager.mapPlayerToSocket(playerId, socket.id);
    
    socket.emit('roomRejoined', { room, playerId });
    socket.to(room.roomCode).emit('playerRejoined', { room, playerId });
    
    console.log(`🔄 ${playerName} rejoined room: ${room.roomCode}`);
  }

  // Handle leave room
  handleLeaveRoom(socket) {
    if (!socket.roomCode || !socket.playerId) return;
    
    const result = this.roomManager.handlePlayerLeave(socket.roomCode, socket.playerId);
    if (!result) return;
    
    this.roomManager.unmapPlayerFromSocket(socket.playerId);
    
    if (result.roomDeleted) {
      this.io.emit('roomListUpdated', this.roomManager.getActiveRooms());
      console.log(`🗑️ Room deleted: ${socket.roomCode}`);
    } else {
      socket.to(socket.roomCode).emit('playerLeft', { room: result.room, playerId: socket.playerId });
      this.io.emit('roomListUpdated', this.roomManager.getActiveRooms());
    }
    
    socket.leave(socket.roomCode);
    socket.roomCode = null;
    socket.playerId = null;
  }

  // Handle get room list
  handleGetRoomList(socket) {
    socket.emit('roomListUpdated', this.roomManager.getActiveRooms());
  }

  // Handle update game mode
  handleUpdateGameMode(socket, data) {
    const { gameMode } = data || {};
    if (!socket.roomCode || !socket.playerId) return;
    
    const result = this.roomManager.updateGameMode(socket.roomCode, gameMode, socket.playerId);
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }
    
    this.io.to(socket.roomCode).emit('gameModeUpdated', { room: result.room });
    this.io.emit('roomListUpdated', this.roomManager.getActiveRooms());
  }

  // Handle start Dead or Alive game
  handleStartGame(socket) {
    if (!socket.roomCode || !socket.playerId) return;
    
    const result = this.gameLogic.startGame(socket.roomCode, socket.playerId);
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }
    
    // Start first round
    const roundResult = this.gameLogic.startRound(socket.roomCode);
    if (roundResult.error) {
      socket.emit('error', { message: roundResult.error });
      return;
    }
    
    this.io.to(socket.roomCode).emit('roundStarted', { 
      round: roundResult.room.round,
      maxRounds: roundResult.room.maxRounds,
      hints: roundResult.room.hints,
      questionText: roundResult.room.questionText
    });
    this.io.emit('roomListUpdated', this.roomManager.getActiveRooms());
  }

  // Handle player choice in Dead or Alive
  handlePlayerChoice(socket, data) {
    const { doorNumber } = data || {};
    if (!socket.roomCode || !socket.playerId) return;
    
    const result = this.gameLogic.handlePlayerChoice(socket.roomCode, socket.playerId, doorNumber);
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }
    
    this.io.to(socket.roomCode).emit('playerMadeChoice', { room: result.room, playerId: socket.playerId, choice: doorNumber });
  }

  // Handle request round result
  handleRequestRoundResult(socket) {
    if (!socket.roomCode) return;
    
    const result = this.gameLogic.endRound(socket.roomCode);
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }
    
    this.io.to(socket.roomCode).emit('roundEnded', {
      correctDoor: result.room.correctDoor,
      survivors: result.survivors.map(p => ({ id: p.id, name: p.name })),
      casualties: result.eliminated.map(p => ({ id: p.id, name: p.name })),
      allDead: result.survivors.length === 0
    });
    
    if (result.shouldEndGame) {
      const endResult = this.gameLogic.endGame(socket.roomCode);
      this.io.to(socket.roomCode).emit('gameEnded', {
        room: endResult.room,
        survivors: endResult.survivors,
        eliminated: endResult.eliminated,
        message: endResult.message
      });
    }
  }

  // Handle return to waiting
  handleReturnToWaiting(socket) {
    if (!socket.roomCode) return;
    
    const result = this.gameLogic.returnToWaiting(socket.roomCode);
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }
    
    this.io.to(socket.roomCode).emit('returnedToWaiting', { room: result.room });
    this.io.emit('roomListUpdated', this.roomManager.getActiveRooms());
  }

  // Handle start Red Light Green Light game
  handleStartRedLightGreenLight(socket, data) {
    console.log('🎮 handleStartRedLightGreenLight called!', { data, socketId: socket.id, playerId: socket.playerId, roomCode: socket.roomCode });
    
    const { roomId } = data || {};
    const roomCode = roomId || socket.roomCode;
    
    if (!roomCode || !socket.playerId) {
      console.log('❌ Missing roomCode or playerId', { roomCode, playerId: socket.playerId });
      return;
    }
    
    console.log('🚀 Starting Red Light Green Light game...');
    const result = this.redLightGreenLightGame.startGame(roomCode, socket.playerId);
    if (result.error) {
      console.log('❌ Error starting game:', result.error);
      socket.emit('error', { message: result.error });
      return;
    }
    
    console.log('✅ Game started successfully, broadcasting to room:', socket.roomCode);
    this.io.to(socket.roomCode).emit('redLightGreenLightStarted', { room: result.room });
    this.io.emit('roomListUpdated', this.roomManager.getActiveRooms());
  }

  // Handle player position update in Red Light Green Light
  handlePlayerPositionUpdate(socket, data) {
    const { roomId, playerId, position } = data || {};
    const roomCode = roomId || socket.roomCode;
    
    if (!roomCode || !playerId || !position) return;
    
    // Broadcast position update to all players in room except sender
    socket.to(roomCode).emit('playerPositionUpdate', {
      playerId,
      position
    });
  }

  // Handle player eliminated in Red Light Green Light
  handlePlayerEliminated(socket, data) {
    const { roomId, playerId, eliminatedBy } = data || {};
    const roomCode = roomId || socket.roomCode;
    
    if (!roomCode) return;
    
    const result = this.redLightGreenLightGame.handlePlayerElimination(roomCode, playerId, eliminatedBy);
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }
    
    // Broadcast elimination to all players in room
    this.io.to(roomCode).emit('playerEliminated', { playerId, eliminatedBy, room: result.room });
  }

  // Handle player finished in Red Light Green Light
  handlePlayerFinished(socket, data) {
    const { roomId, playerId } = data || {};
    const roomCode = roomId || socket.roomCode;
    
    if (!roomCode) return;
    
    const result = this.redLightGreenLightGame.handlePlayerFinish(roomCode, playerId);
    if (result.error) {
      socket.emit('error', { message: result.error });
      return;
    }
    
    this.io.to(socket.roomCode).emit('playerFinished', { playerId });
    
    if (result.shouldEndGame) {
      const endResult = this.redLightGreenLightGame.endGame(roomCode);
      this.io.to(socket.roomCode).emit('redLightGreenLightEnded', {
        room: endResult.room,
        survivors: endResult.survivors,
        eliminated: endResult.eliminated
      });
    }
  }

  // Handle all players eliminated in Red Light Green Light
  handleAllPlayersEliminated(socket, data) {
    const { roomId } = data || {};
    const roomCode = roomId || socket.roomCode;
    
    if (!roomCode) return;
    
    const room = this.roomManager.getRoom(roomCode);
    if (!room) return;
    
    // End the game immediately
    room.gameState = 'finished';
    room.lastUpdate = Date.now();
    
    // Broadcast game ended to all players
    this.io.to(roomCode).emit('redLightGreenLightEnded', {
      room,
      reason: 'allEliminated',
      message: 'Tất cả người chơi đã bị loại!'
    });
  }

  // Handle send chat message
  handleSendChat(socket, data) {
    const { roomId, text } = data || {};
    const roomCode = roomId || socket.roomCode;
    
    if (!roomCode || !socket.playerId || !text?.trim()) return;
    
    const room = this.roomManager.getRoom(roomCode);
    if (!room) return;
    
    const player = room.players.find(p => p.id === socket.playerId);
    if (!player) return;
    
    const message = {
      id: Date.now().toString(),
      playerId: socket.playerId,
      playerName: player.name,
      text: text.trim(),
      timestamp: Date.now()
    };
    
    this.io.to(roomCode).emit('chatMessage', message);
  }

  // Handle disconnect
  handleDisconnect(socket) {
    console.log('User disconnected:', socket.id);
    
    if (socket.roomCode && socket.playerId) {
      // When user disconnects (reload page, close browser), remove them from room completely
      const result = this.roomManager.handlePlayerLeave(socket.roomCode, socket.playerId);
      
      this.roomManager.unmapPlayerFromSocket(socket.playerId);
      
      if (result) {
        if (result.roomDeleted) {
          console.log(`🗑️ Room deleted due to disconnect: ${socket.roomCode}`);
          this.io.emit('roomListUpdated', this.roomManager.getActiveRooms());
        } else {
          socket.to(socket.roomCode).emit('playerLeft', { 
            room: result.room, 
            playerId: socket.playerId 
          });
          this.io.emit('roomListUpdated', this.roomManager.getActiveRooms());
        }
      }
    }
  }
}

module.exports = SocketHandlers;