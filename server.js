const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const CONFIG = require('./config.js');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('.'));

// In-memory storage for rooms
const rooms = new Map();
const playerSockets = new Map(); // Map player ID to socket ID

// Clean up old rooms every 5 minutes
setInterval(() => {
    const now = Date.now();
    for (const [roomCode, room] of rooms.entries()) {
        if (now - room.lastUpdate > CONFIG.roomInactivityThresholdMs) { // 1 hour
            rooms.delete(roomCode);
            io.to(roomCode).emit('roomClosed', { message: 'Phòng đã bị đóng do không hoạt động.' });
        }
    }
}, CONFIG.cleanupIntervalMs); // 5 minutes

// Generate unique room code
function generateRoomCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let result = '';
    do {
        result = '';
        for (let i = 0; i < 6; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
    } while (rooms.has(result));
    return result;
}

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    // Create room
    socket.on('createRoom', (data) => {
        const { playerName, roomType = 'public', password = null } = data;
        const roomCode = generateRoomCode();
        
        const player = {
            id: uuidv4(),
            name: playerName,
            socketId: socket.id,
            isHost: true,
            isAlive: true,
            choice: null
        };

        // Load Q&A config
        let QA_CONFIG = { questions: [] };
        try {
            const raw = fs.readFileSync(path.join(__dirname, 'questions.json'), 'utf8');
            QA_CONFIG = JSON.parse(raw);
        } catch (e) {
            console.error('Cannot load questions.json, fallback to default:', e.message);
        }

        const room = {
            roomCode,
            players: [player],
            gameState: 'waiting',
            currentRound: 1,
            maxRounds: CONFIG.maxRounds,
            correctDoor: null,
            lastUpdate: Date.now(),
            hostId: player.id,
            isPrivate: roomType === 'private',
            password: roomType === 'private' ? password : null,
            roundResolved: false,
            chatMessages: [],
            questions: QA_CONFIG.questions
        };

        rooms.set(roomCode, room);
        playerSockets.set(player.id, socket.id);
        
        socket.join(roomCode);
        socket.roomCode = roomCode;
        socket.playerId = player.id;

        socket.emit('roomCreated', {
            success: true,
            roomCode,
            player,
            room
        });

        // Gửi lịch sử chat ban đầu cho host
        socket.emit('chatHistory', room.chatMessages || []);

        // Broadcast updated room list
        io.emit('roomListUpdated', Array.from(rooms.values()).filter(r => 
            r.gameState === 'waiting' || r.gameState === 'playing'
        ));
    });

    // Join room
    socket.on('joinRoom', (data) => {
        const { playerName, roomCode, password = null } = data;
        const room = rooms.get(roomCode.toUpperCase());

        if (!room) {
            socket.emit('joinRoomResult', {
                success: false,
                message: 'Không tìm thấy phòng với mã này!'
            });
            return;
        }

        // Check password for private rooms
        if (room.isPrivate && room.password !== password) {
            socket.emit('joinRoomResult', {
                success: false,
                message: 'Mật khẩu không đúng!'
            });
            return;
        }

        if (room.gameState === 'result') {
            socket.emit('joinRoomResult', {
                success: false,
                message: 'Trò chơi đã kết thúc! Vui lòng đợi phòng mới.'
            });
            return;
        }

        if (room.players.length >= 20) {
            socket.emit('joinRoomResult', {
                success: false,
                message: 'Phòng đã đầy!'
            });
            return;
        }

        if (room.players.some(p => p.name === playerName)) {
            socket.emit('joinRoomResult', {
                success: false,
                message: 'Tên này đã được sử dụng trong phòng!'
            });
            return;
        }

        const player = {
            id: uuidv4(),
            name: playerName,
            socketId: socket.id,
            isHost: false,
            isAlive: room.gameState === 'waiting',
            choice: null
        };

        room.players.push(player);
        room.lastUpdate = Date.now();
        playerSockets.set(player.id, socket.id);
        
        socket.join(roomCode.toUpperCase());
        socket.roomCode = roomCode.toUpperCase();
        socket.playerId = player.id;

        socket.emit('joinRoomResult', {
            success: true,
            player,
            room
        });

        // Gửi lịch sử chat cho người mới vào
        socket.emit('chatHistory', room.chatMessages || []);

        // Notify all players in room
        io.to(roomCode.toUpperCase()).emit('playerJoined', {
            player,
            room
        });

        // Broadcast updated room list
        io.emit('roomListUpdated', Array.from(rooms.values()).filter(r => 
            r.gameState === 'waiting' || r.gameState === 'playing'
        ));
    });

    // Start game
    socket.on('startGame', () => {
        const room = rooms.get(socket.roomCode);
        if (!room || !socket.playerId) return;

        const player = room.players.find(p => p.id === socket.playerId);
        if (!player || !player.isHost || room.players.length < 2) return;

        room.gameState = 'playing';
        room.currentRound = 1;
        room.lastUpdate = Date.now();
        room.roundResolved = false;

        // Reset all players
        room.players.forEach(p => {
            p.isAlive = true;
            p.choice = null;
        });

        io.to(socket.roomCode).emit('gameStarted', { room });
        
        // Start first round
        startRound(socket.roomCode);
    });

    // Player choice
    socket.on('playerChoice', (data) => {
        const { doorNumber } = data;
        const room = rooms.get(socket.roomCode);
        if (!room || !socket.playerId) return;

        const player = room.players.find(p => p.id === socket.playerId);
        if (!player || !player.isAlive || room.gameState !== 'playing') return;

        player.choice = doorNumber;
        room.lastUpdate = Date.now();

        io.to(socket.roomCode).emit('playerMadeChoice', {
            playerId: player.id,
            playerName: player.name,
            choice: doorNumber
        });
    });

    // Handle request for round result (after countdown)
    socket.on('requestRoundResult', () => {
        const room = rooms.get(socket.roomCode);
        if (!room || room.gameState !== 'playing') return;
        // Only host can request end of round
        const player = room.players.find(p => p.id === socket.playerId);
        if (!player || !player.isHost) return;
        // Guard: process only once per round
        if (room.roundResolved) return;
        room.roundResolved = true;
        endRound(socket.roomCode);
    });

    // Leave room
    socket.on('leaveRoom', () => {
        handlePlayerLeave(socket);
    });

    // Leave room during game (player dies)
    socket.on('leaveGameRoom', () => {
        const room = rooms.get(socket.roomCode);
        if (!room || !socket.playerId) return;

        const player = room.players.find(p => p.id === socket.playerId);
        if (!player) return;

        // Mark player as dead
        player.isAlive = false;
        room.lastUpdate = Date.now();

        console.log(`Player ${player.name} left game and marked as dead in room ${socket.roomCode}`);

        // Notify all players in room
        io.to(socket.roomCode).emit('playerDiedInGame', {
            playerId: player.id,
            playerName: player.name,
            room
        });

        // Don't remove from room, just mark as dead
        // Player can still spectate
    });

    // Rejoin room (for session restoration)
    socket.on('rejoinRoom', ({ playerName, playerId, roomCode }) => {
        const room = rooms.get(roomCode);
        if (!room) {
            socket.emit('rejoinFailed', { reason: 'Room not found' });
            return;
        }

        const existingPlayer = room.players.find(p => p.id === playerId);
        if (!existingPlayer) {
            socket.emit('rejoinFailed', { reason: 'Player not found in room' });
            return;
        }

        // Update player's socket and status
        existingPlayer.name = playerName || existingPlayer.name;
        existingPlayer.disconnected = false;
        playerSockets.set(existingPlayer.id, socket.id);

        // Attach room and player info to socket
        socket.roomCode = roomCode;
        socket.playerId = existingPlayer.id;
        socket.join(roomCode);

        // Notify and send room state
        io.to(roomCode).emit('playerReconnected', { playerId: existingPlayer.id, playerName: existingPlayer.name });
        socket.emit('rejoinSuccess', { room });
    });

    // Get room list
    socket.on('getRoomList', () => {
        const activeRooms = Array.from(rooms.values()).filter(r => 
            r.gameState === 'waiting' || r.gameState === 'playing'
        );
        socket.emit('roomListUpdated', activeRooms);
    });

    // Handle chat message
    socket.on('sendChat', ({ roomId, text }) => {
        const room = rooms.get(roomId || socket.roomCode);
        if (!room || !socket.playerId) return;
        const player = room.players.find(p => p.id === socket.playerId);
        if (!player) return;
        const msg = { sender: player.name, text, ts: Date.now() };
        room.chatMessages = room.chatMessages || [];
        room.chatMessages.push(msg);
        io.to(room.roomCode).emit('chatMessage', msg);
    });

    // Handle disconnect
    socket.on('disconnect', () => {
        const room = rooms.get(socket.roomCode);
        if (room && room.gameState === 'waiting') {
            // Nếu đang ở phòng chờ, rời phòng hẳn để không giữ người chơi trong room
            handlePlayerLeave(socket);
        } else {
            // Đang chơi: chỉ đánh dấu tạm thời để có thể spectate khi vào lại
            handlePlayerDisconnect(socket);
        }
    });
});

// Generate strategic door choice with hints
function generateStrategicDoor(room) {
    const directions = ['left', 'forward', 'right'];
    const doorNumbers = [1, 2, 3];
    
    // Create hints based on patterns
    const hints = {
        1: '', // left
        2: '', // forward  
        3: ''  // right
    };
    
    let correctDoor;
    
    if (room.currentRound === 1) {
        // First round: give subtle hints
        correctDoor = Math.floor(Math.random() * 3) + 1;
        hints[1] = 'Âm thanh yên tĩnh';
        hints[2] = 'Có tiếng gió nhẹ';
        hints[3] = 'Cảm giác ấm áp';
        
        // Make the correct door hint more positive
        if (correctDoor === 1) hints[1] = 'Âm thanh an toàn';
        if (correctDoor === 2) hints[2] = 'Gió mát dễ chịu';
        if (correctDoor === 3) hints[3] = 'Ánh sáng ấm áp';
    } else {
        // Subsequent rounds: create logical patterns
        const prevCorrect = room.previousCorrectDoor || 1;
        
        // Pattern logic: avoid same door twice in a row, but create learnable patterns
        const availableDoors = doorNumbers.filter(d => d !== prevCorrect);
        
        if (room.currentRound === 2) {
            // Round 2: opposite direction tendency
            correctDoor = prevCorrect === 1 ? 3 : (prevCorrect === 3 ? 1 : Math.floor(Math.random() * 2) === 0 ? 1 : 3);
        } else {
            // Round 3: forward if previous was left/right, or random from sides if previous was forward
            correctDoor = prevCorrect === 2 ? (Math.floor(Math.random() * 2) === 0 ? 1 : 3) : 2;
        }
        
        // Generate contextual hints
        hints[1] = room.currentRound === 2 ? 'Đường cũ, dấu vết' : 'Hơi thở lạnh';
        hints[2] = room.currentRound === 2 ? 'Con đường thẳng' : 'Ánh sáng xa';
        hints[3] = room.currentRound === 2 ? 'Hướng mới, khác lạ' : 'Tiếng vọng';
        
        // Enhance correct door hint
        if (correctDoor === 1) hints[1] = room.currentRound === 2 ? 'Đường quen thuộc' : 'Hơi thở trong lành';
        if (correctDoor === 2) hints[2] = room.currentRound === 2 ? 'Đường thẳng tắt' : 'Ánh sáng dẫn lối';
        if (correctDoor === 3) hints[3] = room.currentRound === 2 ? 'Hướng đối lập an toàn' : 'Tiếng vọng êm ái';
    }
    
    return { correctDoor, hints };
}

// Start a round
function startRound(roomCode) {
    const room = rooms.get(roomCode);
    if (!room) {
        console.log(`Cannot start round: Room ${roomCode} not found`);
        return;
    }
    room.roundResolved = false; // reset guard for new round

    const q = room.questions && room.questions[room.currentRound - 1];
    if (!q) {
        console.log('No question for this round, ending game');
        endGame(roomCode, 'Không có câu hỏi cho vòng này');
        return;
    }

    // Map answers to doors: 1-left, 2-forward, 3-right
    const hints = {
        1: q.answers[0]?.text || '',
        2: q.answers[1]?.text || '',
        3: q.answers[2]?.text || ''
    };
    room.correctDoor = q.correctIndex; // 1-based index
    room.lastUpdate = Date.now();

    // Reset choices
    room.players.forEach(p => {
        if (p.isAlive) {
            p.choice = null;
        }
    });

    io.to(roomCode).emit('roundStarted', {
        round: room.currentRound,
        maxRounds: room.maxRounds,
        hints: hints,
        questionText: q.text
    });

    // Server không tự động kết thúc round, chỉ chờ client request
}

// End a round
function endRound(roomCode) {
    const room = rooms.get(roomCode);
    if (!room || room.gameState !== 'playing') return;

    const survivors = [];
    const casualties = [];

    room.players.forEach(player => {
        if (player.isAlive) {
            // If player didn't make a choice or chose wrong door, they die
            if (player.choice && player.choice === room.correctDoor) {
                survivors.push(player);
            } else {
                player.isAlive = false;
                casualties.push(player);
            }
        }
    });

    const allDead = survivors.length === 0;

    io.to(roomCode).emit('roundEnded', {
        correctDoor: room.correctDoor,
        survivors: survivors.map(p => ({ id: p.id, name: p.name })),
        casualties: casualties.map(p => ({ id: p.id, name: p.name })),
        allDead
    });

    // Advance to next round or end game
    if (room.currentRound >= room.maxRounds || allDead) {
        const message = allDead ? 'Không ai sống sót!' : 'Hoàn thành tất cả vòng!';
        endGame(roomCode, message);
    } else {
        room.currentRound += 1;
        room.roundResolved = false;
        setTimeout(() => startRound(roomCode), 2000);
    }
}

// End game
function endGame(roomCode, message) {
    const room = rooms.get(roomCode);
    if (!room) return;

    room.gameState = 'result';
    room.lastUpdate = Date.now();

    const survivors = room.players.filter(p => p.isAlive);

    io.to(roomCode).emit('gameEnded', {
        message,
        survivors: survivors.map(p => ({ id: p.id, name: p.name }))
    });
}

// Handle player leaving
function handlePlayerLeave(socket) {
    if (!socket.roomCode || !socket.playerId) return;

    const room = rooms.get(socket.roomCode);
    if (!room) return;

    // Remove player from room
    const playerIndex = room.players.findIndex(p => p.id === socket.playerId);
    if (playerIndex === -1) return;

    const leavingPlayer = room.players[playerIndex];
    room.players.splice(playerIndex, 1);
    playerSockets.delete(socket.playerId);

    // If host left, assign new host
    if (leavingPlayer.isHost && room.players.length > 0) {
        room.players[0].isHost = true;
        room.hostId = room.players[0].id;
    }

    room.lastUpdate = Date.now();

    // If no players left, delete room
    if (room.players.length === 0) {
        rooms.delete(socket.roomCode);
    } else {
        // Notify remaining players
        io.to(socket.roomCode).emit('playerLeft', {
            playerId: socket.playerId,
            playerName: leavingPlayer.name,
            room
        });
    }

    // Broadcast updated room list
    io.emit('roomListUpdated', Array.from(rooms.values()).filter(r => 
        r.gameState === 'waiting' || r.gameState === 'playing'
    ));

    socket.leave(socket.roomCode);
}

// Handle player disconnect (temporary)
function handlePlayerDisconnect(socket) {
    if (!socket.roomCode || !socket.playerId) return;

    const room = rooms.get(socket.roomCode);
    if (!room) return;

    const player = room.players.find(p => p.id === socket.playerId);
    if (!player) return;

    // Mark player as disconnected but keep in room
    player.disconnected = true;
    playerSockets.delete(socket.playerId);
    room.lastUpdate = Date.now();

    // Notify others in room (optional)
    io.to(socket.roomCode).emit('playerDisconnected', {
        playerId: socket.playerId,
        playerName: player.name,
        room
    });

    // Broadcast updated room list
    io.emit('roomListUpdated', Array.from(rooms.values()).filter(r => 
        r.gameState === 'waiting' || r.gameState === 'playing'
    ));

    socket.leave(socket.roomCode);
}

// Serve the main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// API endpoint to get room info
app.get('/api/rooms', (req, res) => {
    const activeRooms = Array.from(rooms.values()).filter(r => 
        r.gameState === 'waiting' || r.gameState === 'playing'
    );
    res.json(activeRooms);
});

const argvPortIndex = process.argv.indexOf('--port');
let cliPort = null;
if (argvPortIndex !== -1 && process.argv[argvPortIndex + 1]) {
    const parsed = parseInt(process.argv[argvPortIndex + 1], 10);
    if (!Number.isNaN(parsed)) cliPort = parsed;
}
const PORT = cliPort || process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`🚀 Alice in Borderland Game Server running on port ${PORT}`);
    console.log(`🌐 Access the game at: http://localhost:${PORT}`);
    console.log(`📱 For network access, use your IP address: http://[YOUR_IP]:${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('🛑 Server shutting down...');
    server.close(() => {
        console.log('✅ Server closed');
    });
});