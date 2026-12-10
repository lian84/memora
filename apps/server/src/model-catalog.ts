import {
  REASONING_LEVELS,
  type ProviderCatalog,
  type ProviderConnectionResult,
  type ProviderId,
  type ProviderModel,
  type ReasoningLevel,
} from '@memora/shared';

interface CatalogDependencies {
  getPiModels(provider: ProviderId): Promise<ProviderModel[]>;
  getApiKey(provider: ProviderId): string | undefined;
  fetch?: typeof fetch;
  now?: () => number;
  ttlMs?: number;
}

interface CacheEntry {
  models: ProviderModel[];
  cachedAt: number;
  source: 'pi' | 'remote';
}

interface OpenCodeRemoteApi {
  base_url?: unknown;
}

interface OpenCodeRemoteModel {
  id?: unknown;
  name?: unknown;
  canonical_id?: unknown;
  description?: unknown;
  type?: unknown;
  recommended_api?: unknown;
  api?: Record<string, OpenCodeRemoteApi | undefined>;
  capabilities?: { reasoning?: { supported?: unknown; effort?: unknown } };
  modalities?: { input?: unknown };
  limit?: { context?: unknown; output?: unknown };
  cost?: { text?: { input?: { price?: unknown }; output?: { price?: unknown } } };
}

interface OpenRouterRemoteModel {
  id?: unknown;
  name?: unknown;
  canonical_slug?: unknown;
  description?: unknown;
  context_length?: unknown;
  architecture?: { input_modalities?: unknown; output_modalities?: unknown };
  pricing?: { prompt?: unknown; completion?: unknown };
  top_provider?: { context_length?: unknown; max_completion_tokens?: unknown };
  supported_parameters?: unknown;
  reasoning?: { supported_efforts?: unknown };
  endpoints?: unknown;
  expiration_date?: unknown;
}

const OPENCODE_API_MAP: Record<string, string> = {
  'chat-completions': 'openai-completions',
  responses: 'openai-responses',
  messages: 'anthropic-messages',
  'generate-content': 'google-generative-ai',
};

function openCodeApi(model: OpenCodeRemoteModel): { api: string; baseUrl?: string } | undefined {
  const names = [model.recommended_api, ...Object.keys(model.api ?? {})];
  for (const name of names) {
    if (typeof name !== 'string') continue;
    const api = OPENCODE_API_MAP[name];
    const endpoint = model.api?.[name]?.base_url;
    if (api) return { api, baseUrl: typeof endpoint === 'string' ? endpoint : undefined };
  }
  return undefined;
}

const OPENROUTER_KEY_ENDPOINT = 'https://openrouter.ai/api/v1/key';
const OPENROUTER_MODELS_ENDPOINT = 'https://openrouter.ai/api/v1/models';
const OPENROUTER_USER_MODELS_ENDPOINT = 'https://openrouter.ai/api/v1/models/user';
const OPENROUTER_CHAT_PATH = '/api/v1/chat/completions';
const OPENROUTER_API_BASE = 'https://openrouter.ai/api/v1';
// Router sintetici di Pi che il catalogo remoto può non elencare.
const OPENROUTER_PI_ROUTERS = new Set(['auto', 'openrouter/auto', 'openrouter/free']);
const OPENCODE_MODELS_ENDPOINT = 'https://opencode.ai/inference/go/v1/models';

function isReasoningLevel(value: unknown): value is ReasoningLevel {
  return typeof value === 'string' && (REASONING_LEVELS as string[]).includes(value);
}

/** Converte un prezzo per token in prezzo per milione di token. */
function pricePerMillion(value: unknown): number | undefined {
  const perToken = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : undefined;
  if (perToken === undefined || !Number.isFinite(perToken)) return undefined;
  return Math.round(perToken * 1e12) / 1e6;
}

function stringList(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : undefined;
}

/** Un modello è scaduto solo quando la data è passata; date non valide restano visibili. */
function isExpired(value: unknown, now: number): boolean {
  if (typeof value !== 'string' || !value) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && timestamp < now;
}

function mapOpenCodeModels(remote: OpenCodeRemoteModel[], piModels: ProviderModel[]): ProviderModel[] {
  const byId = new Map(piModels.map(model => [model.id, model]));
  return remote
    .filter((model): model is OpenCodeRemoteModel & { id: string } => typeof model.id === 'string' && model.id.length > 0)
    .filter(model => model.type === 'chat' && openCodeApi(model) !== undefined)
    .map((model): ProviderModel => {
      const pi = byId.get(model.id);
      const endpoint = openCodeApi(model);
      const inputPrice = typeof model.cost?.text?.input?.price === 'number' ? model.cost.text.input.price : pi?.costInput;
      const outputPrice = typeof model.cost?.text?.output?.price === 'number' ? model.cost.text.output.price : pi?.costOutput;
      return {
        id: model.id,
        name: typeof model.name === 'string' ? model.name : pi?.name ?? model.id,
        provider: 'opencode-go',
        api: endpoint?.api ?? pi?.api ?? 'openai-completions',
        baseUrl: endpoint?.baseUrl ?? pi?.baseUrl,
        contextWindow: typeof model.limit?.context === 'number' ? model.limit.context : pi?.contextWindow,
        maxTokens: typeof model.limit?.output === 'number' ? model.limit.output : pi?.maxTokens,
        costInput: inputPrice,
        costOutput: outputPrice,
        reasoning: model.capabilities?.reasoning?.supported === true || pi?.reasoning,
        reasoningLevels: Array.isArray(model.capabilities?.reasoning?.effort)
          ? model.capabilities.reasoning.effort.filter(isReasoningLevel)
          : pi?.reasoningLevels,
        isFree: inputPrice === 0 && outputPrice === 0,
        input: Array.isArray(model.modalities?.input) ? model.modalities.input.filter((item): item is string => typeof item === 'string') : pi?.input,
        canonicalId: typeof model.canonical_id === 'string' ? model.canonical_id : undefined,
        description: typeof model.description === 'string' ? model.description.slice(0, 500) : undefined,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

function mapOpenRouterModels(remote: OpenRouterRemoteModel[], piModels: ProviderModel[], now: number): ProviderModel[] {
  const byId = new Map(piModels.map(model => [model.id, model]));
  const models = remote
    .filter((model): model is OpenRouterRemoteModel & { id: string } => typeof model.id === 'string' && model.id.length > 0)
    .filter(model => {
      const endpoints = stringList(model.endpoints);
      if (endpoints && !endpoints.includes(OPENROUTER_CHAT_PATH)) return false;
      const outputs = stringList(model.architecture?.output_modalities);
      if (outputs && !outputs.includes('text')) return false;
      return !isExpired(model.expiration_date, now);
    })
    .map((model): ProviderModel => {
      const pi = byId.get(model.id);
      const inputPrice = pricePerMillion(model.pricing?.prompt) ?? pi?.costInput;
      const outputPrice = pricePerMillion(model.pricing?.completion) ?? pi?.costOutput;
      const reasoningLevels = stringList(model.reasoning?.supported_efforts)?.filter(isReasoningLevel);
      const supported = stringList(model.supported_parameters) ?? [];
      const inputs = stringList(model.architecture?.input_modalities)?.filter((item): item is string => item === 'text' || item === 'image');
      return {
        id: model.id,
        name: typeof model.name === 'string' ? model.name : pi?.name ?? model.id,
        provider: 'openrouter',
        api: pi?.api ?? 'openai-completions',
        baseUrl: pi?.baseUrl ?? OPENROUTER_API_BASE,
        contextWindow: typeof model.context_length === 'number'
          ? model.context_length
          : typeof model.top_provider?.context_length === 'number' ? model.top_provider.context_length : pi?.contextWindow,
        maxTokens: typeof model.top_provider?.max_completion_tokens === 'number' ? model.top_provider.max_completion_tokens : pi?.maxTokens,
        costInput: inputPrice,
        costOutput: outputPrice,
        reasoning: reasoningLevels && reasoningLevels.length > 0
          ? true
          : (supported.includes('reasoning') || supported.includes('reasoning_effort') ? true : pi?.reasoning ?? false),
        reasoningLevels: reasoningLevels && reasoningLevels.length > 0 ? reasoningLevels : pi?.reasoningLevels,
        isFree: inputPrice !== undefined && outputPrice !== undefined
          ? inputPrice === 0 && outputPrice === 0
          : pi?.isFree ?? false,
        input: inputs ?? pi?.input,
        canonicalId: typeof model.canonical_slug === 'string' ? model.canonical_slug : undefined,
        description: typeof model.description === 'string' ? model.description.slice(0, 500) : undefined,
      };
    });
  // Il catalogo remoto non elenca i router sintetici di Pi, ad esempio `auto`.
  // Gli altri modelli solo-Pi sono pseudo-modelli batch o modelli ritirati.
  const seen = new Set(models.map(model => model.id));
  const extras = piModels.filter(model => !seen.has(model.id) && OPENROUTER_PI_ROUTERS.has(model.id));
  return [...models, ...extras].sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export class ModelCatalogService {
  private readonly cache = new Map<ProviderId, CacheEntry>();
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly ttlMs: number;

  constructor(private readonly deps: CatalogDependencies) {
    this.fetchImpl = deps.fetch ?? fetch;
    this.now = deps.now ?? Date.now;
    this.ttlMs = deps.ttlMs ?? 10 * 60_000;
  }

  async getCatalog(provider: ProviderId, refresh = false): Promise<ProviderCatalog> {
    const cached = this.cache.get(provider);
    if (!refresh && cached && this.now() - cached.cachedAt < this.ttlMs) {
      return { provider, models: cached.models, cachedAt: cached.cachedAt, source: cached.source, stale: false };
    }

    if (provider === 'openrouter') {
      return this.remoteCatalog(
        provider,
        () => this.fetchOpenRouterModels(),
        (remote, piModels) => mapOpenRouterModels(remote, piModels, this.now()),
        cached,
      );
    }

    if (provider === 'opencode-go') {
      return this.remoteCatalog(
        provider,
        () => this.fetchOpenCodeModels(),
        (remote, piModels) => mapOpenCodeModels(remote, piModels),
        cached,
      );
    }

    const models = await this.deps.getPiModels(provider);
    const entry = { models, cachedAt: this.now(), source: 'pi' as const };
    this.cache.set(provider, entry);
    return { provider, ...entry, stale: false };
  }

  async testConnection(provider: ProviderId, suppliedKey?: string): Promise<ProviderConnectionResult> {
    if (provider === 'local') {
      const models = await this.deps.getPiModels('local');
      return models.length > 0
        ? { ok: true }
        : { ok: false, error: 'provider_not_configured' };
    }
    const apiKey = suppliedKey?.trim() || this.deps.getApiKey(provider);
    if (!apiKey) return { ok: false, error: 'missing_credentials' };
    const endpoint = provider === 'openrouter'
      ? OPENROUTER_KEY_ENDPOINT
      : provider === 'openai'
        ? 'https://api.openai.com/v1/models'
        : provider === 'anthropic'
          ? 'https://api.anthropic.com/v1/models'
          : OPENCODE_MODELS_ENDPOINT;
    const headers = provider === 'anthropic'
      ? { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', Accept: 'application/json' }
      : { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' };
    try {
      const response = await this.fetchImpl(endpoint, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) return { ok: true, httpStatus: response.status };
      if (response.status === 401 || response.status === 403) return { ok: false, httpStatus: response.status, error: 'invalid_credentials' };
      return { ok: false, httpStatus: response.status, error: 'provider_unavailable' };
    } catch {
      return { ok: false, error: 'provider_unreachable' };
    }
  }

  private async remoteCatalog<T>(
    provider: ProviderId,
    load: () => Promise<T[]>,
    map: (remote: T[], piModels: ProviderModel[]) => ProviderModel[],
    cached: CacheEntry | undefined,
  ): Promise<ProviderCatalog> {
    try {
      const piModels = await this.deps.getPiModels(provider);
      const models = map(await load(), piModels);
      if (models.length === 0) throw new Error('empty catalog');
      const entry = { models, cachedAt: this.now(), source: 'remote' as const };
      this.cache.set(provider, entry);
      return { provider, ...entry, stale: false };
    } catch {
      if (cached) {
        return {
          provider,
          models: cached.models,
          cachedAt: cached.cachedAt,
          source: cached.source,
          stale: true,
          warning: 'Catalogo remoto non disponibile; uso l’ultima cache valida.',
        };
      }
      const fallback = await this.deps.getPiModels(provider);
      return {
        provider,
        models: fallback,
        cachedAt: this.now(),
        source: 'pi',
        stale: true,
        warning: 'Catalogo remoto non disponibile; uso il catalogo Pi locale.',
      };
    }
  }

  /** Usa il catalogo personale quando la chiave è valida, altrimenti quello pubblico. */
  private async fetchOpenRouterModels(): Promise<OpenRouterRemoteModel[]> {
    const apiKey = this.deps.getApiKey('openrouter');
    if (apiKey) {
      const personal = await this.requestOpenRouter(OPENROUTER_USER_MODELS_ENDPOINT, apiKey, true);
      if (personal) return personal;
    }
    return this.requestOpenRouter(OPENROUTER_MODELS_ENDPOINT);
  }

  private async requestOpenRouter(endpoint: string, apiKey?: string, allowPublicFallback = false): Promise<OpenRouterRemoteModel[]> {
    const response = await this.fetchImpl(endpoint, {
      headers: {
        Accept: 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      if (allowPublicFallback && (response.status === 401 || response.status === 403 || response.status === 404)) {
        return this.requestOpenRouter(OPENROUTER_MODELS_ENDPOINT);
      }
      throw new Error('catalog request failed');
    }
    const body = await response.json() as { data?: unknown };
    if (!Array.isArray(body.data)) throw new Error('invalid catalog');
    return body.data.filter((item): item is OpenRouterRemoteModel => !!item && typeof item === 'object') as OpenRouterRemoteModel[];
  }

  private async fetchOpenCodeModels(): Promise<OpenCodeRemoteModel[]> {
    const apiKey = this.deps.getApiKey('opencode-go');
    const response = await this.fetchImpl(OPENCODE_MODELS_ENDPOINT, {
      headers: {
        Accept: 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error('catalog request failed');
    const body = await response.json() as { data?: unknown };
    if (!Array.isArray(body.data)) throw new Error('invalid catalog');
    return body.data.filter((item): item is OpenCodeRemoteModel => !!item && typeof item === 'object') as OpenCodeRemoteModel[];
  }
}
