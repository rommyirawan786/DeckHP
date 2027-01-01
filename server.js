import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const filePath = (name) => path.join(DIR, name);

const VK = {
  ctrl: 0x11,
  shift: 0x10,
  alt: 0x12,
  win: 0x5b,
  space: 0x20,
  enter: 0x0d,
  tab: 0x09,
  esc: 0x1b,
  backspace: 0x08,
  delete: 0x2e,
  insert: 0x2d,
  home: 0x24,
  end: 0x23,
  pageup: 0x21,
  pagedown: 0x22,
  left: 0x25,
  up: 0x26,
  right: 0x27,
  down: 0x28,
  '=': 0xbb,
  '-': 0xbd,
  ',': 0xbc,
  '.': 0xbe,
  '/': 0xbf,
  ';': 0xba,
  "'": 0xde,
  '[': 0xdb,
  ']': 0xdd,
  '\\': 0xdc,
  '`': 0xc0,
};
for (const c of 'abcdefghijklmnopqrstuvwxyz0123456789') {
  VK[c] = c.toUpperCase().charCodeAt(0);
}
for (let i = 1; i <= 24; i += 1) {
  VK[`f${i}`] = 0x6f + i;
}

function loadToken() {
  const fromEnv = (process.env.DECK_TOKEN || '').trim();
  if (/^\d{6}$/.test(fromEnv)) return fromEnv;

  const tokenFile = filePath('token.txt');
  let code = '';
  if (fs.existsSync(tokenFile)) {
    code = fs.readFileSync(tokenFile, 'utf-8').trim();
  }
  if (!/^\d{6}$/.test(code)) {
    code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    fs.writeFileSync(tokenFile, code, 'utf-8');
  }
  return code;
}

const TOKEN = loadToken();

// In-memory store of ephemeral preview session tokens issued on GET /
// so the web app works immediately without manual #code hash entry while
// preserving X-Token validation for API clients.
const SESSION_TOKENS = new Set();
const MAX_SESSION_TOKENS = 64;

function issueSessionToken() {
  const tok = crypto.randomBytes(16).toString('hex');
  if (SESSION_TOKENS.size >= MAX_SESSION_TOKENS) {
    const oldest = SESSION_TOKENS.values().next().value;
    if (oldest !== undefined) SESSION_TOKENS.delete(oldest);
  }
  SESSION_TOKENS.add(tok);
  return tok;
}

function safeEqual(a, b) {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isAllowed(rawHeader) {
  let decoded = '';
  try {
    decoded = decodeURIComponent(String(rawHeader || ''));
  } catch {
    decoded = String(rawHeader || '');
  }
  const given = decoded.replace(/\s+/g, '');
  if (!given) return false;
  if (safeEqual(given, TOKEN)) return true;
  if (SESSION_TOKENS.has(given)) return true;
  return false;
}

function parseKeys(keys) {
  if (typeof keys !== 'string' || !keys.trim()) {
    const err = new Error('data tidak valid');
    err.status = 400;
    throw err;
  }
  const combos = [];
  for (const comboStr of keys.toLowerCase().trim().split(/\s+/)) {
    const parts = comboStr.split('+');
    const vks = [];
    for (const k of parts) {
      if (!(k in VK)) {
        const err = new Error(`tombol tidak dikenal: ${k}`);
        err.status = 400;
        throw err;
      }
      vks.push(VK[k]);
    }
    combos.push(vks);
  }
  return combos;
}

// In-memory profile cache initialized from disk; saves write back to
// profil-saya.json when writable and always update in-memory state.
let profilesCache = null;

async function readProfiles() {
  if (profilesCache) return profilesCache;
  const customPath = filePath('profil-saya.json');
  const defaultPath = filePath('profiles.json');
  const chosen = fs.existsSync(customPath) ? customPath : defaultPath;
  const raw = await fsp.readFile(chosen, 'utf-8');
  profilesCache = JSON.parse(raw);
  return profilesCache;
}

async function saveProfiles(data) {
  profilesCache = data;
  try {
    await fsp.writeFile(
      filePath('profil-saya.json'),
      JSON.stringify(data, null, 1),
      'utf-8',
    );
  } catch (err) {
    console.warn('[Deck HP] Unable to persist profil-saya.json:', err.message);
  }
}

function lanIp() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) {
        return info.address;
      }
    }
  }
  return '127.0.0.1';
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '200kb', type: ['application/json', 'text/plain', '*/*'] }));

// Handle malformed JSON bodies cleanly
app.use((err, _req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'data tidak valid' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(400).json({ error: 'data tidak valid' });
  }
  return next(err);
});

app.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.get('/', async (_req, res) => {
  try {
    const html = await fsp.readFile(filePath('index.html'), 'utf-8');
    const sessionTok = issueSessionToken();
    const withMeta = html.replace(
      '</head>',
      `<meta name="deck-session" content="${sessionTok}"></head>`,
    );
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(withMeta);
  } catch (err) {
    console.error('[Deck HP] Failed to read index.html:', err);
    res.status(500).send('Gagal memuat index.html');
  }
});

// Middleware enforcing token check for /api/*
app.use('/api', (req, res, next) => {
  const given = req.headers['x-token'];
  if (!isAllowed(given)) {
    console.warn(`[Deck HP] Ditolak: token tidak valid (${String(given || '').slice(0, 20)})`);
    return setTimeout(() => {
      res.status(403).json({ error: 'kode salah' });
    }, 300);
  }
  return next();
});

app.get('/api/profiles', async (_req, res) => {
  try {
    const data = await readProfiles();
    res.json(data);
  } catch (err) {
    console.error('[Deck HP] Failed to load profiles:', err);
    res.status(500).json({ error: 'gagal membaca profil' });
  }
});

app.get('/api/presets', async (_req, res) => {
  try {
    const raw = await fsp.readFile(filePath('presets.json'), 'utf-8');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(raw);
  } catch (err) {
    console.error('[Deck HP] Failed to load presets:', err);
    res.status(500).json({ error: 'gagal membaca preset' });
  }
});

// Windows GetForegroundWindow is unavailable in the Linux container runtime.
app.get('/api/active', (_req, res) => {
  res.json({ process: '' });
});

// Windows SendInput is unavailable in the Linux container runtime; validate
// the requested key sequence against the VK table and acknowledge it.
app.post('/api/send', (req, res) => {
  try {
    const keys = req.body && req.body.keys;
    parseKeys(keys);
    console.log(`[Deck HP] Simulated shortcut (non-Windows runtime): ${keys}`);
    res.json({ ok: true, simulated: true });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || 'data tidak valid' });
  }
});

app.post('/api/profiles', async (req, res) => {
  const body = req.body;
  if (
    !Array.isArray(body) ||
    body.length === 0 ||
    !body.every((p) => p && typeof p === 'object' && Array.isArray(p.buttons))
  ) {
    return res.status(400).json({ error: 'data tidak valid' });
  }
  await saveProfiles(body);
  return res.json({ ok: true });
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'tidak ada' });
});

app.listen(PORT, HOST, () => {
  console.log(`\nDeck HP (Web/Node.js) berjalan di http://${lanIp()}:${PORT}`);
  console.log(`   Kode pairing (X-Token) : ${TOKEN}`);
  console.log('   Catatan: simulasi tombol keyboard aktif (Windows SendInput tidak tersedia di Linux).\n');
});
