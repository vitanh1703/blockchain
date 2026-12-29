require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { CLIENT_URL } = require('./config');
const { initDb, DB_NAME, dbConfig } = require('./db');
const auth = require('./auth');
const leaderboard = require('./leaderboard');
const moves = require('./moves');
const { startIndexer, clientRpcUrl } = require('./indexer');
const { securityHeaders, apiLimiter, loginLimiter, moveLimiter } = require('./security');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(securityHeaders([clientRpcUrl(), process.env.VITE_RPC_URL]));
app.use(cors({ origin: CLIENT_URL }));
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend đang chạy', time: new Date().toISOString() });
});

app.use('/api', apiLimiter());
app.use(['/api/auth/google', '/auth/google/callback'], loginLimiter());
app.use('/api/games', moveLimiter());

// Callback Google giữ đúng đường dẫn đã đăng ký trong GOOGLE_CALLBACK_URL (không có /api)
app.get('/auth/google/callback', auth.googleCallback);
app.use('/api', auth.router);
app.use('/api', leaderboard.router);
app.use('/api', moves.router);

// Khi deploy: backend phục vụ luôn giao diện đã build nên cả web chỉ cần một địa chỉ.
// Chạy local thì Vite phục vụ giao diện, thư mục này thường không có.
const FRONTEND_DIST = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(FRONTEND_DIST)) app.use(express.static(FRONTEND_DIST));

app.use((req, res) => {
  res.status(404).json({ message: 'Không tìm thấy' });
});

// Express 5 tự chuyển lỗi của handler async tới đây
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Lỗi máy chủ' });
});

async function main() {
  try {
    await initDb();
  } catch (err) {
    console.error(
      `Không kết nối được MySQL tại ${dbConfig.user}@${dbConfig.host}:${dbConfig.port} — ${err.code || err.message}\n` +
        'Kiểm tra MySQL đã chạy chưa và DB_USER / DB_PASSWORD trong backend/.env.',
    );
    process.exit(1);
  }
  app.listen(PORT, () => {
    console.log(`Server chạy tại http://localhost:${PORT}`);
    console.log(`Database: MySQL ${dbConfig.host}:${dbConfig.port}/${DB_NAME}`);
    startIndexer();
  });
}

main();
