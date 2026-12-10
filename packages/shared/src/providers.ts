export type ProviderId = 'openrouter' | 'opencode-go' | 'openai' | 'anthropic' | 'local';
export type ChatProvider = ProviderId;
export type ReasoningLevel = 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export const REASONING_LEVELS: ReasoningLevel[] = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

export interface ProviderSecretStatus {
  configured: boolean;
  source: 'secret-store' | 'environment' | 'none';
  editable: boolean;
}

export interface ProviderModel {
  id: string;
  name: string;
  provider: ProviderId;
  api?: string;
  /** Endpoint specifico del modello, quando diverso da quello del provider. */
  baseUrl?: string;
  contextWindow?: number;
  maxTokens?: number;
  costInput?: number;
  costOutput?: number;
  reasoning?: boolean;
  isFree: boolean;
  input?: string[];
  canonicalId?: string;
  description?: string;
  reasoningLevels?: ReasoningLevel[];
}

export interface ProviderCatalog {
  provider: ProviderId;
  models: ProviderModel[];
  cachedAt: number;
  source: 'pi' | 'remote';
  stale: boolean;
  warning?: string;
}

export interface ProviderConnectionResult {
  ok: boolean;
  httpStatus?: number;
  error?: string;
}

export const CHAT_PROVIDER_IDS: readonly ProviderId[] = ['openrouter', 'opencode-go', 'openai', 'anthropic', 'local'];
export const CURATOR_PROVIDER_IDS: readonly ProviderId[] = ['openrouter', 'opencode-go'];

export function isProviderId(value: unknown): value is ProviderId {
  return value === 'openrouter' || value === 'opencode-go' || value === 'openai' || value === 'anthropic' || value === 'local';
}

export function isChatProvider(value: unknown): value is ChatProvider {
  return isProviderId(value);
}

export function isCuratorProvider(value: unknown): value is ChatProvider {
  return value === 'openrouter' || value === 'opencode-go';
}

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  openrouter: 'OpenRouter',
  'opencode-go': 'OpenCode Go',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  local: 'Locale (OpenAI-compatible)',
};

export interface LocalProviderModel {
  id: string;
  name: string;
  contextWindow?: number;
  maxTokens?: number;
}

export interface LocalProviderStatus {
  configured: boolean;
  baseUrl?: string;
  models: LocalProviderModel[];
  error?: string;
}

export interface LocalProviderInput {
  baseUrl: string;
  models: LocalProviderModel[];
}
