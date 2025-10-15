// Unified configuration for gameplay timing
// Works in both Node.js (server) and Browser (client)

const CONFIG = {
  // Client-side gameplay timers
  roundDurationSeconds: 10,      // Thời lượng mỗi vòng (giây)
  tickIntervalMs: 1000,          // Chu kỳ cập nhật đồng hồ (ms)

  // Server-side timers
  cleanupIntervalMs: 300000,     // Chu kỳ dọn phòng cũ (ms) - 5 phút
  roomInactivityThresholdMs: 3600000, // Ngưỡng không hoạt động để đóng phòng (ms) - 1 giờ
  endGameDelayMs: 2000,          // Độ trễ trước khi hiển thị màn kết thúc (ms)
  nextRoundCountdownSeconds: 5,  // Đếm ngược giữa các phòng (giây)
  maxRounds: 3                   // Số vòng tối đa của game
};

// Export for Node.js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CONFIG;
}

// Attach to window for Browser
if (typeof window !== 'undefined') {
  window.CONFIG = CONFIG;
}