interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ meta?: { changes?: number } }>;
}

interface D1Database {
  prepare(sql: string): D1Statement;
}

interface R2ObjectBody {
  body: ReadableStream<Uint8Array>;
  httpMetadata?: { contentType?: string };
}

interface R2Bucket {
  put(key: string, value: ArrayBuffer, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
  delete(keys: string | string[]): Promise<void>;
  list(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<{
    objects: Array<{ key: string }>;
    truncated: boolean;
    cursor?: string;
  }>;
}

interface RuntimeEnv {
  DB: D1Database;
  PHOTOS: R2Bucket;
  APP_PASSWORD?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
}

interface PagesContext {
  request: Request;
  env: RuntimeEnv;
}

interface AppStatePayload {
  role: 'Worker' | 'Admin';
  customers: unknown[];
  sessions: unknown[];
  notifications: unknown[];
}

const SESSION_COOKIE = 'judmi_session';
const SESSION_SECONDS = 12 * 60 * 60;
const WORKER_SESSION_SECONDS = 400 * 24 * 60 * 60;
const WORKER_PASSWORD_ITERATIONS = 100_000;
const WORKER_PASSWORD_MIN_LENGTH = 8;
const WORKER_PASSWORD_MAX_LENGTH = 128;
const MAX_STATE_BYTES = 10 * 1024 * 1024;
const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
const PHOTO_ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;
const PHOTO_VARIANTS = new Set(['normal', 'hd']);
const encoder = new TextEncoder();

function json(data: unknown, status = 200, extraHeaders: HeadersInit = {}): Response {
  const headers = new Headers(extraHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(JSON.stringify(data), { status, headers });
}

function isValidAppState(candidate: unknown): candidate is AppStatePayload {
  if (!candidate || typeof candidate !== 'object') return false;
  const value = candidate as Record<string, unknown>;
  return (
    (value.role === 'Worker' || value.role === 'Admin') &&
    Array.isArray(value.customers) &&
    Array.isArray(value.sessions) &&
    Array.isArray(value.notifications)
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string): Uint8Array | null {
  try {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(normalized + '='.repeat((4 - (normalized.length % 4)) % 4));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

async function signingKey(password: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(`judmi-pressing-session-v1:${password}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function createSessionToken(
  password: string,
  claims: { phone?: string; role?: 'Worker' } = {}
): Promise<string> {
  const session = claims.role === 'Worker'
    ? claims
    : { ...claims, exp: Date.now() + SESSION_SECONDS * 1000 };
  const payload = toBase64Url(encoder.encode(JSON.stringify(session)));
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await signingKey(password), encoder.encode(payload)));
  return `${payload}.${toBase64Url(signature)}`;
}

function cookieValue(request: Request, name: string): string | null {
  const raw = request.headers.get('Cookie');
  if (!raw) return null;
  for (const item of raw.split(';')) {
    const [key, ...value] = item.trim().split('=');
    if (key === name) return value.join('=') || null;
  }
  return null;
}

async function readSessionClaims(
  request: Request,
  password: string
): Promise<{ exp?: number; phone?: string; role?: 'Worker' } | null> {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;
  const signatureBytes = fromBase64Url(signature);
  const payloadBytes = fromBase64Url(payload);
  if (!signatureBytes || !payloadBytes) return null;
  try {
    const signatureBuffer = new ArrayBuffer(signatureBytes.byteLength);
    new Uint8Array(signatureBuffer).set(signatureBytes);
    const valid = await crypto.subtle.verify('HMAC', await signingKey(password), signatureBuffer, encoder.encode(payload));
    if (!valid) return null;
    const session = JSON.parse(new TextDecoder().decode(payloadBytes)) as { exp?: number; phone?: string; role?: 'Worker' };
    const isPersistentWorkerSession = session.role === 'Worker' && session.exp === undefined;
    if (!isPersistentWorkerSession && (typeof session.exp !== 'number' || session.exp <= Date.now())) return null;
    return { exp: session.exp, phone: session.phone, role: session.role };
  } catch {
    return null;
  }
}

async function hasValidSession(request: Request, password: string): Promise<boolean> {
  return (await readSessionClaims(request, password)) !== null;
}

async function constantTimeMatches(left: string, right: string): Promise<boolean> {
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(left)),
    crypto.subtle.digest('SHA-256', encoder.encode(right)),
  ]);
  const aBytes = new Uint8Array(a);
  const bBytes = new Uint8Array(b);
  let difference = 0;
  for (let index = 0; index < aBytes.length; index += 1) difference |= aBytes[index] ^ bBytes[index];
  return difference === 0;
}

function normalizeWorkerPhone(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\D/g, '') : '';
}

async function hashWorkerPassword(password: string, salt: string): Promise<string> {
  const saltBytes = fromBase64Url(salt);
  if (!saltBytes) throw new Error('Invalid worker password salt.');
  const saltBuffer = new ArrayBuffer(saltBytes.byteLength);
  new Uint8Array(saltBuffer).set(saltBytes);
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: saltBuffer, iterations: WORKER_PASSWORD_ITERATIONS },
    key,
    256
  );
  return toBase64Url(new Uint8Array(bits));
}

async function verifyWorkerPassword(password: string, salt: string, expectedHash: string): Promise<boolean> {
  return constantTimeMatches(await hashWorkerPassword(password, salt), expectedHash);
}

function originIsSame(request: Request): boolean {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function sessionCookie(value: string, maxAge: number): string {
  return `${SESSION_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;
}

function parsePhotoPath(pathname: string): { id: string; variant: string } | null {
  const match = pathname.match(/^\/api\/photos\/([^/]+)\/([^/]+)$/);
  if (!match) return null;
  try {
    const id = decodeURIComponent(match[1]);
    const variant = decodeURIComponent(match[2]);
    if (!PHOTO_ID_RE.test(id) || !PHOTO_VARIANTS.has(variant)) return null;
    return { id, variant };
  } catch {
    return null;
  }
}

function detectImageType(bytes: Uint8Array, declaredType: string | null): string {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (
    bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return 'image/webp';
  if (bytes.length >= 3 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (/^image\/(?:jpeg|png|webp|gif|heic|heif|avif)$/i.test(declaredType || '')) return declaredType!.toLowerCase();
  return 'image/jpeg';
}

async function clearAppPhotos(bucket: R2Bucket): Promise<void> {
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix: 'photos/', cursor, limit: 1000 });
    if (page.objects.length) await bucket.delete(page.objects.map((object) => object.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

async function handleAiAnalysis(request: Request, env: RuntimeEnv): Promise<Response> {
  let body: { prompt?: unknown; businessSnapshot?: unknown };
  try {
    body = await request.json() as typeof body;
  } catch {
    return json({ error: 'Invalid JSON request.' }, 400);
  }
  if (typeof body.prompt !== 'string' || !body.prompt.trim()) return json({ error: 'A question or prompt is required.' }, 400);
  if (!env.GEMINI_API_KEY) {
    return json({ error: 'Gemini API key is not configured in Cloudflare Pages environment variables. Showing live ledger calculations below.', code: 'NO_API_KEY' }, 503);
  }

  const systemInstruction =
    'You are the operations analyst for Judmi Pressing, a laundry and dry-cleaning business in Cameroon using FCFA currency. ' +
    'Provide concise, practical, bulleted business insights grounded strictly in the JSON snapshot provided. ' +
    'Refer to customers by name and date/price, never print internal database IDs (like sess-101 or cust-esther), and never invent data not in the snapshot.';
  const model = env.GEMINI_MODEL || 'gemini-4-hydrogen';
  let lastMessage = 'Failed to generate AI analysis.';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: 'user', parts: [{ text: `Business Data Snapshot (JSON):\n${JSON.stringify(body.businessSnapshot ?? {}, null, 2)}\n\nOwner/Worker Request:\n${body.prompt}` }] }],
        }),
      });
      const result = await response.json() as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        error?: { message?: string };
      };
      if (!response.ok) {
        lastMessage = result.error?.message || `Gemini request failed with status ${response.status}.`;
        if (attempt === 0 && response.status === 503) {
          await new Promise((resolve) => setTimeout(resolve, 600));
          continue;
        }
        return json({ error: lastMessage }, 503);
      }
      const answer = result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
      if (!answer) return json({ error: 'Empty response received from AI model.' }, 502);
      return json({ analysis: answer });
    } catch (error) {
      lastMessage = error instanceof Error ? error.message : lastMessage;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        continue;
      }
    }
  }
  return json({ error: lastMessage }, 503);
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  if (!pathname.startsWith('/api/')) return json({ error: 'Not found.' }, 404);
  if (!originIsSame(request) && request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'Cross-origin request rejected.' }, 403);
  }

  if (pathname === '/api/auth/session' && request.method === 'GET') {
    if (!env.APP_PASSWORD || env.APP_PASSWORD.length < 16) return json({ authenticated: false, configured: false });
    return json({ authenticated: await hasValidSession(request, env.APP_PASSWORD), configured: true });
  }

  if (pathname === '/api/auth/login' && request.method === 'POST') {
    if (!env.APP_PASSWORD || env.APP_PASSWORD.length < 16) {
      return json({ error: 'Sign-in is not configured. Ask the site owner to add a secure app password in Cloudflare.' }, 503);
    }
    let body: { password?: unknown };
    try {
      body = await request.json() as typeof body;
    } catch {
      return json({ error: 'Invalid JSON request.' }, 400);
    }
    if (typeof body.password !== 'string' || body.password.length > 1024 || !(await constantTimeMatches(body.password, env.APP_PASSWORD))) {
      return json({ error: 'Incorrect password.' }, 401);
    }
    const token = await createSessionToken(env.APP_PASSWORD);
    return json({ authenticated: true }, 200, { 'Set-Cookie': sessionCookie(token, SESSION_SECONDS) });
  }

  if (pathname === '/api/auth/logout' && request.method === 'POST') {
    return json({ authenticated: false }, 200, { 'Set-Cookie': sessionCookie('', 0) });
  }

  if (pathname === '/api/auth/worker/status' && request.method === 'GET') {
    const row = await env.DB.prepare('SELECT COUNT(*) AS worker_count FROM worker_accounts').first<{ worker_count: number | string }>();
    return json({ hasWorkers: Number(row?.worker_count ?? 0) > 0 });
  }

  if (pathname === '/api/auth/worker/signup' && request.method === 'POST') {
    if (!env.APP_PASSWORD || env.APP_PASSWORD.length < 16) {
      return json({ error: 'Worker sign-up is not configured. Ask the site owner for help.' }, 503);
    }
    let body: { phone?: unknown; password?: unknown };
    try {
      body = await request.json() as typeof body;
    } catch {
      return json({ error: 'Invalid JSON request.' }, 400);
    }
    const phone = normalizeWorkerPhone(body.phone);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!/^\d{3,15}$/.test(phone)) return json({ error: 'Please enter a valid phone number (3–15 digits).' }, 400);
    if (password.length < WORKER_PASSWORD_MIN_LENGTH || password.length > WORKER_PASSWORD_MAX_LENGTH) {
      return json({ error: `Password must be ${WORKER_PASSWORD_MIN_LENGTH}–${WORKER_PASSWORD_MAX_LENGTH} characters.` }, 400);
    }

    const salt = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
    const passwordHash = await hashWorkerPassword(password, salt);
    const insert = await env.DB.prepare(
      'INSERT INTO worker_accounts (id, phone, password_salt, password_hash, created_at) SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM worker_accounts)'
    ).bind(`wrk-${crypto.randomUUID()}`, phone, salt, passwordHash, new Date().toISOString()).run();
    if (insert.meta?.changes !== 1) {
      return json({ error: 'Worker sign-up is closed because an account already exists. Please log in.' }, 409);
    }

    const token = await createSessionToken(env.APP_PASSWORD, { phone, role: 'Worker' });
    return json({ ok: true, authenticated: true, worker: { phone, role: 'Worker' } }, 200, {
      'Set-Cookie': sessionCookie(token, WORKER_SESSION_SECONDS),
    });
  }

  if (pathname === '/api/auth/worker/login' && request.method === 'POST') {
    if (!env.APP_PASSWORD || env.APP_PASSWORD.length < 16) {
      return json({ error: 'Worker sign-in is not configured. Ask the site owner for help.' }, 503);
    }
    let body: { phone?: unknown; password?: unknown };
    try {
      body = await request.json() as typeof body;
    } catch {
      return json({ error: 'Invalid JSON request.' }, 400);
    }
    const phone = normalizeWorkerPhone(body.phone);
    const password = typeof body.password === 'string' ? body.password : '';
    if (!/^\d{3,15}$/.test(phone) || !password || password.length > WORKER_PASSWORD_MAX_LENGTH) {
      return json({ error: 'Enter a valid phone number and password.' }, 400);
    }
    const worker = await env.DB.prepare(
      'SELECT phone, password_salt, password_hash FROM worker_accounts WHERE phone = ?'
    ).bind(phone).first<{ phone: string; password_salt: string; password_hash: string }>();
    if (!worker || !(await verifyWorkerPassword(password, worker.password_salt, worker.password_hash))) {
      return json({ error: 'Invalid phone number or password.' }, 401);
    }

    const token = await createSessionToken(env.APP_PASSWORD, { phone: worker.phone, role: 'Worker' });
    return json({ ok: true, authenticated: true, worker: { phone: worker.phone, role: 'Worker' } }, 200, {
      'Set-Cookie': sessionCookie(token, WORKER_SESSION_SECONDS),
    });
  }

  if (pathname === '/api/auth/worker/verify' && request.method === 'GET') {
    if (!env.APP_PASSWORD || env.APP_PASSWORD.length < 16) return json({ authenticated: false }, 503);
    const session = await readSessionClaims(request, env.APP_PASSWORD);
    if (session?.role !== 'Worker' || !session.phone) return json({ authenticated: false }, 401);
    const token = await createSessionToken(env.APP_PASSWORD, { phone: session.phone, role: 'Worker' });
    return json({ authenticated: true, worker: { phone: session.phone, role: session.role } }, 200, {
      'Set-Cookie': sessionCookie(token, WORKER_SESSION_SECONDS),
    });
  }

  if (!env.APP_PASSWORD || env.APP_PASSWORD.length < 16) {
    return json({ error: 'Sign-in is not configured.' }, 503);
  }
  if (!(await hasValidSession(request, env.APP_PASSWORD))) return json({ error: 'Authentication required.' }, 401);

  if (pathname === '/api/state' && request.method === 'GET') {
    const row = await env.DB.prepare('SELECT payload, updated_at FROM app_state WHERE id = 1').first<{ payload: string; updated_at: number }>();
    if (!row) return json({ state: null, updatedAt: 0 });
    try {
      const state = JSON.parse(row.payload);
      if (!isValidAppState(state)) return json({ error: 'Stored app state is invalid.' }, 500);
      return json({ state, updatedAt: Number(row.updated_at) || 0 });
    } catch {
      return json({ error: 'Stored app state is invalid.' }, 500);
    }
  }

  if (pathname === '/api/state' && request.method === 'PUT') {
    const declaredLength = Number(request.headers.get('Content-Length') || 0);
    if (declaredLength > MAX_STATE_BYTES) return json({ error: 'State payload is too large.' }, 413);
    let body: { state?: unknown };
    try {
      body = await request.json() as typeof body;
    } catch {
      return json({ error: 'Invalid JSON request.' }, 400);
    }
    if (!isValidAppState(body.state)) return json({ error: 'Invalid application state payload.' }, 400);
    const prior = await env.DB.prepare('SELECT updated_at FROM app_state WHERE id = 1').first<{ updated_at: number }>();
    const updatedAt = Math.max(Date.now(), (Number(prior?.updated_at) || 0) + 1);
    await env.DB.prepare('INSERT INTO app_state (id, payload, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at')
      .bind(JSON.stringify(body.state), updatedAt)
      .run();
    return json({ ok: true, updatedAt });
  }

  if (pathname === '/api/reset' && request.method === 'POST') {
    let body: { state?: unknown } = {};
    try {
      body = await request.json() as typeof body;
    } catch {
      // Preserve the existing reset behavior: malformed or absent payload resets to an empty state.
    }
    await clearAppPhotos(env.PHOTOS);
    if (isValidAppState(body.state)) {
      const updatedAt = Date.now();
      await env.DB.prepare('INSERT INTO app_state (id, payload, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at')
        .bind(JSON.stringify(body.state), updatedAt)
        .run();
      return json({ ok: true, state: body.state, updatedAt });
    }
    await env.DB.prepare('DELETE FROM app_state WHERE id = 1').run();
    return json({ ok: true, state: null, updatedAt: 0 });
  }

  const photoPath = parsePhotoPath(pathname);
  if (photoPath && request.method === 'POST') {
    const declaredLength = Number(request.headers.get('Content-Length') || 0);
    if (declaredLength > MAX_PHOTO_BYTES) return json({ error: 'Photo is too large.' }, 413);
    const bytes = await request.arrayBuffer();
    if (!bytes.byteLength) return json({ error: 'Empty photo payload.' }, 400);
    if (bytes.byteLength > MAX_PHOTO_BYTES) return json({ error: 'Photo is too large.' }, 413);
    const key = `photos/${photoPath.id}-${photoPath.variant}.img`;
    const type = detectImageType(new Uint8Array(bytes), request.headers.get('Content-Type'));
    await env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: type } });
    return json({ ok: true, url: `/api/photos/${encodeURIComponent(photoPath.id)}/${photoPath.variant}` });
  }

  if (photoPath && request.method === 'GET') {
    const object = await env.PHOTOS.get(`photos/${photoPath.id}-${photoPath.variant}.img`);
    if (!object) return json({ error: 'Photo not found.' }, 404);
    return new Response(object.body, {
      headers: {
        'Content-Type': object.httpMetadata?.contentType || 'image/jpeg',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (pathname === '/api/photos' && request.method === 'DELETE') {
    let body: { ids?: unknown };
    try {
      body = await request.json() as typeof body;
    } catch {
      return json({ error: 'Invalid JSON request.' }, 400);
    }
    const ids = Array.isArray(body.ids)
      ? body.ids.filter((id): id is string => typeof id === 'string' && PHOTO_ID_RE.test(id))
      : [];
    const keys = ids.flatMap((id) => [`photos/${id}-normal.img`, `photos/${id}-hd.img`]);
    if (keys.length) await env.PHOTOS.delete(keys);
    return json({ ok: true, deleted: ids.length });
  }

  if (pathname === '/api/ai-analysis' && request.method === 'POST') return handleAiAnalysis(request, env);

  return json({ error: 'Not found.' }, 404);
}
