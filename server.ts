import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const WORKERS_FILE = path.join(DATA_DIR, 'workers.json');
const AUTH_SECRET_FILE = path.join(DATA_DIR, 'auth-secret');
function loadOrCreateAuthTokenSecret(): string {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  try {
    const storedSecret = fs.readFileSync(AUTH_SECRET_FILE, 'utf8').trim();
    if (storedSecret.length >= 64) return storedSecret;
    throw new Error('The local authentication secret file is invalid.');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const generatedSecret = crypto.randomBytes(32).toString('hex');
  try {
    fs.writeFileSync(AUTH_SECRET_FILE, generatedSecret, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    return generatedSecret;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const storedSecret = fs.readFileSync(AUTH_SECRET_FILE, 'utf8').trim();
    if (storedSecret.length < 64) throw new Error('The local authentication secret file is invalid.');
    return storedSecret;
  }
}
const AUTH_TOKEN_SECRET = loadOrCreateAuthTokenSecret();
const WORKER_SESSION_SECONDS = 400 * 24 * 60 * 60;

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const PHOTO_ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;

function isValidPhotoId(id: string): boolean {
  return PHOTO_ID_RE.test(id);
}

function isValidVariant(variant: string): variant is 'normal' | 'hd' {
  return variant === 'normal' || variant === 'hd';
}

function detectImageMimeType(buf: Buffer): string {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return 'image/png';
  }
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (buf.length >= 3 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    return 'image/gif';
  }
  return 'image/jpeg';
}

function isValidAppState(candidate: unknown): candidate is {
  role: 'Worker' | 'Admin';
  customers: unknown[];
  sessions: unknown[];
  notifications: unknown[];
} {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  return (
    (obj.role === 'Worker' || obj.role === 'Admin') &&
    Array.isArray(obj.customers) &&
    Array.isArray(obj.sessions) &&
    Array.isArray(obj.notifications)
  );
}

let stateWriteQueue: Promise<void> = Promise.resolve();
let currentUpdatedAt = 0;

interface PersistedEnvelope {
  state: unknown;
  updatedAt: number;
}

async function readStateEnvelope(): Promise<PersistedEnvelope | null> {
  try {
    const raw = await fs.promises.readFile(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedEnvelope>;
    if (parsed && isValidAppState(parsed.state)) {
      currentUpdatedAt = typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now();
      return { state: parsed.state, updatedAt: currentUpdatedAt };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStateEnvelope(state: unknown): Promise<number> {
  const nextUpdatedAt = Math.max(Date.now(), currentUpdatedAt + 1);
  currentUpdatedAt = nextUpdatedAt;
  const payload = JSON.stringify({ state, updatedAt: nextUpdatedAt });
  const tmpFile = `${STATE_FILE}.${process.pid}.${Date.now()}.tmp`;

  const task = stateWriteQueue.then(async () => {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    await fs.promises.writeFile(tmpFile, payload, 'utf8');
    await fs.promises.rename(tmpFile, STATE_FILE);
  });

  stateWriteQueue = task.catch(() => undefined);
  return task.then(() => nextUpdatedAt);
}

interface WorkerCredentialRecord {
  id: string;
  phone: string;
  role: 'Worker' | 'Admin';
  salt: string;
  passwordHash: string;
  createdAt: string;
}

function normalizePhone(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/[^\d]/g, '') : '';
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function createWorkerToken(worker: Pick<WorkerCredentialRecord, 'id' | 'phone' | 'role'>): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: worker.id,
      phone: worker.phone,
      role: worker.role,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', AUTH_TOKEN_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyWorkerToken(
  token: string
): { sub: string; phone: string; role: 'Worker' | 'Admin'; exp?: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', AUTH_TOKEN_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub: string;
      phone: string;
      role: 'Worker' | 'Admin';
      exp?: number;
    };
    if (!parsed || (parsed.exp !== undefined && (typeof parsed.exp !== 'number' || parsed.exp < Date.now()))) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function readCookie(header: string | undefined, name: string): string | null {
  for (const item of (header || '').split(';')) {
    const separator = item.indexOf('=');
    if (separator < 0 || item.slice(0, separator).trim() !== name) continue;
    return item.slice(separator + 1).trim() || null;
  }
  return null;
}

function workerSessionCookie(token: string, maxAgeSeconds = WORKER_SESSION_SECONDS): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `judmi_session=${token}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; SameSite=Lax${secure}`;
}

async function readWorkers(): Promise<WorkerCredentialRecord[]> {
  try {
    const raw = await fs.promises.readFile(WORKERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WorkerCredentialRecord[]) : [];
  } catch {
    return [];
  }
}

async function writeWorkers(workers: WorkerCredentialRecord[]): Promise<void> {
  await fs.promises.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${WORKERS_FILE}.${process.pid}.${Date.now()}.tmp`;
  await fs.promises.writeFile(tmpFile, JSON.stringify(workers, null, 2), 'utf8');
  await fs.promises.rename(tmpFile, WORKERS_FILE);
}

app.use(express.json({ limit: '10mb' }));

app.get('/api/auth/worker/status', async (_req, res) => {
  const workers = await readWorkers();
  res.json({ hasWorkers: workers.length > 0 });
});

app.post('/api/auth/worker/signup', async (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!/^\d{3,15}$/.test(phone)) {
    res.status(400).json({ error: 'Please enter a valid phone number (3–15 digits).' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }

  const workers = await readWorkers();
  if (workers.some((w) => w.phone === phone)) {
    res.status(409).json({ error: 'A worker account with this phone number already exists. Please log in.' });
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const record: WorkerCredentialRecord = {
    id: `wrk-${Date.now()}`,
    phone,
    role: 'Worker',
    salt,
    passwordHash: hashPassword(password, salt),
    createdAt: new Date().toISOString(),
  };

  await writeWorkers([...workers, record]);
  const token = createWorkerToken(record);
  res.setHeader('Set-Cookie', workerSessionCookie(token));
  res.json({ ok: true, authenticated: true, worker: { id: record.id, phone: record.phone, role: record.role } });
});

app.post('/api/auth/worker/login', async (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!/^\d{3,15}$/.test(phone) || !password) {
    res.status(400).json({ error: 'Phone number and password are required.' });
    return;
  }

  const workers = await readWorkers();
  const worker = workers.find((w) => w.phone === phone);
  if (!worker || !verifyPassword(password, worker.salt, worker.passwordHash)) {
    res.status(401).json({ error: 'Invalid phone number or password.' });
    return;
  }

  const token = createWorkerToken(worker);
  res.setHeader('Set-Cookie', workerSessionCookie(token));
  res.json({ ok: true, authenticated: true, worker: { id: worker.id, phone: worker.phone, role: worker.role } });
});

app.get('/api/auth/worker/verify', (req, res) => {
  const header = req.headers.authorization || '';
  const token = readCookie(req.headers.cookie, 'judmi_session') || (header.startsWith('Bearer ') ? header.slice(7).trim() : '');
  const payload = token ? verifyWorkerToken(token) : null;
  if (!payload) {
    res.status(401).json({ authenticated: false });
    return;
  }
  res.setHeader('Set-Cookie', workerSessionCookie(createWorkerToken({
    id: payload.sub,
    phone: payload.phone,
    role: payload.role,
  })));
  res.json({
    authenticated: true,
    worker: { id: payload.sub, phone: payload.phone, role: payload.role },
  });
});

app.post('/api/auth/logout', (_req, res) => {
  res.setHeader('Set-Cookie', workerSessionCookie('', 0));
  res.json({ authenticated: false });
});

app.get('/api/state', async (_req, res) => {
  const envelope = await readStateEnvelope();
  if (!envelope) {
    res.json({ state: null, updatedAt: 0 });
    return;
  }
  res.json(envelope);
});

app.put('/api/state', async (req, res) => {
  const candidate = req.body?.state;
  if (!isValidAppState(candidate)) {
    res.status(400).json({ error: 'Invalid application state payload.' });
    return;
  }
  try {
    const updatedAt = await writeStateEnvelope(candidate);
    res.json({ ok: true, updatedAt });
  } catch {
    res.status(500).json({ error: 'Failed to save site state.' });
  }
});

app.post('/api/reset', async (req, res) => {
  const candidate = req.body?.state;
  try {
    const existingFiles = await fs.promises.readdir(UPLOADS_DIR).catch(() => [] as string[]);
    await Promise.all(
      existingFiles.map((file) => fs.promises.unlink(path.join(UPLOADS_DIR, file)).catch(() => undefined))
    );
    if (isValidAppState(candidate)) {
      const updatedAt = await writeStateEnvelope(candidate);
      res.json({ ok: true, state: candidate, updatedAt });
      return;
    }
    await fs.promises.unlink(STATE_FILE).catch(() => undefined);
    currentUpdatedAt = 0;
    res.json({ ok: true, state: null, updatedAt: 0 });
  } catch {
    res.status(500).json({ error: 'Failed to reset site data.' });
  }
});

app.post(
  '/api/photos/:id/:variant',
  express.raw({ type: ['application/octet-stream', 'image/*'], limit: '25mb' }),
  async (req, res) => {
    const { id, variant } = req.params;
    if (!isValidPhotoId(id) || !isValidVariant(variant)) {
      res.status(400).json({ error: 'Invalid photo identifier or variant.' });
      return;
    }
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: 'Empty photo payload.' });
      return;
    }
    try {
      await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
      const filePath = path.join(UPLOADS_DIR, `${id}-${variant}.img`);
      await fs.promises.writeFile(filePath, body);
      res.json({ ok: true, url: `/api/photos/${id}/${variant}` });
    } catch {
      res.status(500).json({ error: 'Failed to save photo on server.' });
    }
  }
);

app.get('/api/photos/:id/:variant', async (req, res) => {
  const { id, variant } = req.params;
  if (!isValidPhotoId(id) || !isValidVariant(variant)) {
    res.status(400).json({ error: 'Invalid photo identifier or variant.' });
    return;
  }
  const filePath = path.join(UPLOADS_DIR, `${id}-${variant}.img`);
  try {
    const data = await fs.promises.readFile(filePath);
    const mimeType = detectImageMimeType(data);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(data);
  } catch {
    res.status(404).json({ error: 'Photo not found.' });
  }
});

app.delete('/api/photos', async (req, res) => {
  const ids: unknown[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const validIds: string[] = ids.filter(
    (id: unknown): id is string => typeof id === 'string' && isValidPhotoId(id)
  );
  await Promise.all(
    validIds.flatMap((id: string) => [
      fs.promises.unlink(path.join(UPLOADS_DIR, `${id}-normal.img`)).catch(() => undefined),
      fs.promises.unlink(path.join(UPLOADS_DIR, `${id}-hd.img`)).catch(() => undefined),
    ])
  );
  res.json({ ok: true, deleted: validIds.length });
});

app.post('/api/ai-analysis', async (req, res) => {
  const { prompt, businessSnapshot } = req.body ?? {};
  if (!prompt || typeof prompt !== 'string') {
    res.status(400).json({ error: 'A question or prompt is required.' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error: 'Gemini API key is not configured in Settings > Secrets. Showing live ledger calculations below.',
      code: 'NO_API_KEY',
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction =
      'You are the operations analyst for Judmi Pressing, a laundry and dry-cleaning business in Cameroon using FCFA currency. ' +
      'Provide concise, practical, bulleted business insights grounded strictly in the JSON snapshot provided. ' +
      'Refer to customers by name and date/price, never print internal database IDs (like sess-101 or cust-esther), and never invent data not in the snapshot.';

    let responseText = '';
    let lastError: unknown = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Business Data Snapshot (JSON):\n${JSON.stringify(businessSnapshot ?? {}, null, 2)}\n\nOwner/Worker Request:\n${prompt}`,
          config: {
            systemInstruction,
          },
        });
        responseText = response.text?.trim() ?? '';
        if (responseText) break;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : '';
        if (attempt === 0 && (msg.includes('503') || msg.includes('UNAVAILABLE'))) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        throw err;
      }
    }

    if (!responseText) {
      if (lastError) throw lastError;
      res.status(502).json({ error: 'Empty response received from AI model.' });
      return;
    }

    res.json({ analysis: responseText });
  } catch (err) {
    let message = err instanceof Error ? err.message : 'Failed to generate AI analysis.';
    try {
      const parsed = JSON.parse(message) as { error?: { message?: string } };
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // keep message as-is
    }
    res.status(503).json({ error: message });
  }
});

async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Judmi Pressing server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
