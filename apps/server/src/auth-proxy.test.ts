import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import fastify from 'fastify';
import { AuthStore } from './auth.js';
import { registerAuthGuard, registerAuthRoutes } from './auth-routes.js';

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });

async function appFixture(secureCookie = true, trustProxy = false) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-auth-proxy-'));
  roots.push(root);
  const store = new AuthStore(root);
  await store.load();
  const app = fastify({ trustProxy });
  registerAuthGuard(app, { store, secureCookie });
  registerAuthRoutes(app, { store, secureCookie });
  app.post('/api/private', async () => ({ ok: true }));
  return { app, store };
}

async function setup(app: Awaited<ReturnType<typeof appFixture>>['app']) {
  const response = await app.inject({ method: 'POST', url: '/api/auth/setup', payload: { password: 'una-password-molto-lunga' } });
  expect(response.statusCode).toBe(201);
  return String(response.headers['set-cookie']).split(';')[0];
}

describe('auth proxy hardening', () => {
  it('imposta Secure sul cookie quando richiesto dal reverse proxy', async () => {
    const { app } = await appFixture(true);
    try {
      const response = await app.inject({ method: 'POST', url: '/api/auth/setup', payload: { password: 'una-password-molto-lunga' } });
      expect(response.statusCode).toBe(201);
      expect(String(response.headers['set-cookie'])).toContain('; Secure');
    } finally { await app.close(); }
  });

  it('rifiuta scritture con Origin diverso e accetta lo stesso host', async () => {
    const { app } = await appFixture();
    try {
      const cookie = await setup(app);
      const bad = await app.inject({
        method: 'POST', url: '/api/private', headers: { cookie, host: 'memora.example', origin: 'https://evil.example' },
      });
      expect(bad.statusCode).toBe(403);
      expect(bad.json()).toEqual({ error: 'invalid_origin' });
      const good = await app.inject({
        method: 'POST', url: '/api/private', headers: { cookie, host: 'memora.example', origin: 'https://memora.example' },
      });
      expect(good.statusCode).toBe(200);
    } finally { await app.close(); }
  });

  it('usa X-Forwarded-Host solo quando il proxy è trusted', async () => {
    const { app } = await appFixture(true, true);
    try {
      const cookie = await setup(app);
      const proxied = await app.inject({
        method: 'POST',
        url: '/api/private',
        headers: {
          cookie,
          host: '127.0.0.1:3000',
          'x-forwarded-host': 'memora.example',
          origin: 'https://memora.example',
        },
      });
      expect(proxied.statusCode).toBe(200);
    } finally { await app.close(); }
  });

  it('blocca il login dopo ripetuti errori dello stesso IP', async () => {
    const { app } = await appFixture();
    try {
      await setup(app);
      for (let attempt = 0; attempt < 5; attempt++) {
        const wrong = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: 'sbagliata' } });
        expect(wrong.statusCode).toBe(401);
      }
      const blocked = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { password: 'sbagliata' } });
      expect(blocked.statusCode).toBe(429);
      expect(blocked.headers['retry-after']).toBeTruthy();
    } finally { await app.close(); }
  });
});
