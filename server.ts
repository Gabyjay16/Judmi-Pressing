import express from 'express';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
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

app.use(express.json({ limit: '10mb' }));

const SESSION_COOKIE = 'judmi_session';
const SESSION_SECONDS = 12 * 60 * 60;

function cookieValue(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  for (const item of cookieHeader.split(';')) {
    const [key, ...value] = item.trim().split('=');
    if (key === SESSION_COOKIE) return value.join('=') || null;
  }
  return null;
}

function sessionKey(password: string): string {
  return `judmi-pressing-session-v1:${password}`;
}

function createSessionToken(password: string): string {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + SESSION_SECONDS * 1000 })).toString('base64url');
  const signature = createHmac('sha256', sessionKey(password)).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function hasValidSession(cookieHeader: string | undefined, password: string): boolean {
  const token = cookieValue(cookieHeader);
  if (!token) return false;
  const [payload, encodedSignature, extra] = token.split('.');
  if (!payload || !encodedSignature || extra) return false;
  try {
    const expected = createHmac('sha256', sessionKey(password)).update(payload).digest();
    const supplied = Buffer.from(encodedSignature, 'base64url');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number };
    return typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

app.get('/api/auth/session', (req, res) => {
  const password = process.env.APP_PASSWORD;
  if ((!password || password.length < 16) && process.env.NODE_ENV !== 'production') {
    res.json({ authenticated: true, configured: false, development: true });
    return;
  }
  res.json({ authenticated: Boolean(password && password.length >= 16 && hasValidSession(req.headers.cookie, password)), configured: Boolean(password && password.length >= 16) });
});

app.post('/api/auth/login', (req, res) => {
  const password = process.env.APP_PASSWORD;
  if ((!password || password.length < 16) && process.env.NODE_ENV !== 'production') {
    res.json({ authenticated: true, development: true });
    return;
  }
  if (!password || password.length < 16) {
    res.status(503).json({ error: 'Sign-in is not configured.' });
    return;
  }
  const submitted = req.body?.password;
  if (typeof submitted !== 'string' || submitted.length > 1024) {
    res.status(401).json({ error: 'Incorrect password.' });
    return;
  }
  const submittedHash = createHash('sha256').update(submitted).digest();
  const configuredHash = createHash('sha256').update(password).digest();
  if (!timingSafeEqual(submittedHash, configuredHash)) {
    res.status(401).json({ error: 'Incorrect password.' });
    return;
  }
  res.cookie(SESSION_COOKIE, createSessionToken(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_SECONDS * 1000,
  });
  res.json({ authenticated: true });
});

app.post('/api/auth/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/' });
  res.json({ authenticated: false });
});

app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/auth/')) return next();
  const password = process.env.APP_PASSWORD;
  if ((!password || password.length < 16) && process.env.NODE_ENV !== 'production') return next();
  if (!password || password.length < 16) return res.status(503).json({ error: 'Sign-in is not configured.' });
  if (!hasValidSession(req.headers.cookie, password)) return res.status(401).json({ error: 'Authentication required.' });
  return next();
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
