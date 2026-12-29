// Cấu hình dùng chung. Trên Render, RENDER_EXTERNAL_URL (https://ten-app.onrender.com) có sẵn
// nên không cần khai báo CLIENT_URL và GOOGLE_CALLBACK_URL.
const publicUrl = process.env.RENDER_EXTERNAL_URL;

module.exports = {
  DEPLOY_NETWORK: (process.env.DEPLOY_NETWORK || '').trim(),
  CLIENT_URL: process.env.CLIENT_URL || publicUrl || 'http://localhost:5173',
  GOOGLE_CALLBACK_URL:
    process.env.GOOGLE_CALLBACK_URL || `${publicUrl || 'http://localhost:4000'}/auth/google/callback`,
};
