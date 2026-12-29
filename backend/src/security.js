// Lớp bảo vệ HTTP: security headers (helmet), giới hạn lượt gọi API theo IP, cookie phiên đăng nhập.
const helmet = require('helmet');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { CLIENT_URL } = require('./config');

const HTTPS = CLIENT_URL.startsWith('https://');

// ---------------- Security headers ----------------

/** connectUrls: các RPC blockchain mà trình duyệt được phép gọi. */
function securityHeaders(connectUrls = []) {
  const rpcOrigins = connectUrls.filter(Boolean).map((u) => new URL(u).origin);
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'https://*.googleusercontent.com'], // ảnh đại diện Google
        connectSrc: ["'self'", ...new Set(rpcOrigins)],
        workerSrc: ["'self'", 'blob:'], // máy đánh cờ, hiệu ứng pháo giấy
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"], // không cho trang khác nhúng web vào khung để lừa bấm nhầm
      },
    },
    frameguard: { action: 'deny' },
    strictTransportSecurity: HTTPS,
  });
}

// ---------------- Giới hạn lượt gọi ----------------

/** IP người dùng. Trên Render mọi request đi qua Cloudflare, IP thật nằm ở CF-Connecting-IP. */
function clientIp(req) {
  return ipKeyGenerator((process.env.RENDER && req.get('cf-connecting-ip')) || req.ip || '');
}

const limiter = (windowMs, limit, options) =>
  rateLimit({
    windowMs,
    limit,
    keyGenerator: clientIp,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message: 'Bạn thao tác quá nhanh, hãy đợi một lát rồi thử lại' },
    ...options,
  });

const MINUTE = 60 * 1000;
// Một người đang chơi gọi khoảng 100 lần/phút (web tự cập nhật); để dư cho nhiều người chung một mạng Wi-Fi
const apiLimiter = () => limiter(MINUTE, 1000);
const loginLimiter = () => limiter(10 * MINUTE, 60);
// Mỗi nước đi làm backend gọi RPC blockchain nên giới hạn chặt hơn
const moveLimiter = () => limiter(MINUTE, 120, { skip: (req) => req.method !== 'POST' });

// ---------------- Cookie ----------------

// Tiền tố __Host-: trình duyệt chỉ nhận cookie qua HTTPS và không cho tên miền khác ghi đè
const cookieName = (name) => (HTTPS ? `__Host-${name}` : name);
const COOKIE_OPTIONS = { httpOnly: true, secure: HTTPS, sameSite: 'lax', path: '/' };

function setCookie(res, name, value, maxAge) {
  res.cookie(cookieName(name), value, { ...COOKIE_OPTIONS, maxAge });
}

function clearCookie(res, name) {
  res.clearCookie(cookieName(name), COOKIE_OPTIONS);
}

function readCookie(req, name) {
  const prefix = `${cookieName(name)}=`;
  const part = (req.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(prefix));
  return part ? part.slice(prefix.length) : null; // giá trị luôn là chuỗi hex, không cần giải mã
}

module.exports = { securityHeaders, apiLimiter, loginLimiter, moveLimiter, setCookie, clearCookie, readCookie };
