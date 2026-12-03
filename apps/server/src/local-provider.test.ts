import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import fastify from 'fastify';
import { LocalProviderStore } from './local-provider.js';
import { registerLocalProviderRoutes } from './local-provider-routes.js';

const roots: string[] = [];
async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'memora-local-provider-'));
  roots.push(root);
  return { root, store: new LocalProviderStore(root), filePath: path.join(root, '.pi', 'models.json') };
}
afterEach(async () => { await Promise.all(roots.splice(0).map(root => fs.rm(root, { recursive: true, force: true }))); });

describe('LocalProviderStore', () => {
  it('writes a local provider preserving other models.json providers', async () => {
    const { store, filePath } = await fixture();
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify({ providers: { other: { baseUrl: 'https://example.test', api: 'openai-completions' } } }), { mode: 0o600 });
    const status = await store.save({ baseUrl: 'http://127.0.0.1:11434/v1', models: [{ id: 'qwen3:8b', name: 'Qwen 8B', contextWindow: 32768, maxTokens: 4096 }] });
    expect(status).toMatchObject({ configured: true, baseUrl: 'http://127.0.0.1:11434/v1', models: [{ id: 'qwen3:8b' }] });
    expect((await fs.stat(filePath)).mode & 0o777).toBe(0o600);
    const document = JSON.parse(await fs.readFile(filePath, 'utf8'));
    expect(document.providers.other).toMatchObject({ baseUrl: 'https://example.test' });
    expect(document.providers.local).toMatchObject({ api: 'openai-completions', models: [{ id: 'qwen3:8b', input: ['text'] }] });
  });

  it('validates URL, models and existing invalid files', async () => {
    const { store, filePath } = await fixture();
    await expect(store.save({ baseUrl: 'file:///tmp/test', models: [{ id: 'x', name: 'x' }] })).rejects.toMatchObject({ code: 'invalid_local_base_url' });
    await expect(store.save({ baseUrl: 'http://127.0.0.1:11434/v1', models: [] })).rejects.toMatchObject({ code: 'invalid_local_models' });
    await expect(store.save({ baseUrl: 'http://127.0.0.1:11434/v1', models: [{ id: 'x', name: 'x' }, { id: 'x', name: 'y' }] })).rejects.toMatchObject({ code: 'invalid_local_models' });
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, '{bad', { mode: 0o600 });
    await expect(store.save({ baseUrl: 'http://127.0.0.1:11434/v1', models: [{ id: 'x', name: 'x' }] })).rejects.toMatchObject({ code: 'invalid_models_file' });
  });

  it('exposes GET and PUT admin routes', async () => {
    const { store } = await fixture();
    const app = fastify();
    registerLocalProviderRoutes(app, { store });
    try {
      const before = await app.inject({ method: 'GET', url: '/api/admin/local-provider' });
      expect(before.json().status.configured).toBe(false);
      const saved = await app.inject({ method: 'PUT', url: '/api/admin/local-provider', payload: { baseUrl: 'http://127.0.0.1:11434/v1', models: [{ id: 'local-chat', name: 'Local Chat' }] } });
      expect(saved.statusCode).toBe(200);
      expect(saved.json().status.configured).toBe(true);
      const after = await app.inject({ method: 'GET', url: '/api/admin/local-provider' });
      expect(after.json().status.models[0].id).toBe('local-chat');
    } finally { await app.close(); }
  });
});
