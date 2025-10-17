class GameRoom {
    constructor() {
        this.players = [];
        this.maxPlayers = 20;
        this.currentPlayer = null;
        this.isHost = false;
        this.gameState = 'welcome'; // welcome, waiting, playing, result
        this.currentRound = 1;
        this.maxRounds = 3;
        this.timer = null;
        this.timeLeft = (window.CONFIG && window.CONFIG.roundDurationSeconds) ? window.CONFIG.roundDurationSeconds : 15;
        this.correctDoor = null;
        this.playerChoices = new Map();
        this.survivors = [];
        this.currentRoomCode = null;
        this.socket = null;
        this.reconnecting = false;
        
        this.initializeSocket();
        this.initializeEventListeners();
        this.loadActiveRooms();
        
        // Try to restore session after socket is initialized
        // setTimeout(() => this.tryRestoreSession(), 1000);
    }

    startResultCountdown() {
        this.waitingForResult = true;
        // Tính toán kết quả ngay lập tức
        document.getElementById('question-text').textContent = 'Đang tính toán kết quả...';
        // Chỉ chủ phòng mới yêu cầu server tính toán kết quả
        if (this.isHost) {
            this.socket.emit('requestRoundResult');
        } else {
            console.log('Chỉ chủ phòng mới được phép kết thúc round. Đang chờ chủ phòng...');
        }
    }

    disableDoors() {
        document.querySelectorAll('.door').forEach(door => {
            door.classList.add('disabled');
            door.style.pointerEvents = 'none';
            door.style.opacity = '0.6';
        });
    }

    enableDoors() {
        document.querySelectorAll('.door').forEach(door => {
            door.classList.remove('disabled');
            door.style.pointerEvents = 'auto';
            door.style.opacity = '1';
        });
    }

    initializeSocket() {
        this.socket = io();
        
        // Socket event listeners
        this.socket.on('connect', () => {
            console.log('Connected to server');
            this.socket.emit('getRoomList');
        });

        this.socket.on('roomCreated', (data) => {
            if (data.success) {
                this.currentRoomCode = data.roomCode;
                this.currentPlayer = data.player;
                this.players = data.room.players;
                this.isHost = data.player.isHost;
                this.gameState = 'waiting';
                this.saveSession(); // Save session after successful room creation
                this.switchToWaitingRoom();
            }
        });

        this.socket.on('joinRoomResult', (data) => {
            if (data.success) {
                this.currentRoomCode = data.room.roomCode;
                this.currentPlayer = data.player;
                this.players = data.room.players;
                this.isHost = data.player.isHost;
                this.gameState = data.room.gameState;
                this.currentRound = data.room.currentRound;
                // this.reconnecting = false; // Đừng tắt cờ reconnecting trước khi hiển thị thông báo
                this.saveSession(); // Save session after successful join
                
                if (this.gameState === 'waiting') {
                    this.switchToWaitingRoom();
                } else if (this.gameState === 'playing') {
                    this.survivors = this.players.filter(p => p.isAlive);
                    this.showScreen('game-screen');
                    this.updateGamePlayersDisplay();
                    const message = this.reconnecting ? 'Đã kết nối lại thành công!' : `Bạn đã tham gia phòng ở chế độ quan sát. Game đang ở phòng ${this.currentRound}.`;
                    alert(message);
                }
                
                // Tắt cờ reconnecting sau khi đã xử lý xong
                this.reconnecting = false;
            } else {
                // Thay vì alert 2 lần, đưa về welcome và chỉ hiển thị thông báo một lần
                this.reconnecting = false;
                this.resetToWelcome();
                this.loadActiveRooms();
                const errBox = document.getElementById('error-box');
                if (errBox) {
                    errBox.textContent = data.message;
                    errBox.style.display = 'block';
                } else {
                    // Fallback một lần nếu không có error-box
                    alert(data.message);
                }
            }
        });

        this.socket.on('playerJoined', (data) => {
            this.players = data.room.players;
            this.updatePlayersDisplay();
            this.updateStartButton();
        });

        this.socket.on('playerLeft', (data) => {
            this.players = data.room.players;
            
            // Check if current player is now host
            const currentPlayer = this.players.find(p => p.id === this.currentPlayer.id);
            if (currentPlayer) {
                this.isHost = currentPlayer.isHost;
            }
            
            this.updatePlayersDisplay();
            this.updateStartButton();
        });

        this.socket.on('gameStarted', (data) => {
            this.gameState = 'playing';
            this.currentRound = 1;
            this.players = data.room.players;
            // Đồng bộ lại currentPlayer từ danh sách players để lấy trạng thái isAlive mới nhất
            if (this.currentPlayer) {
                const updatedCurrent = this.players.find(p => p.id === this.currentPlayer.id);
                if (updatedCurrent) {
                    this.currentPlayer = updatedCurrent;
                    this.isHost = updatedCurrent.isHost;
                }
            }
            this.survivors = this.players.filter(p => p.isAlive);
            this.showScreen('game-screen');
            this.startRound();
        });

        this.socket.on('roundStarted', (data) => {
            this.currentRound = data.round;
            this.maxRounds = data.maxRounds;
            this.timeLeft = 15;
            this.waitingForResult = false;
            
            // Update UI
            document.getElementById('round').textContent = this.currentRound;
            document.getElementById('timer').textContent = this.timeLeft;
            document.getElementById('question-text').textContent = 
                data.questionText || `Phòng ${this.currentRound}: Lắng nghe và chọn hướng an toàn!`;
            
            // Change background color based on room
            this.updateRoomBackground();

            // Reset doors and add hints (answers)
            document.querySelectorAll('.door').forEach((door, index) => {
                door.className = 'door';
                door.querySelector('.door-status').textContent = '';
                const hintElement = door.querySelector('.door-hint');
                if (data.hints && data.hints[index + 1]) {
                    hintElement.textContent = data.hints[index + 1];
                } else {
                    hintElement.textContent = '';
                }
            });

            this.playerChoices.clear();
            this.correctDoor = null;
            
            if (this.currentPlayer && this.currentPlayer.isAlive) {
                this.enableDoors();
            } else {
                this.disableDoors();
            }
            
            this.updateGamePlayersDisplay();
            this.startTimer();
        });

        this.socket.on('playerMadeChoice', (data) => {
            this.playerChoices.set(data.playerId, data.choice);
            this.updateGamePlayersDisplay();
        });

        this.socket.on('roundEnded', (data) => {
            if (this.timer) {
                clearInterval(this.timer);
                this.timer = null;
            }
            // Hết chờ vì server đã trả kết quả
            this.waitingForResult = false;

            this.correctDoor = data.correctDoor;
            
            // Show correct door immediately
            document.querySelectorAll('.door').forEach((door, index) => {
                const doorNumber = index + 1;
                if (doorNumber === this.correctDoor) {
                    door.classList.add('correct');
                    door.querySelector('.door-status').textContent = 'AN TOÀN';
                } else {
                    door.classList.add('wrong');
                    door.querySelector('.door-status').textContent = 'CHẾT';
                }
            });

            // Đánh dấu rõ cửa mà bạn đã chọn là sống hay chết
            const myChoice = (this.currentPlayer) ? this.playerChoices.get(this.currentPlayer.id) : null;
            if (myChoice) {
                const myDoorEl = document.querySelector(`[data-door="${myChoice}"]`);
                if (myDoorEl) {
                    if (myChoice === this.correctDoor) {
                        myDoorEl.classList.add('you-survive');
                        myDoorEl.querySelector('.door-status').textContent = 'BẠN SỐNG';
                    } else {
                        myDoorEl.classList.add('you-dead');
                        myDoorEl.querySelector('.door-status').textContent = 'BẠN CHẾT';
                    }
                }
            } else {
                // Không chọn cửa: nếu bạn nằm trong casualties, hiển thị thông điệp bổ sung
                if (this.currentPlayer && data.casualties.some(c => c.id === this.currentPlayer.id)) {
                    const qt = document.getElementById('question-text');
                    qt.textContent = qt.textContent + ' | Bạn không chọn nên đã chết.';
                }
            }

            // Update survivors immediately
            data.casualties.forEach(casualty => {
                const player = this.players.find(p => p.id === casualty.id);
                if (player) player.isAlive = false;
            });

            // Đồng bộ trạng thái của người chơi hiện tại nếu nằm trong danh sách tử vong
            if (this.currentPlayer && data.casualties.some(c => c.id === this.currentPlayer.id)) {
                this.currentPlayer.isAlive = false;
            }

            this.survivors = this.players.filter(p => p.isAlive);
            
            // Show who lived and who died immediately
            this.updateGamePlayersDisplay();
            
            // Show result summary
            const aliveCount = this.survivors.length;
            const deadCount = this.players.length - aliveCount;
            document.getElementById('question-text').textContent = 
                `Kết quả: ${aliveCount} người sống, ${deadCount} người chết`;
        });

        this.socket.on('nextRoundCountdown', (data) => {
            // Show countdown between rooms
            document.getElementById('question-text').textContent = 
                `Chuẩn bị phòng ${data.nextRound} trong ${data.countdown} giây...`;
            
            let countdown = data.countdown;
            const tick = (window.CONFIG && window.CONFIG.tickIntervalMs) ? window.CONFIG.tickIntervalMs : 1000;
            const countdownInterval = setInterval(() => {
                countdown--;
                if (countdown > 0) {
                    document.getElementById('question-text').textContent = 
                        `Chuẩn bị phòng ${data.nextRound} trong ${countdown} giây...`;
                } else {
                    clearInterval(countdownInterval);
                }
            }, tick);
        });

        this.socket.on('gameEnded', (data) => {
            this.gameState = 'result';
            this.showScreen('result-screen');
            
            const resultTitle = document.getElementById('result-title');
            const resultMessage = document.getElementById('result-message');
            const survivorsDiv = document.getElementById('survivors');

            if (data.survivors.length === 0) {
                resultTitle.textContent = 'GAME OVER';
                resultTitle.style.color = '#e74c3c';
            } else {
                resultTitle.textContent = 'CHIẾN THẮNG!';
                resultTitle.style.color = '#2ecc71';
            }

            resultMessage.textContent = data.message;
            
            survivorsDiv.innerHTML = '';
            if (data.survivors.length > 0) {
                data.survivors.forEach(survivor => {
                    const survivorDiv = document.createElement('div');
                    survivorDiv.className = 'survivor';
                    survivorDiv.textContent = survivor.name;
                    survivorsDiv.appendChild(survivorDiv);
                });
            } else {
                survivorsDiv.innerHTML = '<div style="color: #e74c3c; font-style: italic;">Không có người sống sót</div>';
            }
        });

        this.socket.on('roomListUpdated', (rooms) => {
            this.updateActiveRoomsList(rooms);
            // Nếu ở màn welcome và có session, đảm bảo field room-code hiển thị để người dùng dễ vào lại
            const session = this.loadSession();
            if (session && this.gameState === 'welcome') {
                document.getElementById('room-code').value = session.roomCode;
            }
        });

        this.socket.on('playerReconnected', (data) => {
            // Update players list when someone reconnects
            this.players = data.room.players;
            this.updatePlayersDisplay();
            console.log(`${data.player.name} đã kết nối lại`);
        });

        this.socket.on('playerDiedInGame', (data) => {
            // Update players list when someone dies in game
            this.players = data.room.players;
            
            // Update current player status if it's us
            if (this.currentPlayer && this.currentPlayer.id === data.playerId) {
                this.currentPlayer.isAlive = false;
                // Automatically switch to spectator view for the dead player
                this.updateGamePlayersDisplay();
                console.log('Bạn đã chết và chuyển sang chế độ quan sát');
            } else {
                // Update display for other players
                this.updateGamePlayersDisplay();
                console.log(`${data.playerName} đã rời phòng và bị tính chết`);
            }
        });

        this.socket.on('roomClosed', (data) => {
            alert(data.message);
            this.resetToWelcome();
        });
    }

    initializeEventListeners() {
        // Welcome screen
        document.getElementById('create-room-btn').addEventListener('click', () => {
            this.createRoom();
        });

        document.getElementById('join-room-btn').addEventListener('click', () => {
            this.joinRoomByCode();
        });

        document.getElementById('player-name').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.createRoom();
            }
        });
        // Persist player name as user types and on blur
        document.getElementById('player-name').addEventListener('input', (e) => {
            const name = e.target.value.trim();
            if (name) {
                this.savePlayerName(name);
            }
        });
        document.getElementById('player-name').addEventListener('blur', (e) => {
            const name = e.target.value.trim();
            if (name) {
                this.savePlayerName(name);
            }
        });

        document.getElementById('room-code').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.joinRoomByCode();
            }
        });

        // Waiting room
        document.getElementById('start-game-btn').addEventListener('click', () => {
            this.startGame();
        });

        document.getElementById('leave-room-btn').addEventListener('click', () => {
            this.leaveRoom();
        });

        document.getElementById('copy-room-code').addEventListener('click', () => {
            this.copyRoomCode();
        });

        // Game screen leave button
        document.getElementById('leave-game-btn').addEventListener('click', () => {
            if (confirm('Bạn có chắc muốn rời phòng? Bạn sẽ bị tính là đã chết.')) {
                this.leaveGameRoom();
            }
        });

        // Room type selection
        document.querySelectorAll('input[name="roomType"]').forEach(radio => {
            radio.addEventListener('change', () => {
                this.togglePasswordSection();
            });
        });

        // Room code input for auto-detect private room
        document.getElementById('room-code').addEventListener('input', () => {
            this.checkRoomType();
        });

        // Game screen - doors
        document.querySelectorAll('.door').forEach(door => {
            door.addEventListener('click', () => {
                this.selectDoor(parseInt(door.dataset.door));
            });
        });

        // Result screen
        document.getElementById('new-game-btn').addEventListener('click', () => {
            this.resetGame();
        });
        
        document.getElementById('leave-room-result-btn').addEventListener('click', () => {
            this.leaveRoom();
        });
    }

    // Room code generation is handled by the server

    togglePasswordSection() {
        const roomType = document.querySelector('input[name="roomType"]:checked').value;
        const passwordSection = document.getElementById('room-password-section');
        
        if (roomType === 'private') {
            passwordSection.style.display = 'block';
        } else {
            passwordSection.style.display = 'none';
            document.getElementById('room-password').value = '';
        }
    }

    checkRoomType() {
        const roomCode = document.getElementById('room-code').value.trim();
        const joinPasswordInput = document.getElementById('join-password');
        
        if (roomCode.length >= 3) {
            // Auto-detect if room might be private and show password field
            joinPasswordInput.style.display = 'block';
        } else {
            joinPasswordInput.style.display = 'none';
            joinPasswordInput.value = '';
        }
    }

    createRoom() {
        const nameInput = document.getElementById('player-name');
        const playerName = nameInput.value.trim();
        const roomType = document.querySelector('input[name="roomType"]:checked').value;
        const passwordInput = document.getElementById('room-password');
        const password = roomType === 'private' ? passwordInput.value.trim() : null;

        if (!playerName) {
            alert('Vui lòng nhập tên của bạn!');
            return;
        }

        if (playerName.length > 20) {
            alert('Tên không được quá 20 ký tự!');
            return;
        }

        if (roomType === 'private' && !password) {
            alert('Vui lòng nhập mật khẩu cho phòng riêng tư!');
            return;
        }

        if (password && password.length > 20) {
            alert('Mật khẩu không được quá 20 ký tự!');
            return;
        }

        // Send create room request to server
        this.socket.emit('createRoom', { 
            playerName, 
            roomType, 
            password 
        });
        // Persist player name
        this.savePlayerName(playerName);
    }

    joinRoomByCode() {
        const nameInput = document.getElementById('player-name');
        const roomCodeInput = document.getElementById('room-code');
        const passwordInput = document.getElementById('join-password');
        const playerName = nameInput.value.trim();
        const roomCode = roomCodeInput.value.trim().toUpperCase();
        const password = passwordInput.value.trim() || null;

        if (!playerName) {
            alert('Vui lòng nhập tên của bạn!');
            return;
        }

        if (!roomCode) {
            alert('Vui lòng nhập mã phòng!');
            return;
        }

        if (playerName.length > 20) {
            alert('Tên không được quá 20 ký tự!');
            return;
        }

        // Send join room request to server
        this.socket.emit('joinRoom', { playerName, roomCode, password });
        // Persist player name
        this.savePlayerName(playerName);
    }

    joinRoomFromList(roomCode, isPrivate = false) {
        const nameInput = document.getElementById('player-name');
        const playerName = nameInput.value.trim();

        if (!playerName) {
            alert('Vui lòng nhập tên của bạn trước!');
            return;
        }

        // Persist player name from list selection
        this.savePlayerName(playerName);

        document.getElementById('room-code').value = roomCode;
        
        if (isPrivate) {
            const password = prompt('Phòng này yêu cầu mật khẩu:');
            if (password === null) return; // User cancelled
            document.getElementById('join-password').value = password;
            document.getElementById('join-password').style.display = 'block';
        } else {
            document.getElementById('join-password').value = '';
            document.getElementById('join-password').style.display = 'none';
        }
        
        this.joinRoomByCode();
    }

    switchToWaitingRoom() {
        this.gameState = 'waiting';
        this.showScreen('waiting-room');
        this.updateRoomCodeDisplay();
        this.updatePlayersDisplay();
        this.updateStartButton();
    }

    updateRoomCodeDisplay() {
        document.getElementById('current-room-code').textContent = this.currentRoomCode;
    }

    copyRoomCode() {
        if (this.currentRoomCode) {
            navigator.clipboard.writeText(this.currentRoomCode).then(() => {
                const copyBtn = document.getElementById('copy-room-code');
                const originalText = copyBtn.textContent;
                copyBtn.textContent = '✅';
                setTimeout(() => {
                    copyBtn.textContent = originalText;
                }, 1000);
            }).catch(() => {
                alert(`Mã phòng: ${this.currentRoomCode}`);
            });
        }
    }

    // Session management methods
    saveSession() {
        if (this.currentPlayer && this.currentRoomCode) {
            const sessionData = {
                playerName: this.currentPlayer.name,
                playerId: this.currentPlayer.id,
                roomCode: this.currentRoomCode,
                gameState: this.gameState,
                isHost: this.isHost,
                timestamp: Date.now()
            };
            localStorage.setItem('alice_game_session', JSON.stringify(sessionData));
        }
    }

    loadSession() {
        const sessionData = localStorage.getItem('alice_game_session');
        if (sessionData) {
            try {
                const data = JSON.parse(sessionData);
                // Check if session is not too old (1 hour)
                if (Date.now() - data.timestamp < 3600000) {
                    return data;
                }
            } catch (e) {
                console.error('Error loading session:', e);
            }
        }
        return null;
    }

    clearSession() {
        localStorage.removeItem('alice_game_session');
    }

    savePlayerName(name) {
        try {
            if (typeof name === 'string') {
                localStorage.setItem('alice_player_name', name);
            }
        } catch (e) {
            console.warn('Cannot save player name:', e);
        }
    }

    loadPlayerName() {
        try {
            return localStorage.getItem('alice_player_name') || '';
        } catch (e) {
            console.warn('Cannot load player name:', e);
            return '';
        }
    }

    tryRestoreSession() {
        const sessionData = this.loadSession();
        if (this.socket && this.socket.connected) {
            // Chỉ khôi phục dữ liệu biểu mẫu, KHÔNG tự động rejoin
            const savedName = (sessionData && sessionData.playerName) ? sessionData.playerName : this.loadPlayerName();
            if (savedName) {
                document.getElementById('player-name').value = savedName;
            }
            if (sessionData && sessionData.roomCode) {
                document.getElementById('room-code').value = sessionData.roomCode;
            }
            // Luôn tải danh sách phòng để người dùng chọn tham gia lại ở chế độ quan sát
            this.loadActiveRooms();
        }
    }

    loadActiveRooms() {
        if (this.socket) {
            this.socket.emit('getRoomList');
        }
    }

    updateActiveRoomsList(rooms) {
        const activeRoomsList = document.getElementById('active-rooms-list');
        activeRoomsList.innerHTML = '';
        
        if (!rooms || rooms.length === 0) {
            activeRoomsList.innerHTML = '<div style="text-align: center; color: #888; font-style: italic;">Chưa có phòng nào</div>';
            return;
        }
        
        rooms.forEach(room => {
            const roomItem = document.createElement('div');
            roomItem.className = 'room-item';
            
            const statusText = room.gameState === 'waiting' ? 'Đang chờ' : `Đang chơi (Phòng ${room.currentRound || 1})`;
            const statusColor = room.gameState === 'waiting' ? '#4ecdc4' : '#f39c12';
            const buttonText = room.gameState === 'waiting' ? 'Tham gia' : 'Quan sát';
            const privateIcon = room.isPrivate ? '🔒 ' : '🌐 ';
            const privateClass = room.isPrivate ? 'private-room' : 'public-room';
            
            roomItem.className = `room-item ${privateClass}`;
            roomItem.innerHTML = `
                <div class="room-item-info">
                    <div class="room-code">${privateIcon}${room.roomCode}</div>
                    <div class="room-players">${room.players.length}/${this.maxPlayers} người chơi</div>
                    <div class="room-status" style="color: ${statusColor}; font-size: 0.8rem;">${statusText}</div>
                </div>
                <button class="join-room-item-btn" onclick="gameRoom.joinRoomFromList('${room.roomCode}', ${room.isPrivate})">${buttonText}</button>
            `;
            activeRoomsList.appendChild(roomItem);
        });
    }

    // Socket.IO handles real-time synchronization, no need for polling

    updatePlayersDisplay() {
        const playersList = document.getElementById('players-list');
        const playerCount = document.getElementById('player-count');
        
        playersList.innerHTML = '';
        
        this.players.forEach(player => {
            const playerCard = document.createElement('div');
            playerCard.className = `player-card ${player.isHost ? 'host' : ''}`;
            playerCard.innerHTML = `
                <div class="player-name">${player.name}</div>
                <div class="player-status">${player.isHost ? 'Chủ phòng' : 'Người chơi'}</div>
            `;
            playersList.appendChild(playerCard);
        });

        playerCount.textContent = `${this.players.length}/${this.maxPlayers}`;
    }

    updateStartButton() {
        const startBtn = document.getElementById('start-game-btn');
        const waitingMsg = document.getElementById('waiting-message');
        
        // Ẩn thông điệp waiting-message
        waitingMsg.style.display = 'none';
        
        if (!this.isHost) {
            // Không phải host: hiển thị nút với text "Chờ chủ phòng bắt đầu"
            startBtn.style.display = 'inline-block';
            startBtn.disabled = true;
            startBtn.textContent = 'Chờ chủ phòng bắt đầu';
        } else {
            // Là host: hiển thị nút "Bắt đầu trò chơi"
            startBtn.style.display = 'inline-block';
            startBtn.textContent = 'Bắt đầu trò chơi';
            startBtn.disabled = this.players.length < 2;
        }
    }

    startGame() {
        if (!this.isHost || this.players.length < 2) {
            return;
        }

        // Send start game request to server
        this.socket.emit('startGame');
    }

    startRound() {
        // Reset choices
        this.playerChoices.clear();
        // Reset correctDoor; server sẽ set lại khi có kết quả
        this.correctDoor = null;
        this.timeLeft = (window.CONFIG && window.CONFIG.roundDurationSeconds) ? window.CONFIG.roundDurationSeconds : 15;
        this.waitingForResult = false;

        // Update UI
        document.getElementById('round').textContent = this.currentRound;
        document.getElementById('timer').textContent = this.timeLeft;
        document.getElementById('question-text').textContent = 
            `Phòng ${this.currentRound}: Lắng nghe và chọn hướng an toàn!`;

        // Change background color based on room
        this.updateRoomBackground();

        // Reset doors
        document.querySelectorAll('.door').forEach(door => {
            door.className = 'door';
            door.querySelector('.door-status').textContent = '';
        });

        // Enable/disable doors for new round theo trạng thái sống của người chơi hiện tại
        if (this.currentPlayer && this.currentPlayer.isAlive) {
            this.enableDoors();
        } else {
            this.disableDoors();
        }

        this.updateGamePlayersDisplay();
        this.startTimer();
    }

    startTimer() {
        if (this.timer) {
            clearInterval(this.timer);
        }
        
        const tick = (window.CONFIG && window.CONFIG.tickIntervalMs) ? window.CONFIG.tickIntervalMs : 1000;
        this.timer = setInterval(() => {
            this.timeLeft--;
            document.getElementById('timer').textContent = Math.max(0, this.timeLeft);

            if (this.timeLeft <= 0) {
                clearInterval(this.timer);
                this.timer = null;
                // Khóa chọn cửa và bắt đầu đếm ngược kết quả 3 giây
                this.waitingForResult = true;
                this.disableDoors();
                this.startResultCountdown();
            }
        }, tick);
    }

    selectDoor(doorNumber) {
        if (
            this.gameState !== 'playing' ||
            !this.currentPlayer ||
            !this.currentPlayer.isAlive ||
            this.waitingForResult ||
            this.timeLeft <= 0
        ) {
            return;
        }

        // Remove previous selection
        document.querySelectorAll('.door').forEach(door => {
            door.classList.remove('selected');
        });

        // Add selection to clicked door
        const selectedDoor = document.querySelector(`[data-door="${doorNumber}"]`);
        selectedDoor.classList.add('selected');

        // Send choice to server
        this.socket.emit('playerChoice', { doorNumber });
    }

    updateRoomBackground() {
        const body = document.body;
        // Remove existing room background classes
        body.classList.remove('room-1', 'room-2', 'room-3');
        
        // Add new room background class
        if (this.currentRound === 1) {
            body.classList.add('room-1'); // Yellow
        } else if (this.currentRound === 2) {
            body.classList.add('room-2'); // Orange
        } else if (this.currentRound === 3) {
            body.classList.add('room-3'); // Red
        }
    }

    updateGamePlayersDisplay() {
        const gamePlayersList = document.getElementById('game-players-list');
        const spectatorView = document.getElementById('spectator-view');
        const spectatorChoices = document.getElementById('spectator-choices');
        const doorsContainer = document.querySelector('.doors-container');
        // Ẩn/hiện khu vực "Thời gian" theo chế độ người chơi (sống/chết)
        const timeInfoElem = document.querySelector('.game-info > span:first-child');
        
        gamePlayersList.innerHTML = '';
        spectatorChoices.innerHTML = '';

        // Check if current player is dead
        const currentPlayerAlive = this.currentPlayer && this.currentPlayer.isAlive;
        
        // Show/hide doors and spectator view based on player status
        if (currentPlayerAlive) {
            doorsContainer.style.display = 'flex';
            // Khóa cửa chỉ khi đang chờ kết quả
            if (this.waitingForResult) {
                doorsContainer.classList.add('disabled');
            } else {
                doorsContainer.classList.remove('disabled');
            }
            spectatorView.style.display = 'none';
            if (timeInfoElem) timeInfoElem.style.display = 'inline';
        } else {
            // Nếu đang hiển thị kết quả (đã có cửa đúng), vẫn hiển thị các cửa để xem hiệu ứng
            if (typeof this.correctDoor === 'number') {
                doorsContainer.style.display = 'flex';
            } else {
                doorsContainer.style.display = 'none';
            }
            spectatorView.style.display = 'block';
            if (timeInfoElem) timeInfoElem.style.display = 'none';
            const spectatorTitle = spectatorView.querySelector('h4');
            const aliveCount = this.players.filter(p => p.isAlive).length;
            spectatorTitle.textContent = `Bạn đã chết - Chế độ quan sát (Phòng ${this.currentRound}, ${aliveCount} người còn sống)`;
        }
        
        this.players.forEach(player => {
            const playerDiv = document.createElement('div');
            let statusClass = 'waiting';
            let statusText = 'Đang chọn...';
            let choiceText = '';

            if (!player.isAlive) {
                statusClass = 'dead';
                statusText = 'Đã chết';
            } else if (this.playerChoices.has(player.id)) {
                statusClass = 'alive';
                const choice = this.playerChoices.get(player.id);
                const directions = { 1: 'TRÁI', 2: 'TRƯỚC', 3: 'PHẢI' };
                statusText = `${directions[choice]}`;
                choiceText = directions[choice];
            }

            playerDiv.className = `game-player ${statusClass}`;
            playerDiv.innerHTML = `
                <div>${player.name}${player.isHost ? ' (Host)' : ''}</div>
                <div>${statusText}</div>
            `;
            gamePlayersList.appendChild(playerDiv);
            
            // Add to spectator choices if current player is dead and this player is alive and made a choice
            if (!currentPlayerAlive && player.isAlive && this.playerChoices.has(player.id)) {
                const spectatorChoice = document.createElement('div');
                spectatorChoice.className = 'spectator-choice';
                spectatorChoice.innerHTML = `
                    <div class="player-name">${player.name}</div>
                    <div class="player-choice">Chọn: ${choiceText}</div>
                `;
                spectatorChoices.appendChild(spectatorChoice);
            }
        });

        // If spectator and no choices yet
        if (!currentPlayerAlive && spectatorChoices.children.length === 0) {
            const noChoices = document.createElement('div');
            noChoices.className = 'spectator-choice';
            noChoices.textContent = 'Chưa ai chọn, hãy chờ...';
            spectatorChoices.appendChild(noChoices);
        }
    }

    // endRound is now handled by server via Socket.IO

    endGame(message) {
        this.gameState = 'result';
        this.showScreen('result-screen');
        
        const resultTitle = document.getElementById('result-title');
        const resultMessage = document.getElementById('result-message');
        const survivorsDiv = document.getElementById('survivors');

        if (this.survivors.length === 0) {
            resultTitle.textContent = 'GAME OVER';
            resultTitle.style.color = '#e74c3c';
        } else {
            resultTitle.textContent = 'CHIẾN THẮNG!';
            resultTitle.style.color = '#2ecc71';
        }

        resultMessage.textContent = message;
        
        survivorsDiv.innerHTML = '';
        if (this.survivors.length > 0) {
            this.survivors.forEach(survivor => {
                const survivorDiv = document.createElement('div');
                survivorDiv.className = 'survivor';
                survivorDiv.textContent = survivor.name;
                survivorsDiv.appendChild(survivorDiv);
            });
        } else {
            survivorsDiv.innerHTML = '<div style="color: #e74c3c; font-style: italic;">Không có người sống sót</div>';
        }
    }

    leaveRoom() {
        if (this.socket && this.currentRoomCode) {
            this.socket.emit('leaveRoom');
        }
        this.resetToWelcome();
    }

    leaveGameRoom() {
        if (this.currentPlayer && this.currentPlayer.isAlive) {
            // Mark current player as dead and switch to spectator mode
            this.currentPlayer.isAlive = false;
            
            // Emit to server to mark player as dead
            if (this.socket && this.currentRoomCode) {
                this.socket.emit('leaveGameRoom');
            }
            
            // Immediately switch to spectator view
            this.updateGamePlayersDisplay();
            console.log('Bạn đã chết và chuyển sang chế độ quan sát');
        }
    }

    resetGame() {
        // Reset background color to default
        const body = document.body;
        body.classList.remove('room-1', 'room-2', 'room-3');
        
        // Server will handle game reset when new game starts
        this.switchToWaitingRoom();
    }

    resetToWelcome() {
        this.gameState = 'welcome';
        this.currentPlayer = null;
        this.isHost = false;
        this.currentRoomCode = null;
        this.players = [];
        this.reconnecting = false;
        
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
        
        // Reset background color to default
        const body = document.body;
        body.classList.remove('room-1', 'room-2', 'room-3');
        
        // Preserve player name before clearing session
        try {
            const prevNameInput = document.getElementById('player-name').value.trim();
            const lastName = (this.currentPlayer && this.currentPlayer.name) ? this.currentPlayer.name : prevNameInput;
            if (lastName) {
                this.savePlayerName(lastName);
            }
        } catch (e) {
            console.warn('Cannot preserve player name:', e);
        }
        
        // Clear session when leaving room (room + game state)
        this.clearSession();
        
        this.showScreen('welcome-screen');
        // Restore saved name in welcome screen
        document.getElementById('player-name').value = this.loadPlayerName() || '';
        document.getElementById('room-code').value = '';
        
        // Request updated room list
        this.loadActiveRooms();
    }

    showScreen(screenId) {
        // Hide all screens
        document.querySelectorAll('.screen').forEach(screen => {
            screen.classList.remove('active');
        });

        // Show target screen
        document.getElementById(screenId).classList.add('active');
    }

    // Simulate other players joining (for demo purposes)
    simulatePlayersJoining() {
        const botNames = [
            'Arisu', 'Usagi', 'Chishiya', 'Kuina', 'Tatta', 'Shibuki',
            'Karube', 'Chota', 'Saori', 'Rizuna', 'Ann', 'Aguni',
            'Hatter', 'Niragi', 'Last Boss', 'Mira', 'Kuzuryu'
        ];

        // Add some random players
        const numBots = Math.floor(Math.random() * 5) + 2;
        for (let i = 0; i < numBots && this.players.length < this.maxPlayers; i++) {
            const availableNames = botNames.filter(name => 
                !this.players.some(player => player.name === name)
            );
            
            if (availableNames.length > 0) {
                const randomName = availableNames[Math.floor(Math.random() * availableNames.length)];
                
                setTimeout(() => {
                    if (this.gameState === 'waiting' && this.players.length < this.maxPlayers) {
                        const botPlayer = {
                            id: Date.now() + Math.random(),
                            name: randomName,
                            isHost: false,
                            isAlive: true,
                            choice: null
                        };
                        
                        this.players.push(botPlayer);
                        this.updatePlayersDisplay();
                        this.updateStartButton();
                    }
                }, (i + 1) * 2000);
            }
        }
    }

    // Simulate bot choices during game
    simulateBotChoices() {
        if (this.gameState !== 'playing') return;

        this.survivors.forEach(player => {
            if (player.id !== this.currentPlayer.id && player.isAlive) {
                setTimeout(() => {
                    if (!this.playerChoices.has(player.id)) {
                        const randomChoice = Math.floor(Math.random() * 3) + 1;
                        this.playerChoices.set(player.id, randomChoice);
                        player.choice = randomChoice;
                        this.updateGamePlayersDisplay();
                    }
                }, Math.random() * 15000 + 2000); // Random delay between 2-17 seconds
            }
        });
    }
}

// Khởi tạo chat UI và socket events
function initChatFeature(socket, gameRoom) {
    // Helpers to get chat elements in both screens
    const getGameEls = () => ({
        input: document.getElementById('game-chat-input'),
        sendBtn: document.getElementById('game-chat-send-btn'),
        messagesEl: document.getElementById('game-chat-messages')
    });
    const getWaitingEls = () => ({
        input: document.getElementById('waiting-chat-input'),
        sendBtn: document.getElementById('waiting-chat-send-btn'),
        messagesEl: document.getElementById('waiting-chat-messages')
    });
    const getResultEls = () => ({
        input: document.getElementById('result-chat-input'),
        sendBtn: document.getElementById('result-chat-send-btn'),
        messagesEl: document.getElementById('result-chat-messages')
    });

    const gameEls = getGameEls();
    const waitingEls = getWaitingEls();
    const resultEls = getResultEls();

    // Append message to any chat panel that exists
    const panels = [
        { panel: document.querySelector('#waiting-room .chat-panel'), els: waitingEls },
        { panel: document.querySelector('#game-screen .chat-panel'), els: gameEls },
        { panel: document.querySelector('#result-screen .chat-panel'), els: resultEls },
    ];

    // per-panel unread and toggle setup
    panels.forEach(({ panel, els }) => {
        if (!panel) return;
        const toggleBtn = panel.querySelector('.chat-toggle');
        const unreadDot = panel.querySelector('.unread-dot');
        const messagesEl = els.messagesEl;
        if (!toggleBtn || !messagesEl) return;

        // init visual state
        toggleBtn.textContent = panel.classList.contains('collapsed') ? '□' : '_';

        // state
        panel._collapsed = panel._collapsed ?? panel.classList.contains('collapsed');
        panel._unreadCount = panel._unreadCount ?? 0;

        // toggle behavior
        toggleBtn.addEventListener('click', () => {
            panel._collapsed = !panel._collapsed;
            panel.classList.toggle('collapsed', panel._collapsed);
            toggleBtn.textContent = panel._collapsed ? '□' : '_';
            if (!panel._collapsed) {
                // opening to read -> if there are unread, insert divider
                if (panel._unreadCount > 0) {
                    const divider = document.createElement('div');
                    divider.className = 'chat-divider';
                    messagesEl.appendChild(divider);
                }
                panel._unreadCount = 0;
                if (unreadDot) unreadDot.style.visibility = 'hidden';
            }
        });
    });

    function appendMessageTo(el, { sender, text }) {
        if (!el) return;
        const item = document.createElement('div');
        item.className = 'chat-message';
        const isMe = gameRoom?.currentPlayer?.name === sender;
        if (isMe) item.classList.add('me');
        // ghi lại sender để so chuỗi với tin trước
        item.dataset.sender = sender;

        const senderEl = document.createElement('div');
        senderEl.className = 'sender';
        senderEl.textContent = sender;
        const bubble = document.createElement('div');
        bubble.className = 'bubble';
        const textEl = document.createElement('div');
        textEl.className = 'text';
        textEl.textContent = text;

        // nếu tin trước là của cùng một sender thì không hiển thị tên
        const lastItem = el.lastElementChild;
        const sameSenderAsLast = !!(lastItem && lastItem.classList && lastItem.classList.contains('chat-message') && lastItem.dataset && lastItem.dataset.sender === sender);

        if (!isMe && !sameSenderAsLast) {
            item.appendChild(senderEl);
        }
        bubble.appendChild(textEl);
        item.appendChild(bubble);
        el.appendChild(item);
        el.scrollTop = el.scrollHeight;

        // mark unread if its panel is collapsed and message is not mine
        const panel = el.closest('.chat-panel');
        if (panel && panel.classList.contains('collapsed') && !isMe) {
            const dot = panel.querySelector('.unread-dot');
            panel._unreadCount = (panel._unreadCount || 0) + 1;
            if (dot) dot.style.visibility = 'visible';
        }
    }

    function appendMessage(msg) {
        appendMessageTo(gameEls.messagesEl, msg);
        appendMessageTo(waitingEls.messagesEl, msg);
        appendMessageTo(resultEls.messagesEl, msg);
    }

    function clearMessages() {
        if (gameEls.messagesEl) gameEls.messagesEl.innerHTML = '';
        if (waitingEls.messagesEl) waitingEls.messagesEl.innerHTML = '';
        if (resultEls.messagesEl) resultEls.messagesEl.innerHTML = '';
    }

    function sendMessageFrom(inputEl) {
        const text = (inputEl?.value || '').trim();
        if (!text) return;
        const roomId = gameRoom.currentRoomCode || gameRoom.currentRoomId;
        if (!roomId) return;
        socket.emit('sendChat', { roomId, text });
        inputEl.value = '';
    }

    // Rebind UI listeners for both panels (clone to remove old handlers)
    const rebind = (els) => {
        if (!els) return;
        if (els.sendBtn) {
            els.sendBtn.replaceWith(els.sendBtn.cloneNode(true));
            const btn = document.getElementById(els.sendBtn.id);
            btn.addEventListener('click', () => sendMessageFrom(document.getElementById(els.input.id)));
        }
        if (els.input) {
            els.input.replaceWith(els.input.cloneNode(true));
            const input = document.getElementById(els.input.id);
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    sendMessageFrom(input);
                }
            });
        }
    };
    // Only rebind if elements exist on DOM
    if (gameEls.input && gameEls.sendBtn) rebind(gameEls);
    if (waitingEls.input && waitingEls.sendBtn) rebind(waitingEls);
    if (resultEls.input && resultEls.sendBtn) rebind(resultEls);

     // Socket listeners - ensure single registration; always write to both panels
    if (socket && !socket._chatListenersRegistered) {
        socket.on('chatMessage', (msg) => {
            appendMessage(msg);
        });
        socket.on('chatHistory', (history = []) => {
            clearMessages();
            history.forEach(appendMessage);
        });
        socket._chatListenersRegistered = true;
    }
}

    // Hook into screen switches to init chat UI for both waiting and game
    const originalShowScreen = GameRoom.prototype.showScreen;
    GameRoom.prototype.showScreen = function(screenId) {
        originalShowScreen.call(this, screenId);
        if (screenId === 'waiting-room' || screenId === 'game-screen' || screenId === 'result-screen') {
            // slight delay to ensure DOM updated
            setTimeout(() => initChatFeature(this.socket, this), 50);
        }
    };
    // Also initialize after DOM ready (for initial waiting screen)
    document.addEventListener('DOMContentLoaded', () => {
        // wait until gameRoom is ready; init chat UI regardless of socket
        setTimeout(() => {
            if (gameRoom) initChatFeature(gameRoom.socket, gameRoom);
        }, 200);
    });

    // Initialize game when page loads
    let gameRoom;

    document.addEventListener('DOMContentLoaded', () => {
        gameRoom = new GameRoom();
        
        // Khi reload: luôn đưa về welcome và out khỏi mọi trạng thái phòng
        gameRoom.resetToWelcome();
    
        // Add event listener for simulating players (for demo)
        document.addEventListener('keydown', (e) => {
            if (e.key === 'F1' && gameRoom.gameState === 'waiting') {
                e.preventDefault();
                gameRoom.simulatePlayersJoining();
            }
        });
    });

    // Override startRound to include bot simulation
    const originalStartRound = GameRoom.prototype.startRound;
    GameRoom.prototype.startRound = function() {
        originalStartRound.call(this);
        this.simulateBotChoices();
    };