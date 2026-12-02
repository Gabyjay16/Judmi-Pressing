import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest } from './api/[[path]]';

type TestWorker = {
  phone: string;
  password_salt: string;
  password_hash: string;
};

type TestStatement = {
  bind: (...values: unknown[]) => TestStatement;
  first: <T>() => Promise<T | null>;
  run: () => Promise<{ meta: { changes: number } }>;
};

type TestContext = {
  request: Request;
  env: {
    DB: { prepare: (sql: string) => TestStatement };
    PHOTOS: unknown;
    APP_PASSWORD: string;
  };
};

function createTestContext(appPassword: string): TestContext {
  let worker: TestWorker | null = null;
  const database = {
    prepare(sql: string): TestStatement {
      let values: unknown[] = [];
      const statement: TestStatement = {
        bind(...nextValues) {
          values = nextValues;
          return statement;
        },
        async first<T>() {
          if (sql.includes('COUNT(*) AS worker_count')) {
            return { worker_count: worker ? 1 : 0 } as T;
          }
          if (sql.includes('FROM worker_accounts WHERE phone = ?')) {
            return worker && worker.phone === values[0] ? worker as T : null;
          }
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO worker_accounts')) {
            worker = {
              phone: String(values[1]),
              password_salt: String(values[2]),
              password_hash: String(values[3]),
            };
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 0 } };
        },
      };
      return statement;
    },
  };

  return {
    request: new Request('https://judmi.test/'),
    env: {
      DB: database,
      PHOTOS: {},
      APP_PASSWORD: appPassword,
    },
  };
}

async function callApi(
  context: TestContext,
  path: string,
  method: string,
  body?: unknown,
  cookie?: string
): Promise<Response> {
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (cookie) headers.set('Cookie', cookie);
  context.request = new Request(`https://judmi.test${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return onRequest(context as unknown as Parameters<typeof onRequest>[0]);
}

function cookiePair(response: Response): string {
  const setCookie = response.headers.get('Set-Cookie');
  assert.ok(setCookie, 'expected an authentication cookie');
  return setCookie.split(';', 1)[0];
}

function tokenPayload(cookie: string): Record<string, unknown> {
  const token = cookie.slice('judmi_session='.length);
  const payload = token.split('.')[0];
  const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(
    atob(normalized + '='.repeat((4 - normalized.length % 4) % 4)),
    (char) => char.charCodeAt(0)
  );
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}

test('worker login session has no token expiry and verify renews its persistent cookie until logout', async () => {
  const appPassword = 'a-secure-test-app-password';
  const context = createTestContext(appPassword);
  const signup = await callApi(context, '/api/auth/worker/signup', 'POST', {
    phone: '681234567',
    password: 'worker-pass-123',
  });
  assert.equal(signup.status, 200);

  const signupCookie = cookiePair(signup);
  assert.equal('exp' in tokenPayload(signupCookie), false);
  const login = await callApi(context, '/api/auth/worker/login', 'POST', {
    phone: '681234567',
    password: 'worker-pass-123',
  });
  assert.equal(login.status, 200);

  const initialCookie = cookiePair(login);
  const initialPayload = tokenPayload(initialCookie);
  assert.equal(initialPayload.role, 'Worker');
  assert.equal(initialPayload.phone, '681234567');
  assert.equal('exp' in initialPayload, false);
  assert.match(signup.headers.get('Set-Cookie') || '', /Max-Age=34560000/);

  const verify = await callApi(context, '/api/auth/worker/verify', 'GET', undefined, initialCookie);
  assert.equal(verify.status, 200);
  const refreshedCookie = cookiePair(verify);
  assert.equal(tokenPayload(refreshedCookie).role, 'Worker');
  assert.equal('exp' in tokenPayload(refreshedCookie), false);
  assert.match(verify.headers.get('Set-Cookie') || '', /Max-Age=34560000/);

  const secondVerify = await callApi(context, '/api/auth/worker/verify', 'GET', undefined, refreshedCookie);
  assert.equal(secondVerify.status, 200);

  const logout = await callApi(context, '/api/auth/logout', 'POST', undefined, refreshedCookie);
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('Set-Cookie') || '', /Max-Age=0/);
});

test('administrator-password sessions retain their existing 12-hour expiry', async () => {
  const context = createTestContext('a-secure-test-app-password');
  const response = await callApi(context, '/api/auth/login', 'POST', {
    password: 'a-secure-test-app-password',
  });
  assert.equal(response.status, 200);
  const cookie = cookiePair(response);
  const payload = tokenPayload(cookie);
  assert.equal(typeof payload.exp, 'number');
  assert.ok((payload.exp as number) > Date.now());
  assert.match(response.headers.get('Set-Cookie') || '', /Max-Age=43200/);
});
