import { describe, expect, it, vi } from 'vitest';
import type { ProviderModel } from '@memora/shared';
import { ModelCatalogService } from './model-catalog.js';

const piOpenCode: ProviderModel[] = [
  { id: 'deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash', provider: 'opencode-go', api: 'openai-completions', contextWindow: 1000, reasoning: true, isFree: false },
  { id: 'beam-free', name: 'Beam Free', provider: 'opencode-go', api: 'openai-completions', contextWindow: 2000, reasoning: true, isFree: true },
];
const piOpenRouter: ProviderModel[] = [
  { id: 'openrouter/free', name: 'OpenRouter Free', provider: 'openrouter', api: 'openai-completions', contextWindow: 4096, reasoning: false, isFree: true },
];

function service(fetchImpl: typeof fetch, now = () => 1000) {
  return new ModelCatalogService({
    getPiModels: async provider => provider === 'openrouter' ? piOpenRouter : piOpenCode,
    getApiKey: provider => provider === 'opencode-go' ? 'test-key' : undefined,
    fetch: fetchImpl,
    now,
    ttlMs: 1000,
  });
}

describe('ModelCatalogService', () => {
  it('fetches the OpenRouter catalog remotely, excludes non-chat models and enriches known models with Pi metadata', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: [
      { id: 'openrouter/free', name: 'OpenRouter Free (live)', context_length: 8192, architecture: { input_modalities: ['text'], output_modalities: ['text'] }, pricing: { prompt: '0', completion: '0' }, top_provider: { max_completion_tokens: 2048 }, supported_parameters: ['reasoning'], endpoints: ['/api/v1/chat/completions'] },
      { id: 'new/model', name: 'New Model', context_length: 200000, architecture: { input_modalities: ['text', 'image', 'file'], output_modalities: ['text'] }, pricing: { prompt: '0.0000015', completion: '0.0000075' }, top_provider: { max_completion_tokens: 64000 }, reasoning: { supported_efforts: ['low', 'high', 'none'] }, endpoints: ['/api/v1/chat/completions', '/api/v1/messages'] },
      { id: 'image/only', name: 'Image Only', architecture: { output_modalities: ['image'] }, endpoints: ['/api/v1/chat/completions'] },
      { id: 'batch/only', name: 'Batch Only', architecture: { output_modalities: ['text'] }, endpoints: ['/api/v1/batches'] },
    ] }), { status: 200 })) as unknown as typeof fetch;
    const catalog = service(fetchImpl);
    const result = await catalog.getCatalog('openrouter');
    expect(result.source).toBe('remote');
    expect(result.models.map(model => model.id)).toEqual(['new/model', 'openrouter/free']);
    expect(result.models[0]).toMatchObject({
      api: 'openai-completions',
      baseUrl: 'https://openrouter.ai/api/v1',
      contextWindow: 200000,
      maxTokens: 64000,
      costInput: 1.5,
      costOutput: 7.5,
      isFree: false,
      input: ['text', 'image'],
      reasoning: true,
      reasoningLevels: ['low', 'high'],
    });
    expect(result.models[1]).toMatchObject({ api: 'openai-completions', name: 'OpenRouter Free (live)', costInput: 0, costOutput: 0, isFree: true, reasoning: true });
    const request = (fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls[0] as [string, RequestInit];
    expect(request[0]).toBe('https://openrouter.ai/api/v1/models');
    expect(request[1].headers).not.toHaveProperty('Authorization');
  });

  it('mantiene i router sintetici di Pi assenti dal catalogo remoto', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: [{ id: 'new/model', name: 'New', architecture: { output_modalities: ['text'] }, endpoints: ['/api/v1/chat/completions'] }] }), { status: 200 })) as unknown as typeof fetch;
    const catalog = new ModelCatalogService({
      getPiModels: async () => [{ id: 'auto', name: 'Auto Router', provider: 'openrouter', api: 'openai-completions', isFree: false }, { id: 'openai/gpt-5:batch', name: 'Batch', provider: 'openrouter', api: 'openai-completions', isFree: false }],
      getApiKey: () => undefined,
      fetch: fetchImpl,
    });
    expect((await catalog.getCatalog('openrouter')).models.map(model => model.id)).toEqual(['auto', 'new/model']);
  });

  it('prefers the personal OpenRouter catalog and falls back to the public one', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ id: 'public/model', name: 'Public', architecture: { output_modalities: ['text'] }, endpoints: ['/api/v1/chat/completions'] }] }), { status: 200 }));
    const catalog = new ModelCatalogService({
      getPiModels: async () => [],
      getApiKey: provider => provider === 'openrouter' ? 'or-key' : undefined,
      fetch: fetchImpl as unknown as typeof fetch,
    });
    const result = await catalog.getCatalog('openrouter');
    expect(result.models.map(model => model.id)).toEqual(['public/model']);
    const calls = (fetchImpl as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls;
    expect(calls[0]?.[0]).toBe('https://openrouter.ai/api/v1/models/user');
    expect((calls[0]?.[1].headers as Record<string, string>).Authorization).toBe('Bearer or-key');
    expect(calls[1]?.[0]).toBe('https://openrouter.ai/api/v1/models');
    expect(calls[1]?.[1].headers).not.toHaveProperty('Authorization');
  });

  it('fetches every remote OpenCode Go chat model, including models missing from Pi', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: [
      { id: 'deepseek-v4.1-flash', type: 'chat', name: 'DeepSeek V4.1 Flash 1017', canonical_id: 'deepseek/deepseek-v4.1-flash-1017', api: { 'chat-completions': { base_url: 'https://opencode.ai/inference/go/openai/v1' } }, capabilities: { reasoning: { supported: true, effort: ['low', 'high'] } }, modalities: { input: ['text', 'image'] }, limit: { context: 1_000_000, output: 384_000 }, cost: { text: { input: { price: 0.15 }, output: { price: 0.6 } } } },
      { id: 'beam-free', type: 'chat', name: 'Beam Free', limit: { context: 2000 }, cost: { text: { input: { price: 0 }, output: { price: 0 } } }, api: { 'chat-completions': {} } },
      { id: 'new-model', type: 'chat', name: 'New Model', recommended_api: 'responses', api: { responses: { base_url: 'https://opencode.ai/inference/go/openai/v1' } } },
      { id: 'claude-new', type: 'chat', name: 'Claude New', api: { messages: { base_url: 'https://opencode.ai/inference/go/anthropic/v1' } } },
      { id: 'embedding', type: 'embedding', name: 'Embedding', api: { embeddings: {} } },
      { id: 'decision', type: 'decision', name: 'Decision', api: { systemone: {} } },
    ] }), { status: 200 })) as unknown as typeof fetch;
    const catalog = service(fetchImpl);
    const result = await catalog.getCatalog('opencode-go');
    expect(result.source).toBe('remote');
    expect(result.models.map(model => model.id)).toEqual(['beam-free', 'claude-new', 'deepseek-v4.1-flash', 'new-model']);
    expect(result.models[2]).toMatchObject({ api: 'openai-completions', contextWindow: 1_000_000, maxTokens: 384_000, costInput: 0.15, isFree: false, reasoningLevels: ['low', 'high'] });
    expect(result.models[3]).toMatchObject({ api: 'openai-responses', baseUrl: 'https://opencode.ai/inference/go/openai/v1' });
    expect(result.models[1]).toMatchObject({ api: 'anthropic-messages', baseUrl: 'https://opencode.ai/inference/go/anthropic/v1' });
    expect(result.models[0]?.isFree).toBe(true);
    const request = (fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls[0] as [string, RequestInit];
    expect(request[0]).toBe('https://opencode.ai/inference/go/v1/models');
    expect(request[1].headers).toMatchObject({ Authorization: 'Bearer test-key' });
  });

  it('falls back to the last valid cache and then Pi on remote failures', async () => {
    let fail = false;
    const fetchImpl = vi.fn(async () => fail ? new Response('down', { status: 503 }) : new Response(JSON.stringify({ data: [{ id: 'deepseek-v4.1-flash', type: 'chat', name: 'DeepSeek', api: { 'chat-completions': {} } }] }), { status: 200 })) as unknown as typeof fetch;
    const catalog = new ModelCatalogService({ getPiModels: async () => piOpenCode, getApiKey: () => 'key', fetch: fetchImpl, now: () => 1, ttlMs: 1000 });
    expect((await catalog.getCatalog('opencode-go')).source).toBe('remote');
    fail = true;
    const cached = await catalog.getCatalog('opencode-go', true);
    expect(cached).toMatchObject({ stale: true, source: 'remote' });
    expect(cached.warning).toContain('cache');
    const empty = new ModelCatalogService({ getPiModels: async () => piOpenCode, getApiKey: () => 'key', fetch: fetchImpl });
    const fallback = await empty.getCatalog('opencode-go');
    expect(fallback).toMatchObject({ stale: true, source: 'pi' });
    expect(fallback.models.length).toBeGreaterThan(0);
  });

  it('tests credentials through catalog/key endpoints without inference', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    const catalog = service(fetchImpl as unknown as typeof fetch);
    expect(await catalog.testConnection('openrouter', 'valid-key')).toEqual({ ok: true, httpStatus: 200 });
    expect(await catalog.testConnection('opencode-go', 'bad-key')).toEqual({ ok: false, httpStatus: 401, error: 'invalid_credentials' });
    expect(await catalog.testConnection('opencode-go')).toEqual({ ok: true, httpStatus: 200 });
    const calls = (fetchImpl as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls;
    expect(calls[0]?.[0]).toBe('https://openrouter.ai/api/v1/key');
    expect((calls[0]?.[1].headers as Record<string, string>).Authorization).toBe('Bearer valid-key');
    expect(calls[1]?.[0]).toBe('https://opencode.ai/inference/go/v1/models');
  });

  it('uses the Pi catalog for OpenAI and Anthropic and tests their endpoints', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 200 }))
      .mockResolvedValueOnce(new Response('{}', { status: 401 }));
    const catalog = new ModelCatalogService({
      getPiModels: async provider => provider === 'openai'
        ? [{ id: 'gpt-4.1', name: 'GPT-4.1', provider: 'openai', api: 'openai-responses', isFree: false }]
        : [{ id: 'claude-sonnet', name: 'Claude Sonnet', provider: 'anthropic', api: 'anthropic-messages', isFree: false }],
      getApiKey: () => 'test-key',
      fetch: fetchImpl as unknown as typeof fetch,
    });
    expect(await catalog.getCatalog('openai')).toMatchObject({ provider: 'openai', source: 'pi', models: [{ id: 'gpt-4.1' }] });
    expect(await catalog.getCatalog('anthropic')).toMatchObject({ provider: 'anthropic', source: 'pi', models: [{ id: 'claude-sonnet' }] });
    expect(await catalog.testConnection('openai')).toEqual({ ok: true, httpStatus: 200 });
    expect(await catalog.testConnection('anthropic')).toEqual({ ok: false, httpStatus: 401, error: 'invalid_credentials' });
    const calls = (fetchImpl as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls;
    expect(calls[0]?.[0]).toBe('https://api.openai.com/v1/models');
    expect(calls[1]?.[0]).toBe('https://api.anthropic.com/v1/models');
    expect(calls[1]?.[1].headers).toMatchObject({ 'x-api-key': 'test-key', 'anthropic-version': '2023-06-01' });
  });

  it('validates a configured local provider without requiring a key', async () => {
    const configured = new ModelCatalogService({
      getPiModels: async provider => provider === 'local'
        ? [{ id: 'local-chat', name: 'Local Chat', provider: 'local', api: 'openai-completions', isFree: true }]
        : [],
      getApiKey: () => undefined,
      fetch: vi.fn() as unknown as typeof fetch,
    });
    expect(await configured.testConnection('local')).toEqual({ ok: true });
    const missing = new ModelCatalogService({ getPiModels: async () => [], getApiKey: () => undefined, fetch: vi.fn() as unknown as typeof fetch });
    expect(await missing.testConnection('local')).toEqual({ ok: false, error: 'provider_not_configured' });
  });

  it('returns a sanitized missing-credential result', async () => {
    const catalog = new ModelCatalogService({ getPiModels: async () => [], getApiKey: () => undefined, fetch: vi.fn() as unknown as typeof fetch });
    expect(await catalog.testConnection('openrouter')).toEqual({ ok: false, error: 'missing_credentials' });
  });
});
