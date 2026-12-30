// Kiểm tra đăng nhập, cookie, security headers và giới hạn lượt gọi. Database và Google được giả lập.
process.env.CLIENT_URL = 'https://caro.test';
process.env.GOOGLE_CLIENT_ID = 'id';
process.env.GOOGLE_CLIENT_SECRET = 'secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { OAuth2Client } = require('google-auth-library');

const USER = { id: 7, email: 'a@test', name: 'A', nickname: null, wallet_address: null };
const sessions = new Map();
const dbPath = require.resolve('../src/db');
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    async query(sql, params) {
      if (sql.startsWith('SELECT id FROM users WHERE google_id')) return [{ id: USER.id }];
      if (sql.startsWith('INSERT INTO sessions')) sessions.set(params[0], params[2]);
      if (sql.startsWith('SELECT u.* FROM sessions')) return sessions.get(params[0]) > params[1] ? [USER] : [];
      if (sql.startsWith('DELETE FROM sessions WHERE token')) sessions.delete(params[0]);
      return [];
    },
  },
};
OAuth2Client.prototype.getToken = async () => ({ tokens: { id_token: 't' } });
OAuth2Client.prototype.verifyIdToken = async () => ({
  getPayload: () => ({ sub: 'g', email: USER.email, email_verified: true, name: 'A' }),
});

const auth = require('../src/auth');
const { securityHeaders, loginLimiter } = require('../src/security');

async function withServer(setup, run) {
  const app = express();
  setup(app);
  const server = await new Promise((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run((path, options = {}) => fetch(base + path, { redirect: 'manual', ...options }));
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
}

const authApp = (app) => {
  app.get('/auth/google/callback', auth.googleCallback);
  app.use('/api', auth.router);
};
const cookieOf = (res, name) => res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));
const pair = (cookie) => cookie.split(';')[0];

async function login(call) {
  const start = await call('/api/auth/google');
  const stateCookie = pair(cookieOf(start, '__Host-caro_oauth_state'));
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  return { state, stateCookie, res: await call(`/auth/google/callback?code=c&state=${state}`, { headers: { cookie: stateCookie } }) };
}

test('đăng nhập: mã phiên chỉ nằm trong cookie HttpOnly, database lưu bản băm', () =>
  withServer(authApp, async (call) => {
    const { res } = await login(call);
    assert.equal(res.headers.get('location'), 'https://caro.test/#login=ok');
    const cookie = cookieOf(res, '__Host-caro_session');
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) assert.ok(cookie.includes(flag), flag);
    const token = pair(cookie).split('=')[1];
    assert.equal(sessions.has(token), false);
    assert.equal((await call('/api/me', { headers: { cookie: pair(cookie) } })).status, 200);
    // Bản băm lấy từ database không dùng để đăng nhập được
    const [hash] = sessions.keys();
    assert.equal((await call('/api/me', { headers: { cookie: `__Host-caro_session=${hash}` } })).status, 401);
  }));

test('đăng xuất làm phiên cũ hết hiệu lực', () =>
  withServer(authApp, async (call) => {
    const { res } = await login(call);
    const headers = { cookie: pair(cookieOf(res, '__Host-caro_session')) };
    assert.equal((await call('/api/auth/logout', { method: 'POST', headers })).status, 200);
    assert.equal((await call('/api/me', { headers })).status, 401);
  }));

test('chuyển phiên sang trình duyệt của MetaMask: mã chỉ dùng được một lần và có hạn', (t) =>
  withServer(authApp, async (call) => {
    assert.equal((await call('/api/auth/handoff', { method: 'POST' })).status, 401);
    const headers = { cookie: pair(cookieOf((await login(call)).res, '__Host-caro_session')) };
    const newCode = async () => (await (await call('/api/auth/handoff', { method: 'POST', headers })).json()).code;

    const code = await newCode();
    const opened = await call(`/api/auth/handoff/${code}`);
    assert.equal(opened.headers.get('location'), 'https://caro.test/#login=ok');
    const cookie = pair(cookieOf(opened, '__Host-caro_session'));
    assert.notEqual(cookie, headers.cookie);
    assert.equal((await call('/api/me', { headers: { cookie } })).status, 200);

    // Dùng lại mã: người lạ bị từ chối, trình duyệt đã có phiên (tải lại trang) thì vào thẳng
    const reused = await call(`/api/auth/handoff/${code}`);
    assert.match(reused.headers.get('location'), /#error=/);
    assert.equal(cookieOf(reused, '__Host-caro_session'), undefined);
    const reloaded = await call(`/api/auth/handoff/${code}`, { headers: { cookie } });
    assert.equal(reloaded.headers.get('location'), 'https://caro.test/');

    const expired = await newCode();
    const now = Date.now();
    t.mock.method(Date, 'now', () => now + 6 * 60 * 1000);
    assert.match((await call(`/api/auth/handoff/${expired}`)).headers.get('location'), /#error=/);
  }));

test('state của trình duyệt khác bị từ chối', () =>
  withServer(authApp, async (call) => {
    const attacker = await login(call);
    const before = sessions.size;
    const victimStart = await call('/api/auth/google');
    const victimCookie = pair(cookieOf(victimStart, '__Host-caro_oauth_state'));
    for (const headers of [{}, { cookie: victimCookie }]) {
      const res = await call(`/auth/google/callback?code=c&state=${attacker.state}`, { headers });
      assert.match(res.headers.get('location'), /#error=/);
      assert.equal(cookieOf(res, '__Host-caro_session'), undefined);
    }
    const noState = await call('/auth/google/callback?code=c');
    assert.match(noState.headers.get('location'), /#error=/);
    assert.equal(sessions.size, before);
  }));

test('security headers chặn nhúng khung và chỉ cho gọi đúng RPC', () =>
  withServer(
    (app) => {
      app.use(securityHeaders(['https://rpc.test/key', null]));
      app.get('/', (req, res) => res.send('ok'));
    },
    async (call) => {
      const { headers } = await call('/');
      const csp = headers.get('content-security-policy');
      assert.match(csp, /frame-ancestors 'none'/);
      assert.match(csp, /connect-src 'self' https:\/\/rpc\.test(;|$)/);
      assert.match(csp, /script-src 'self'(;|$)/);
      assert.equal(headers.get('x-frame-options'), 'DENY');
      assert.equal(headers.get('x-content-type-options'), 'nosniff');
      assert.ok(headers.get('strict-transport-security'));
      assert.equal(headers.get('x-powered-by'), null);
    },
  ));

test('gọi quá giới hạn thì nhận 429, tính riêng từng IP', async () => {
  process.env.RENDER = 'true';
  try {
    await withServer(
      (app) => {
        app.use(loginLimiter());
        app.get('/', (req, res) => res.send('ok'));
      },
      async (call) => {
        const from = (ip) => call('/', { headers: { 'cf-connecting-ip': ip } });
        for (let i = 0; i < 60; i++) assert.equal((await from('203.0.113.1')).status, 200);
        const blocked = await from('203.0.113.1');
        assert.equal(blocked.status, 429);
        assert.match((await blocked.json()).message, /quá nhanh/);
        assert.equal((await from('203.0.113.2')).status, 200);
      },
    );
  } finally {
    delete process.env.RENDER;
  }
});
