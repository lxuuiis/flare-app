'use strict';

/**
 * Flare – Automated QA Test Agent
 * Runs every 10 minutes, tests every API endpoint,
 * logs results, and tries to auto-fix common issues.
 */

const http = require('http');
const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

// ─── Config ───────────────────────────────────────────────────────────────────

const BASE_URL   = process.env.TEST_BASE_URL || 'http://localhost:3001';
const LOG_FILE   = path.join(__dirname, 'test-agent.log');
const INTERVAL   = 10 * 60 * 1000; // 10 minutes

const TEST_USER = {
  username:    `qa_agent_${Date.now()}`,
  password:    'QaTest_1234!',
  displayName: 'QA Agent',
};

// ─── Logging ──────────────────────────────────────────────────────────────────

function timestamp() {
  return new Date().toISOString();
}

function log(level, msg) {
  const line = `[${timestamp()}] [${level}] ${msg}`;
  console.log(line);
  fs.appendFileSync(LOG_FILE, line + '\n');
}

// ─── HTTP helper ──────────────────────────────────────────────────────────────

function request(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const url     = new URL(path, BASE_URL);

    const options = {
      hostname: url.hostname,
      port:     url.port || 80,
      path:     url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(payload   && { 'Content-Length': Buffer.byteLength(payload) }),
        ...(token     && { Authorization: `Bearer ${token}` }),
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

// ─── Test runner ──────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;
const failures = [];

function assert(name, condition, detail = '') {
  if (condition) {
    log('PASS', `✅  ${name}`);
    passed++;
  } else {
    log('FAIL', `❌  ${name}${detail ? ' — ' + detail : ''}`);
    failed++;
    failures.push({ name, detail });
  }
}

// ─── Individual test suites ───────────────────────────────────────────────────

async function testAuth(ctx) {
  // 1. Register new test user
  let r = await request('POST', '/api/auth/register', {
    username:    ctx.user.username,
    password:    ctx.user.password,
    displayName: ctx.user.displayName,
  });
  assert('Auth › Register – 201', r.status === 201, `status=${r.status}`);
  assert('Auth › Register – returns token', typeof r.body?.token === 'string');
  assert('Auth › Register – returns user id', typeof r.body?.user?.id === 'number');
  ctx.token  = r.body?.token;
  ctx.userId = r.body?.user?.id;

  // 2. Login with correct credentials
  r = await request('POST', '/api/auth/login', {
    username: ctx.user.username,
    password: ctx.user.password,
  });
  assert('Auth › Login valid – 200', r.status === 200, `status=${r.status}`);
  assert('Auth › Login valid – returns token', typeof r.body?.token === 'string');

  // 3. Login with wrong password → 401
  r = await request('POST', '/api/auth/login', {
    username: ctx.user.username,
    password: 'WrongPass999!',
  });
  assert('Auth › Login invalid – 401', r.status === 401, `status=${r.status}`);

  // 4. Register with too-short password → 400
  r = await request('POST', '/api/auth/register', {
    username: `short_${Date.now()}`,
    password: '123',
  });
  assert('Auth › Register short password – 400', r.status === 400, `status=${r.status}`);

  // 5. Login with missing fields → 400
  r = await request('POST', '/api/auth/login', { username: '' });
  assert('Auth › Login missing fields – 400', r.status === 400, `status=${r.status}`);

  // 6. Duplicate register → 409
  r = await request('POST', '/api/auth/register', {
    username: ctx.user.username,
    password: ctx.user.password,
  });
  assert('Auth › Register duplicate – 409', r.status === 409, `status=${r.status}`);
}

async function testSpots(ctx) {
  // GET /api/spots – no auth still works (public spots)
  let r = await request('GET', '/api/spots', null, ctx.token);
  assert('Spots › GET /api/spots – 200', r.status === 200, `status=${r.status}`);
  assert('Spots › GET returns array', Array.isArray(r.body?.spots ?? r.body), `got ${typeof r.body}`);

  // POST create a spot
  r = await request('POST', '/api/spots', {
    title:      'QA Test Spot',
    lat:        48.1351,
    lng:        11.5820,
    category:   'general',
    visibility: 'public',
  }, ctx.token);
  assert('Spots › POST create – 201', r.status === 201, `status=${r.status}`);
  ctx.spotId = r.body?.id ?? r.body?.spot?.id;

  // GET spot by id
  if (ctx.spotId) {
    r = await request('GET', `/api/spots/${ctx.spotId}`, null, ctx.token);
    assert('Spots › GET by id – 200', r.status === 200, `status=${r.status}`);
  }
}

async function testFriends(ctx) {
  // GET friends list
  let r = await request('GET', '/api/friends', null, ctx.token);
  assert('Friends › GET list – 200', r.status === 200, `status=${r.status}`);
  assert('Friends › list has friends key', Array.isArray(r.body?.friends), `body=${JSON.stringify(r.body)}`);

  // Search friends
  r = await request('GET', '/api/friends/search?q=qa', null, ctx.token);
  assert('Friends › search – 200', r.status === 200, `status=${r.status}`);

  // Friend request with missing fields → 400
  r = await request('POST', '/api/friends/request', {}, ctx.token);
  assert('Friends › request missing params – 400', r.status === 400, `status=${r.status}`);
}

async function testGroups(ctx) {
  // GET groups
  let r = await request('GET', '/api/groups', null, ctx.token);
  assert('Groups › GET list – 200', r.status === 200, `status=${r.status}`);

  // POST create group
  r = await request('POST', '/api/groups', { name: 'QA Test Group' }, ctx.token);
  assert('Groups › POST create – 201', r.status === 201, `status=${r.status}`);
  ctx.groupId = r.body?.id ?? r.body?.group?.id;

  // POST create group – missing name → 400
  r = await request('POST', '/api/groups', {}, ctx.token);
  assert('Groups › create without name – 400', r.status === 400, `status=${r.status}`);
}

async function testMessages(ctx) {
  // DM endpoint without target user
  let r = await request('GET', '/api/messages/dm?with=999', null, ctx.token);
  assert('Messages › GET DM – 200 or 404', [200, 404].includes(r.status), `status=${r.status}`);

  // Group messages
  if (ctx.groupId) {
    r = await request('GET', `/api/messages?group_id=${ctx.groupId}`, null, ctx.token);
    assert('Messages › GET group msgs – 200', r.status === 200, `status=${r.status}`);

    // POST send message
    r = await request('POST', '/api/messages', {
      group_id: ctx.groupId,
      content:  'QA test message',
    }, ctx.token);
    assert('Messages › POST send – 201', r.status === 201, `status=${r.status}`);
  }

  // Missing group_id → 400
  r = await request('GET', '/api/messages', null, ctx.token);
  assert('Messages › GET without group_id – 400', r.status === 400, `status=${r.status}`);
}

async function testUsers(ctx) {
  // GET own profile
  let r = await request('GET', `/api/users/${ctx.userId}`, null, ctx.token);
  assert('Users › GET own profile – 200', r.status === 200, `status=${r.status}`);

  // GET non-existent user → 404
  r = await request('GET', '/api/users/999999', null, ctx.token);
  assert('Users › GET missing user – 404', r.status === 404, `status=${r.status}`);

  // GET invalid id → 400
  r = await request('GET', '/api/users/notanumber', null, ctx.token);
  assert('Users › GET invalid id – 400', r.status === 400, `status=${r.status}`);
}

async function testAuthRequired() {
  // Protected endpoints should return 401 without token
  const protectedRoutes = [
    ['GET',  '/api/friends'],
    ['GET',  '/api/groups'],
    ['GET',  '/api/messages?group_id=1'],
  ];

  for (const [method, route] of protectedRoutes) {
    const r = await request(method, route, null, null);
    assert(`Auth guard › ${method} ${route} – 401`, r.status === 401, `status=${r.status}`);
  }
}

async function testNotFound() {
  const r = await request('GET', '/api/nonexistent_route_xyz', null, null);
  assert('404 handler › unknown route – 404', r.status === 404, `status=${r.status}`);
}

// ─── Auto-fix: restart server if it's down ───────────────────────────────────

function isServerUp() {
  return new Promise((resolve) => {
    const req = http.request(
      { hostname: 'localhost', port: new URL(BASE_URL).port || 80, path: '/api/nonexistent_health_check', method: 'GET' },
      (res) => { resolve(true); res.resume(); }
    );
    req.on('error', () => resolve(false));
    req.setTimeout(3000, () => { req.destroy(); resolve(false); });
    req.end();
  });
}

function restartServer() {
  log('FIX', '🔧 Server is DOWN — attempting restart...');
  try {
    // Kill any stale node process on port 3001
    execSync("lsof -ti:3001 | xargs kill -9 2>/dev/null || true");
  } catch {}

  const serverProcess = spawn('node', ['index.js'], {
    cwd:      __dirname,
    detached: true,
    stdio:    'ignore',
  });
  serverProcess.unref();
  log('FIX', `🔧 Server restarted (pid ${serverProcess.pid})`);
}

// ─── Cleanup test data ────────────────────────────────────────────────────────

function cleanupTestUser(username) {
  try {
    // Direct DB cleanup so we don't pollute prod data
    const Database = require('better-sqlite3');
    const dbPath = path.join(__dirname, 'data', 'flare.db');
    if (!fs.existsSync(dbPath)) return;
    const db = new Database(dbPath, { readonly: false });
    const user = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (user) {
      db.prepare('DELETE FROM spot_likes WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM sub_posts WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM spots WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM messages WHERE sender_id = ?').run(user.id);
      db.prepare('DELETE FROM friendships WHERE requester = ? OR addressee = ?').run(user.id, user.id);
      db.prepare("DELETE FROM group_members WHERE user_id = ?").run(user.id);
      db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
      log('CLEAN', `🗑️  Deleted test user "${username}" from DB`);
    }
    db.close();
  } catch (err) {
    log('CLEAN', `⚠️  Cleanup failed: ${err.message}`);
  }
}

// ─── Main test run ────────────────────────────────────────────────────────────

async function runTests() {
  passed = 0;
  failed = 0;
  failures.length = 0;

  const runUser = {
    username:    `qa_${Date.now()}`,
    password:    'QaTest_1234!',
    displayName: 'QA Agent',
  };
  const ctx = { user: runUser, token: null, userId: null, spotId: null, groupId: null };

  log('RUN', '═══════════════════════════════════════════════════');
  log('RUN', `🚀 Starting test run  (${BASE_URL})`);
  log('RUN', '═══════════════════════════════════════════════════');

  // Check server health first
  const up = await isServerUp();
  if (!up) {
    log('WARN', '⚠️  Server not reachable — attempting auto-fix...');
    restartServer();
    // Wait 3 seconds for restart
    await new Promise((r) => setTimeout(r, 3000));
    const upAfter = await isServerUp();
    if (!upAfter) {
      log('ERROR', '❌  Server could not be started. Skipping this run.');
      return;
    }
    log('FIX', '✅  Server is back online');
  }

  try {
    await testNotFound();
    await testAuth(ctx);

    if (ctx.token) {
      await testAuthRequired();
      await testSpots(ctx);
      await testFriends(ctx);
      await testGroups(ctx);
      await testMessages(ctx);
      await testUsers(ctx);
    } else {
      log('SKIP', '⚠️  Auth failed — skipping authenticated tests');
    }
  } catch (err) {
    log('ERROR', `Unexpected error during test run: ${err.stack || err.message}`);
    failed++;
  } finally {
    // Always clean up test user
    if (ctx.user?.username) cleanupTestUser(ctx.user.username);
  }

  // ─── Summary ──────────────────────────────────────────────────────────────
  log('RUN', '───────────────────────────────────────────────────');
  log('RUN', `📊 Results: ${passed} passed, ${failed} failed`);

  if (failures.length > 0) {
    log('RUN', '⚠️  Failed tests:');
    failures.forEach((f) => log('RUN', `   • ${f.name}  ${f.detail ? '→ ' + f.detail : ''}`));
  } else {
    log('RUN', '🎉 All tests passed!');
  }
  log('RUN', '═══════════════════════════════════════════════════\n');
}

// ─── Scheduler ───────────────────────────────────────────────────────────────

(async () => {
  log('AGENT', `Flare QA Agent started — interval ${INTERVAL / 1000 / 60} min`);
  log('AGENT', `Log file: ${LOG_FILE}`);

  // Run immediately on start
  await runTests();

  // Then every 10 minutes
  setInterval(async () => {
    await runTests();
  }, INTERVAL);
})();
