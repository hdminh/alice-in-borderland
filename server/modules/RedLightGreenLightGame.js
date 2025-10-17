class RedLightGreenLightGame {
  constructor(roomManager) {
    this.roomManager = roomManager;
    this.activeGames = new Map(); // roomCode -> game state
  }

  // Start Red Light Green Light game
  startGame(roomCode, hostId) {
    const room = this.roomManager.getRoom(roomCode);
    if (!room) {
      return { error: 'Room not found' };
    }
    
    const host = room.players.find(p => p.id === hostId);
    if (!host || !host.isHost) {
      return { error: 'Only host can start the game' };
    }
    
    // Allow starting game from any state
    // if (room.gameState !== 'waiting') {
    //   return { error: 'Game is not in waiting state' };
    // }
    
    if (room.gameMode !== 'red_light_green_light') {
      return { error: 'Room is not in Red Light Green Light mode' };
    }
    
    // Allow single player for testing/practice
    // if (room.players.length < 2) {
    //   return { error: 'Need at least 2 players to start' };
    // }
    
    // Initialize game state
    room.gameState = 'playing';
    room.lastUpdate = Date.now();
    
    // Initialize Red Light Green Light specific data
    const gameState = {
      phase: 'preparation', // 'preparation', 'playing', 'results'
      lightState: 'waiting', // 'waiting', 'green', 'red'
      gameTimer: 0,
      roundTime: 30,
      survivors: [],
      eliminated: [],
      playerPositions: {},
      startTime: Date.now()
    };
    
    // Initialize player positions
    room.players.forEach((player, index) => {
      gameState.playerPositions[player.id] = {
        x: 50, // Start line
        y: 50 + (index * 60) // Vertical spacing
      };
    });
    
    this.activeGames.set(roomCode, gameState);
    
    return { room, gameState };
  }

  // Handle player elimination
  handlePlayerElimination(roomCode, playerId, eliminatedBy = 'redLight') {
    const room = this.roomManager.getRoom(roomCode);
    const gameState = this.activeGames.get(roomCode);
    
    if (!room || !gameState) {
      return { error: 'Game not found' };
    }
    
    const player = room.players.find(p => p.id === playerId);
    if (!player) {
      return { error: 'Player not found' };
    }
    
    // Add to eliminated list if not already eliminated
    if (!gameState.eliminated.includes(playerId)) {
      gameState.eliminated.push(playerId);
      player.isAlive = false;
    }
    
    room.lastUpdate = Date.now();
    
    return { room, gameState, eliminatedPlayer: player };
  }

  // Handle player finishing the race
  handlePlayerFinish(roomCode, playerId) {
    const room = this.roomManager.getRoom(roomCode);
    const gameState = this.activeGames.get(roomCode);
    
    if (!room || !gameState) {
      return { error: 'Game not found' };
    }
    
    const player = room.players.find(p => p.id === playerId);
    if (!player || !player.isAlive) {
      return { error: 'Player not found or not alive' };
    }
    
    // Add to survivors list if not already there
    if (!gameState.survivors.includes(playerId)) {
      gameState.survivors.push(playerId);
    }
    
    room.lastUpdate = Date.now();
    
    // Check if game should end
    const shouldEndGame = this.shouldEndGame(roomCode);
    
    return { room, gameState, finishedPlayer: player, shouldEndGame };
  }

  // Update player position
  updatePlayerPosition(roomCode, playerId, position) {
    const gameState = this.activeGames.get(roomCode);
    if (!gameState) {
      return { error: 'Game not found' };
    }
    
    if (!gameState.playerPositions[playerId]) {
      gameState.playerPositions[playerId] = { x: 50, y: 50 };
    }
    
    gameState.playerPositions[playerId] = {
      ...gameState.playerPositions[playerId],
      ...position
    };
    
    return { gameState };
  }

  // Change light state (for game master control)
  changeLightState(roomCode, lightState) {
    const gameState = this.activeGames.get(roomCode);
    if (!gameState) {
      return { error: 'Game not found' };
    }
    
    if (!['waiting', 'green', 'red'].includes(lightState)) {
      return { error: 'Invalid light state' };
    }
    
    gameState.lightState = lightState;
    
    return { gameState };
  }

  // Check if game should end
  shouldEndGame(roomCode) {
    const room = this.roomManager.getRoom(roomCode);
    const gameState = this.activeGames.get(roomCode);
    
    if (!room || !gameState) return false;
    
    const alivePlayers = room.players.filter(p => p.isAlive).length;
    const hasWinner = gameState.survivors.length > 0;
    const timeUp = gameState.gameTimer >= gameState.roundTime;
    const allEliminated = alivePlayers === 0;
    
    return hasWinner || timeUp || allEliminated;
  }

  // End the game
  endGame(roomCode) {
    const room = this.roomManager.getRoom(roomCode);
    const gameState = this.activeGames.get(roomCode);
    
    if (!room || !gameState) {
      return { error: 'Game not found' };
    }
    
    gameState.phase = 'results';
    room.gameState = 'finished';
    room.lastUpdate = Date.now();
    
    const survivors = room.players.filter(p => gameState.survivors.includes(p.id));
    const eliminated = room.players.filter(p => gameState.eliminated.includes(p.id));
    
    return {
      room,
      gameState,
      survivors,
      eliminated
    };
  }

  // Reset game to waiting state
  resetGame(roomCode) {
    const room = this.roomManager.getRoom(roomCode);
    if (!room) {
      return { error: 'Room not found' };
    }
    
    // Reset room state
    room.gameState = 'waiting';
    room.players.forEach(p => {
      p.isAlive = true;
    });
    room.lastUpdate = Date.now();
    
    // Remove game state
    this.activeGames.delete(roomCode);
    
    return { room };
  }

  // Get game state
  getGameState(roomCode) {
    const room = this.roomManager.getRoom(roomCode);
    const gameState = this.activeGames.get(roomCode);
    
    if (!room) {
      return { error: 'Room not found' };
    }
    
    return {
      room,
      gameState: gameState || null
    };
  }

  // Get game statistics
  getGameStats(roomCode) {
    const room = this.roomManager.getRoom(roomCode);
    const gameState = this.activeGames.get(roomCode);
    
    if (!room || !gameState) {
      return { error: 'Game not found' };
    }
    
    const totalPlayers = room.players.length;
    const alivePlayers = room.players.filter(p => p.isAlive).length;
    const eliminatedPlayers = gameState.eliminated.length;
    const survivors = gameState.survivors.length;
    const gameTime = Date.now() - gameState.startTime;
    
    return {
      totalPlayers,
      alivePlayers,
      eliminatedPlayers,
      survivors,
      gameTime,
      phase: gameState.phase,
      lightState: gameState.lightState,
      gameTimer: gameState.gameTimer,
      roundTime: gameState.roundTime
    };
  }

  // Update game timer
  updateGameTimer(roomCode, timer) {
    const gameState = this.activeGames.get(roomCode);
    if (!gameState) {
      return { error: 'Game not found' };
    }
    
    gameState.gameTimer = timer;
    
    // Check if time is up
    if (timer >= gameState.roundTime) {
      return this.endGame(roomCode);
    }
    
    return { gameState };
  }

  // Get all active Red Light Green Light games
  getActiveGames() {
    return Array.from(this.activeGames.keys());
  }

  // Clean up finished games
  cleanupFinishedGames() {
    const now = Date.now();
    const cleanupThreshold = 30 * 60 * 1000; // 30 minutes
    
    for (const [roomCode, gameState] of this.activeGames.entries()) {
      const room = this.roomManager.getRoom(roomCode);
      if (!room || (now - room.lastUpdate > cleanupThreshold && gameState.phase === 'results')) {
        console.log(`🧹 Cleaning up finished Red Light Green Light game: ${roomCode}`);
        this.activeGames.delete(roomCode);
      }
    }
  }
}

module.exports = RedLightGreenLightGame;