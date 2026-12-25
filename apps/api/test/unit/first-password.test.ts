import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import request from 'supertest';
import type { AuthProvider, AuthSession } from '../../src/auth/auth-provider.js';
import { PasswordDates } from '../../src/auth/password-dates.service.js';
import { Db } from '../../src/db/db.service.js';
import { testApp } from './test-app.js';

const USER = '0b1f6d2e-3c4a-4b5c-8d6e-7f8091a2b3c4';
const session: AuthSession = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  expiresIn: 3600,
  user: { id: USER, email: 'ana@example.com', fullName: null, isAdmin: false },
};

/** A login token as Supabase signs it; `how` says whether a password or an email code made it. */
async function login(how: 'password' | 'otp') {
  const { publicKey, privateKey } = await generateKeyPair('ES256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'ES256', use: 'sig' };
  const real = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) =>
    String(input instanceof Request ? input.url : input).endsWith('jwks.json')
      ? Promise.resolve(Response.json({ keys: [jwk] }))
      : real(input, init),
  );
  return new SignJWT({ email: 'ana@example.com', amr: [{ method: how, timestamp: 1 }] })
    .setProtectedHeader({ alg: 'ES256', kid: 'test' })
    .setSubject(USER)
    .setIssuer('http://127.0.0.1:54321/auth/v1')
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(privateKey);
}

// Which logins prove a password, and who may set the first one (T215). The database is a fake here; the real
// one is tested in test/integration/short-signup.test.ts.
describe('the first password', () => {
  let app: NestExpressApplication;
  const setPassword = vi.fn(async () => undefined);
  const signUp = vi.fn(async () => undefined);
  const mark = vi.fn<(userId: string) => Promise<void>>(async () => undefined);
  const isSet = vi.fn<(userId: string) => Promise<boolean>>(async () => false);

  beforeEach(async () => {
    vi.clearAllMocks();
    isSet.mockResolvedValue(false);
    const fake: Partial<AuthProvider> = {
      setPassword,
      signUp,
      signOut: async () => undefined,
      signInWithPassword: async () => session,
      verifySignupCode: async () => ({ ...session, user: { ...session.user, viaCode: true } }),
      verifyRecoveryCode: async () => session,
    };
    app = await testApp(fake);
    vi.spyOn(app.get(PasswordDates), 'mark').mockImplementation(mark);
    vi.spyOn(app.get(PasswordDates), 'isSet').mockImplementation(isSet);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  const post = (path: string, body: object, token?: string) => {
    const req = request(app.getHttpServer()).post(path).set('x-smartapp', '1');
    return (token ? req.set('authorization', `Bearer ${token}`) : req).send(body);
  };

  it('is saved for a code login with none yet, and dated', async () => {
    const token = await login('otp');
    await post('/auth/first-password', { newPassword: 'My-first-pass-1' }, token).expect(200);
    expect(setPassword).toHaveBeenCalledWith(USER, 'My-first-pass-1');
    expect(mark).toHaveBeenCalledWith(USER);
  });

  it('is refused once there is one', async () => {
    isSet.mockResolvedValue(true);
    const token = await login('otp');
    const res = await post('/auth/first-password', { newPassword: 'My-first-pass-1' }, token);
    expect([res.status, res.body.code]).toEqual([403, 'not_allowed']);
    expect(setPassword).not.toHaveBeenCalled();
  });

  it('is refused for a password login, and signed out', async () => {
    const token = await login('password');
    await post('/auth/first-password', { newPassword: 'My-first-pass-1' }, token).expect(403);
    await post('/auth/first-password', { newPassword: 'My-first-pass-1' }).expect(401);
    expect(setPassword).not.toHaveBeenCalled();
  });

  it('a password login is dated; an email code login is not', async () => {
    await post('/auth/sign-in', { email: 'ana@example.com', password: 'right-pass' }).expect(200);
    expect(mark).toHaveBeenCalledTimes(1);
    await post('/auth/sign-up/verify', { email: 'ana@example.com', code: '123456' }).expect(200);
    expect(mark).toHaveBeenCalledTimes(1);
    await post('/auth/forgot/reset', {
      email: 'ana@example.com',
      code: '123456',
      newPassword: 'My-new-pass-1',
    }).expect(200);
    expect(mark).toHaveBeenCalledTimes(2);
  });

  it('sign up works with no name, and still takes one from an older page', async () => {
    await post('/auth/sign-up', { email: 'ana@example.com' }).expect(200);
    await post('/auth/sign-up', { email: 'ana@example.com', fullName: 'Ana' }).expect(200);
    expect(signUp.mock.calls.map((c: unknown[]) => c[0])).toEqual([
      { email: 'ana@example.com', fullName: null },
      { email: 'ana@example.com', fullName: 'Ana' },
    ]);
  });
});

it('a password date that cannot be saved never stops the login', async () => {
  const db = { run: () => Promise.reject(new Error('down')) };
  const app = await testApp({});
  vi.spyOn(app.get(Db), 'run').mockImplementation(db.run);
  await expect(app.get(PasswordDates).mark(USER)).resolves.toBeUndefined();
  await app.close();
});
