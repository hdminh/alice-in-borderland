const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const path = require('path');
const CONFIG = require('./config.js');

// Import modules
const RoomManager = require('./modules/RoomManager.js');
const QuestionManager = require('./modules/QuestionManager.js');
const GameLogic = require('./modules/GameLogic.js');
const RedLightGreenLightGame = require('./modules/RedLightGreenLightGame.js');
const SocketHandlers = require('./modules/SocketHandlers.js');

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
app.use(express.static(path.join(__dirname, '..')));

// Initialize modules
const roomManager = new RoomManager();
const questionManager = new QuestionManager();
const gameLogic = new GameLogic(roomManager, questionManager);
const redLightGreenLightGame = new RedLightGreenLightGame(roomManager);
const socketHandlers = new SocketHandlers(io, roomManager, gameLogic, questionManager, redLightGreenLightGame);

// Log initial question counts
const questionCounts = questionManager.getQuestionCounts();
console.log(`📚 Loaded ${questionCounts.total} questions (Easy: ${questionCounts.easy}, Medium: ${questionCounts.medium}, Hard: ${questionCounts.hard})`);

// Socket connection handling
io.on('connection', (socket) => {
    socketHandlers.initializeHandlers(socket);
});

// API Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'index.html'));
});

// API endpoint to get room info
app.get('/api/rooms', (req, res) => {
    const activeRooms = roomManager.getActiveRooms();
    res.json(activeRooms);
});

// API endpoint to get server stats
app.get('/api/stats', (req, res) => {
    const stats = {
        totalRooms: roomManager.getRoomCount(),
        totalPlayers: roomManager.getTotalPlayerCount(),
        activeRooms: roomManager.getActiveRooms().length,
        questionCounts: questionManager.getQuestionCounts(),
        activeRedLightGreenLightGames: redLightGreenLightGame.getActiveGames().length,
        uptime: process.uptime(),
        memoryUsage: process.memoryUsage()
    };
    res.json(stats);
});

// API endpoint to reload questions (for development)
app.post('/api/reload-questions', (req, res) => {
    try {
        const counts = questionManager.reloadQuestions();
        res.json({ success: true, counts });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Cleanup tasks
setInterval(() => {
    // Room cleanup is handled by RoomManager internally
    // Clean up finished Red Light Green Light games
    redLightGreenLightGame.cleanupFinishedGames();
}, CONFIG.cleanupIntervalMs || 5 * 60 * 1000); // 5 minutes

// Server startup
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
    console.log(`📊 Server stats available at: http://localhost:${PORT}/api/stats`);
    console.log(`🏠 Room list available at: http://localhost:${PORT}/api/rooms`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('🛑 Server shutting down...');
    server.close(() => {
        console.log('✅ Server closed');
    });
});

process.on('SIGINT', () => {
    console.log('\n🛑 Server shutting down...');
    server.close(() => {
        console.log('✅ Server closed');
        process.exit(0);
    });
});

// Export for testing purposes
module.exports = {
    app,
    server,
    io,
    roomManager,
    questionManager,
    gameLogic,
    redLightGreenLightGame,
    socketHandlers
};