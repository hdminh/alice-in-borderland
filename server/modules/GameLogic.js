class GameLogic {
  constructor(roomManager, questionManager) {
    this.roomManager = roomManager;
    this.questionManager = questionManager;
  }

  // Generate strategic door choice with hints
  generateStrategicDoor(room) {
    const directions = ['left', 'forward', 'right'];
    const doorNumbers = [1, 2, 3];
    
    // Create hints based on patterns
    const hints = {
      1: directions[Math.floor(Math.random() * directions.length)],
      2: directions[Math.floor(Math.random() * directions.length)],
      3: directions[Math.floor(Math.random() * directions.length)]
    };
    
    // Ensure at least one hint is different to create strategy
    if (hints[1] === hints[2] && hints[2] === hints[3]) {
      hints[Math.floor(Math.random() * 3) + 1] = directions[(directions.indexOf(hints[1]) + 1) % 3];
    }
    
    // Choose correct door with some logic
    let correctDoor;
    const hintCounts = {};
    Object.values(hints).forEach(hint => {
      hintCounts[hint] = (hintCounts[hint] || 0) + 1;
    });
    
    // Strategy: correct door is often the one with unique hint or most common hint
    const uniqueHints = Object.keys(hintCounts).filter(hint => hintCounts[hint] === 1);
    if (uniqueHints.length > 0 && Math.random() < 0.6) {
      // 60% chance correct door has unique hint
      const uniqueHint = uniqueHints[Math.floor(Math.random() * uniqueHints.length)];
      correctDoor = Object.keys(hints).find(door => hints[door] === uniqueHint);
    } else {
      // Otherwise, random or most common
      const mostCommonHint = Object.keys(hintCounts).reduce((a, b) => 
        hintCounts[a] > hintCounts[b] ? a : b
      );
      const doorsWithCommonHint = Object.keys(hints).filter(door => hints[door] === mostCommonHint);
      correctDoor = doorsWithCommonHint[Math.floor(Math.random() * doorsWithCommonHint.length)];
    }
    
    return {
      hints,
      correctDoor: parseInt(correctDoor)
    };
  }

  // Start a new round
  startRound(roomCode) {
    const room = this.roomManager.getRoom(roomCode);
    if (!room || room.gameState !== 'playing') {
      return { error: 'Room not found or not in playing state' };
    }
    
    room.round += 1;
    
    // Select question for this round
    const questions = this.questionManager.selectQuestions();
    const currentQuestion = questions[(room.round - 1) % questions.length];
    
    if (currentQuestion) {
      room.questionText = currentQuestion.question;
      // Generate strategic doors based on question options
      const doorData = this.generateStrategicDoor(room);
      room.hints = doorData.hints;
      room.correctDoor = doorData.correctDoor;
    } else {
      // Fallback if no questions available
      room.questionText = 'Choose the correct door to survive!';
      const doorData = this.generateStrategicDoor(room);
      room.hints = doorData.hints;
      room.correctDoor = doorData.correctDoor;
    }
    
    // Reset player choices
    room.playerChoices = {};
    room.lastUpdate = Date.now();
    
    return { room };
  }

  // End current round and determine survivors
  endRound(roomCode) {
    const room = this.roomManager.getRoom(roomCode);
    if (!room || room.gameState !== 'playing') {
      return { error: 'Room not found or not in playing state' };
    }
    
    // Determine who survives
    const survivors = [];
    const eliminated = [];
    
    room.players.forEach(player => {
      if (!player.isAlive) return; // Already dead
      
      const choice = room.playerChoices[player.id];
      if (choice === room.correctDoor) {
        survivors.push(player);
      } else {
        player.isAlive = false;
        eliminated.push(player);
      }
    });
    
    room.lastUpdate = Date.now();
    
    // Check if game should end
    const aliveCount = room.players.filter(p => p.isAlive).length;
    const shouldEndGame = aliveCount <= 1 || room.round >= room.maxRounds;
    
    return {
      room,
      survivors,
      eliminated,
      shouldEndGame,
      aliveCount
    };
  }

  // End the game
  endGame(roomCode, message = 'Game Over!') {
    const room = this.roomManager.getRoom(roomCode);
    if (!room) {
      return { error: 'Room not found' };
    }
    
    room.gameState = 'finished';
    room.lastUpdate = Date.now();
    
    const survivors = room.players.filter(p => p.isAlive);
    const eliminated = room.players.filter(p => !p.isAlive);
    
    return {
      room,
      message,
      survivors,
      eliminated
    };
  }

  // Start the game
  startGame(roomCode, hostId) {
    const room = this.roomManager.getRoom(roomCode);
    if (!room) {
      return { error: 'Room not found' };
    }
    
    const host = room.players.find(p => p.id === hostId);
    if (!host || !host.isHost) {
      return { error: 'Only host can start the game' };
    }
    
    // Allow single player for testing/practice
    // if (room.players.length < 2) {
    //   return { error: 'Need at least 2 players to start' };
    // }
    
    if (room.gameState !== 'waiting') {
      return { error: 'Game is not in waiting state' };
    }
    
    // Reset game state
    room.gameState = 'playing';
    room.round = 0;
    room.players.forEach(p => {
      p.isAlive = true;
    });
    room.playerChoices = {};
    room.hints = {};
    room.questionText = '';
    room.correctDoor = null;
    room.lastUpdate = Date.now();
    
    return { room };
  }

  // Handle player choice
  handlePlayerChoice(roomCode, playerId, doorNumber) {
    const room = this.roomManager.getRoom(roomCode);
    if (!room || room.gameState !== 'playing') {
      return { error: 'Room not found or not in playing state' };
    }
    
    const player = room.players.find(p => p.id === playerId);
    if (!player || !player.isAlive) {
      return { error: 'Player not found or not alive' };
    }
    
    if (![1, 2, 3].includes(doorNumber)) {
      return { error: 'Invalid door number' };
    }
    
    room.playerChoices[playerId] = doorNumber;
    room.lastUpdate = Date.now();
    
    return { room };
  }

  // Return to waiting state
  returnToWaiting(roomCode) {
    const room = this.roomManager.getRoom(roomCode);
    if (!room) {
      return { error: 'Room not found' };
    }
    
    room.gameState = 'waiting';
    room.round = 0;
    room.players.forEach(p => {
      p.isAlive = true;
    });
    room.playerChoices = {};
    room.hints = {};
    room.questionText = '';
    room.correctDoor = null;
    room.lastUpdate = Date.now();
    
    return { room };
  }

  // Get game statistics
  getGameStats(roomCode) {
    const room = this.roomManager.getRoom(roomCode);
    if (!room) {
      return { error: 'Room not found' };
    }
    
    const totalPlayers = room.players.length;
    const alivePlayers = room.players.filter(p => p.isAlive).length;
    const eliminatedPlayers = totalPlayers - alivePlayers;
    const currentRound = room.round;
    const maxRounds = room.maxRounds;
    
    return {
      totalPlayers,
      alivePlayers,
      eliminatedPlayers,
      currentRound,
      maxRounds,
      gameState: room.gameState,
      gameMode: room.gameMode
    };
  }
}

module.exports = GameLogic;