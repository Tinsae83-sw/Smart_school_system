const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PORT = 5199;
const BASE = `http://127.0.0.1:${PORT}`;
let server;

before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', d => process.stderr.write(d));

  const deadline = Date.now() + 45000;
  for (;;) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) return;
    } catch {}
    if (Date.now() > deadline) throw new Error('server did not start within 45s');
    await new Promise(r => setTimeout(r, 500));
  }
});

after(() => {
  if (server) server.kill();
});

test('GET /health returns OK', async () => {
  const res = await fetch(`${BASE}/health`);
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.status, 'OK');
});

test('GET / returns API info', async () => {
  const res = await fetch(`${BASE}/`);
  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.ok(body.message.includes('Smart School Connect'));
});

test('POST /api/auth/login rejects missing fields', async () => {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.strictEqual(res.status, 400);
});

test('POST /api/auth/login rejects unknown user without side effects', async () => {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'no-such-user@example.invalid', password: 'WrongPass1!' }),
  });
  assert.strictEqual(res.status, 401);
  const body = await res.json();
  assert.ok(body.error);
});

test('protected route rejects requests without a token', async () => {
  const res = await fetch(`${BASE}/api/test`);
  assert.strictEqual(res.status, 401);
});

test('protected route rejects a garbage token', async () => {
  const res = await fetch(`${BASE}/api/test`, {
    headers: { Authorization: 'Bearer not-a-real-token' },
  });
  assert.strictEqual(res.status, 401);
});

test('GET /uploads requires authentication', async () => {
  const res = await fetch(`${BASE}/uploads/nonexistent.png`);
  assert.strictEqual(res.status, 401);
});

test('unknown API route returns 404', async () => {
  const res = await fetch(`${BASE}/api/definitely-not-a-route`);
  assert.strictEqual(res.status, 404);
});
