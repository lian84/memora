import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { LocalProviderInput, LocalProviderModel, LocalProviderStatus } from '@memora/shared';

const MAX_MODELS = 50;
const MAX_BASE_URL = 2048;
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,160}$/;

export class LocalProviderError extends Error {
  constructor(public readonly code: string, message: string, public readonly statusCode = 400) {
    super(message);
    this.name = 'LocalProviderError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function normalizeModel(value: unknown): LocalProviderModel {
  if (!isRecord(value)) throw new LocalProviderError('invalid_local_model', 'Modello locale non valido');
  const id = typeof value.id === 'string' ? value.id.trim() : '';
  if (!MODEL_ID.test(id)) throw new LocalProviderError('invalid_local_model', 'ID modello locale non valido');
  const name = typeof value.name === 'string' && value.name.trim() ? value.name.trim().slice(0, 120) : id;
  const contextWindow = value.contextWindow === undefined ? undefined : Number(value.contextWindow);
  const maxTokens = value.maxTokens === undefined ? undefined : Number(value.maxTokens);
  if (contextWindow !== undefined && (!Number.isSafeInteger(contextWindow) || contextWindow < 1 || contextWindow > 10_000_000)) {
    throw new LocalProviderError('invalid_local_model', 'Context window non valido');
  }
  if (maxTokens !== undefined && (!Number.isSafeInteger(maxTokens) || maxTokens < 1 || maxTokens > 1_000_000)) {
    throw new LocalProviderError('invalid_local_model', 'Max tokens non valido');
  }
  return {
    id,
    name,
    ...(contextWindow !== undefined ? { contextWindow } : {}),
    ...(maxTokens !== undefined ? { maxTokens } : {}),
  };
}

function normalizeInput(input: LocalProviderInput): { baseUrl: string; models: LocalProviderModel[] } {
  if (!isRecord(input)) throw new LocalProviderError('invalid_local_provider', 'Configurazione locale non valida');
  const baseUrl = typeof input.baseUrl === 'string' ? input.baseUrl.trim() : '';
  if (!baseUrl || baseUrl.length > MAX_BASE_URL) throw new LocalProviderError('invalid_local_base_url', 'Base URL non valida');
  let url: URL;
  try { url = new URL(baseUrl); } catch { throw new LocalProviderError('invalid_local_base_url', 'Base URL non valida'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new LocalProviderError('invalid_local_base_url', 'Sono consentiti solo URL HTTP/HTTPS');
  if (url.username || url.password) throw new LocalProviderError('invalid_local_base_url', 'La Base URL non può contenere credenziali');
  if (!Array.isArray(input.models) || input.models.length === 0 || input.models.length > MAX_MODELS) {
    throw new LocalProviderError('invalid_local_models', `Inserisci da 1 a ${MAX_MODELS} modelli`);
  }
  const models = input.models.map(normalizeModel);
  if (new Set(models.map(model => model.id)).size !== models.length) {
    throw new LocalProviderError('invalid_local_models', 'Gli ID dei modelli devono essere unici');
  }
  return { baseUrl, models };
}

function publicModel(value: unknown): LocalProviderModel | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !value.id) return null;
  const contextWindow = typeof value.contextWindow === 'number' ? value.contextWindow : undefined;
  const maxTokens = typeof value.maxTokens === 'number' ? value.maxTokens : undefined;
  return {
    id: value.id,
    name: typeof value.name === 'string' && value.name ? value.name : value.id,
    ...(contextWindow !== undefined ? { contextWindow } : {}),
    ...(maxTokens !== undefined ? { maxTokens } : {}),
  };
}

/** Configurazione del provider locale in Pi models.json, con preservazione degli altri provider. */
export class LocalProviderStore {
  readonly filePath: string;

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, '.pi', 'models.json');
  }

  async getStatus(): Promise<LocalProviderStatus> {
    let raw: unknown;
    try {
      raw = JSON.parse(await fs.readFile(this.filePath, 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { configured: false, models: [] };
      return { configured: false, models: [], error: 'models.json non leggibile o non valido' };
    }
    if (!isRecord(raw) || !isRecord(raw.providers) || !isRecord(raw.providers.local)) {
      return { configured: false, models: [] };
    }
    const local = raw.providers.local;
    const models = Array.isArray(local.models) ? local.models.map(publicModel).filter((model): model is LocalProviderModel => !!model) : [];
    return {
      configured: typeof local.baseUrl === 'string' && models.length > 0,
      ...(typeof local.baseUrl === 'string' ? { baseUrl: local.baseUrl } : {}),
      models,
    };
  }

  async save(input: LocalProviderInput): Promise<LocalProviderStatus> {
    const normalized = normalizeInput(input);
    let document: Record<string, unknown> = {
      $schema: 'https://pi.dev/schemas/models.schema.json',
      providers: {},
    };
    try {
      const parsed: unknown = JSON.parse(await fs.readFile(this.filePath, 'utf8'));
      if (!isRecord(parsed)) throw new LocalProviderError('invalid_models_file', 'models.json non valido');
      document = { ...parsed };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        if (error instanceof LocalProviderError) throw error;
        throw new LocalProviderError('invalid_models_file', 'models.json non valido');
      }
    }
    const providers = isRecord(document.providers) ? { ...document.providers } : {};
    const previous = isRecord(providers.local) ? providers.local : {};
    providers.local = {
      ...previous,
      name: 'Locale OpenAI-compatible',
      baseUrl: normalized.baseUrl,
      api: 'openai-completions',
      models: normalized.models.map(model => ({
        id: model.id,
        name: model.name,
        input: ['text'],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        ...(model.contextWindow !== undefined ? { contextWindow: model.contextWindow } : {}),
        ...(model.maxTokens !== undefined ? { maxTokens: model.maxTokens } : {}),
      })),
    };
    document.providers = providers;
    document.$schema = typeof document.$schema === 'string' ? document.$schema : 'https://pi.dev/schemas/models.schema.json';

    const directory = path.dirname(this.filePath);
    await fs.mkdir(directory, { recursive: true, mode: 0o700 });
    const temporary = path.join(directory, `.models.${process.pid}.${crypto.randomUUID()}.tmp`);
    try {
      await fs.writeFile(temporary, `${JSON.stringify(document, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
      await fs.rename(temporary, this.filePath);
      await fs.chmod(this.filePath, 0o600);
    } catch (error) {
      await fs.unlink(temporary).catch(() => undefined);
      throw error;
    }
    return this.getStatus();
  }
}
