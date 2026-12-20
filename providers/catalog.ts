// Bundled seed model catalog, live OpenRouter /models fetcher & 12h cache,
// user override merge, free-model detection, and model class routing.

import type { ModelClass, ModelSpec } from '../types';
import type { FetchLike } from './adapters';

export const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';
export const OPENROUTER_CATALOG_CACHE_KEY = 'ms-mono-ai-openrouter-catalog-v1';
export const DEFAULT_CATALOG_TTL_HOURS = 12;

export interface CachedCatalogRecord {
  fetchedAt: number;
  etag?: string;
  models: ModelSpec[];
}

export const BUNDLED_MODEL_CATALOG: ModelSpec[] = [
  // OpenRouter (Default — Auto + Free + Popular)
  {
    id: 'openrouter/auto',
    provider: 'openrouter',
    label: 'Auto (balanced)',
    contextWindow: 200000,
    maxOutput: 16384,
    tools: true,
    vision: true,
    reasoning: true,
    caching: true,
    priceInPerM: 0,
    priceOutPerM: 0,
    classHint: 'balanced',
    description: 'Routes automatically to the best balanced model on OpenRouter.',
  },
  {
    id: 'openrouter/free',
    provider: 'openrouter',
    label: 'OpenRouter Free Router',
    contextWindow: 128000,
    maxOutput: 8192,
    tools: true,
    vision: false,
    reasoning: false,
    caching: false,
    priceInPerM: 0,
    priceOutPerM: 0,
    isFree: true,
    classHint: 'fast',
    description: 'Automatically selects a free (:free) model.',
  },
  {
    id: 'deepseek/deepseek-chat-v3-0324:free',
    provider: 'openrouter',
    label: 'DeepSeek V3 (Free)',
    contextWindow: 128000,
    maxOutput: 8192,
    tools: true,
    vision: false,
    reasoning: false,
    caching: false,
    priceInPerM: 0,
    priceOutPerM: 0,
    isFree: true,
    classHint: 'balanced',
  },
  {
    id: 'google/gemini-2.5-flash',
    provider: 'openrouter',
    label: 'Gemini 2.5 Flash (OR)',
    contextWindow: 1000000,
    maxOutput: 16384,
    tools: true,
    vision: true,
    reasoning: true,
    caching: true,
    priceInPerM: 0.3,
    priceOutPerM: 2.5,
    classHint: 'fast',
  },

  // OpenAI (ChatGPT)
  {
    id: 'gpt-4.1',
    provider: 'openai',
    label: 'GPT-4.1',
    contextWindow: 1000000,
    maxOutput: 16384,
    tools: true,
    vision: true,
    reasoning: false,
    caching: true,
    priceInPerM: 2.0,
    priceOutPerM: 8.0,
    priceCachedPerM: 0.5,
    classHint: 'balanced',
  },
  {
    id: 'gpt-4o-mini',
    provider: 'openai',
    label: 'GPT-4o mini',
    contextWindow: 128000,
    maxOutput: 16384,
    tools: true,
    vision: true,
    reasoning: false,
    caching: true,
    priceInPerM: 0.15,
    priceOutPerM: 0.6,
    priceCachedPerM: 0.075,
    classHint: 'fast',
  },
  {
    id: 'o4-mini',
    provider: 'openai',
    label: 'o4-mini',
    contextWindow: 200000,
    maxOutput: 32768,
    tools: true,
    vision: true,
    reasoning: true,
    caching: true,
    priceInPerM: 1.1,
    priceOutPerM: 4.4,
    priceCachedPerM: 0.275,
    classHint: 'smart',
  },

  // Anthropic (Claude)
  {
    id: 'claude-sonnet-4-20250514',
    provider: 'anthropic',
    label: 'Claude Sonnet 4',
    contextWindow: 200000,
    maxOutput: 16384,
    tools: true,
    vision: true,
    reasoning: true,
    caching: true,
    priceInPerM: 3.0,
    priceOutPerM: 15.0,
    priceCachedPerM: 0.3,
    classHint: 'balanced',
  },
  {
    id: 'claude-3-5-haiku-20241022',
    provider: 'anthropic',
    label: 'Claude 3.5 Haiku',
    contextWindow: 200000,
    maxOutput: 8192,
    tools: true,
    vision: true,
    reasoning: false,
    caching: true,
    priceInPerM: 0.8,
    priceOutPerM: 4.0,
    priceCachedPerM: 0.08,
    classHint: 'fast',
  },

  // Google Gemini
  {
    id: 'gemini-2.5-flash',
    provider: 'gemini',
    label: 'Gemini 2.5 Flash',
    contextWindow: 1000000,
    maxOutput: 16384,
    tools: true,
    vision: true,
    reasoning: true,
    caching: true,
    priceInPerM: 0.3,
    priceOutPerM: 2.5,
    priceCachedPerM: 0.075,
    classHint: 'fast',
  },
  {
    id: 'gemini-2.5-pro',
    provider: 'gemini',
    label: 'Gemini 2.5 Pro',
    contextWindow: 1000000,
    maxOutput: 32768,
    tools: true,
    vision: true,
    reasoning: true,
    caching: true,
    priceInPerM: 1.25,
    priceOutPerM: 10.0,
    priceCachedPerM: 0.31,
    classHint: 'smart',
  },

  // xAI (Grok)
  {
    id: 'grok-3-mini',
    provider: 'xai',
    label: 'Grok 3 Mini',
    contextWindow: 131072,
    maxOutput: 16384,
    tools: true,
    vision: false,
    reasoning: true,
    caching: false,
    priceInPerM: 0.3,
    priceOutPerM: 0.5,
    classHint: 'fast',
  },
  {
    id: 'grok-3',
    provider: 'xai',
    label: 'Grok 3',
    contextWindow: 131072,
    maxOutput: 16384,
    tools: true,
    vision: false,
    reasoning: true,
    caching: false,
    priceInPerM: 3.0,
    priceOutPerM: 15.0,
    classHint: 'smart',
  },

  // DeepSeek
  {
    id: 'deepseek-chat',
    provider: 'deepseek',
    label: 'DeepSeek Chat',
    contextWindow: 128000,
    maxOutput: 8192,
    tools: true,
    vision: false,
    reasoning: false,
    caching: true,
    priceInPerM: 0.27,
    priceOutPerM: 1.1,
    classHint: 'balanced',
  },
  {
    id: 'deepseek-reasoner',
    provider: 'deepseek',
    label: 'DeepSeek Reasoner (R1)',
    contextWindow: 128000,
    maxOutput: 8192,
    tools: false,
    vision: false,
    reasoning: true,
    caching: true,
    priceInPerM: 0.55,
    priceOutPerM: 2.19,
    classHint: 'smart',
  },

  // Mistral
  {
    id: 'codestral-latest',
    provider: 'mistral',
    label: 'Codestral',
    contextWindow: 256000,
    maxOutput: 8192,
    tools: true,
    vision: false,
    reasoning: false,
    caching: false,
    priceInPerM: 0.3,
    priceOutPerM: 0.9,
    classHint: 'balanced',
  },
  {
    id: 'mistral-large-latest',
    provider: 'mistral',
    label: 'Mistral Large',
    contextWindow: 128000,
    maxOutput: 8192,
    tools: true,
    vision: false,
    reasoning: false,
    caching: false,
    priceInPerM: 2.0,
    priceOutPerM: 6.0,
    classHint: 'smart',
  },

  // Meta Llama API
  {
    id: 'Llama-4-Maverick-17B-128E-Instruct-FP8',
    provider: 'meta-llama',
    label: 'Llama 4 Maverick',
    contextWindow: 1000000,
    maxOutput: 8192,
    tools: true,
    vision: true,
    reasoning: false,
    caching: false,
    priceInPerM: 0,
    priceOutPerM: 0,
    classHint: 'balanced',
  },

  // Hugging Face Router
  {
    id: 'meta-llama/Llama-3.3-70B-Instruct',
    provider: 'huggingface',
    label: 'Llama 3.3 70B (HF)',
    contextWindow: 128000,
    maxOutput: 8192,
    tools: true,
    vision: false,
    reasoning: false,
    caching: false,
    priceInPerM: 0,
    priceOutPerM: 0,
    classHint: 'balanced',
  },

  // GitHub Models
  {
    id: 'openai/gpt-4.1',
    provider: 'github-models',
    label: 'GPT-4.1 (GitHub Models)',
    contextWindow: 128000,
    maxOutput: 8192,
    tools: true,
    vision: true,
    reasoning: false,
    caching: false,
    priceInPerM: 0,
    priceOutPerM: 0,
    isFree: true,
    classHint: 'balanced',
  },

  // Groq
  {
    id: 'llama-3.3-70b-versatile',
    provider: 'groq',
    label: 'Llama 3.3 70B (Groq)',
    contextWindow: 128000,
    maxOutput: 8192,
    tools: true,
    vision: false,
    reasoning: false,
    caching: false,
    priceInPerM: 0.59,
    priceOutPerM: 0.79,
    classHint: 'fast',
  },

  // Local presets
  {
    id: 'qwen2.5-coder:7b',
    provider: 'ollama',
    label: 'Qwen 2.5 Coder 7B (Ollama)',
    contextWindow: 32768,
    maxOutput: 4096,
    tools: true,
    vision: false,
    reasoning: false,
    caching: false,
    priceInPerM: 0,
    priceOutPerM: 0,
    isFree: true,
    classHint: 'balanced',
  },
  {
    id: 'local-model',
    provider: 'lmstudio',
    label: 'Local Model (LM Studio)',
    contextWindow: 32768,
    maxOutput: 4096,
    tools: true,
    vision: false,
    reasoning: false,
    caching: false,
    priceInPerM: 0,
    priceOutPerM: 0,
    isFree: true,
    classHint: 'balanced',
  },
  {
    id: 'local-model',
    provider: 'llamacpp',
    label: 'Local GGUF (llama.cpp)',
    contextWindow: 16384,
    maxOutput: 4096,
    tools: false,
    vision: false,
    reasoning: false,
    caching: false,
    priceInPerM: 0,
    priceOutPerM: 0,
    isFree: true,
    classHint: 'balanced',
  },
];

function toPerMillion(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Number((n * 1_000_000).toFixed(4));
}

export function isFreeModel(model: ModelSpec): boolean {
  return Boolean(
    model.isFree ||
      model.id.endsWith(':free') ||
      model.id === 'openrouter/free' ||
      (model.provider === 'openrouter' && model.priceInPerM === 0 && model.priceOutPerM === 0 && model.id !== 'openrouter/auto'),
  );
}

export function parseOpenRouterModelsPayload(payload: any): ModelSpec[] {
  const items = Array.isArray(payload?.data) ? payload.data : [];
  const out: ModelSpec[] = [];
  for (const m of items) {
    const id = typeof m?.id === 'string' ? m.id.trim() : '';
    if (!id) continue;
    const priceInPerM = toPerMillion(m?.pricing?.prompt);
    const priceOutPerM = toPerMillion(m?.pricing?.completion);
    const supported: string[] = Array.isArray(m?.supported_parameters)
      ? m.supported_parameters.map((x: any) => String(x).toLowerCase())
      : [];
    const inputMods: string[] = Array.isArray(m?.architecture?.input_modalities)
      ? m.architecture.input_modalities.map((x: any) => String(x).toLowerCase())
      : [];
    const tools = supported.includes('tools') || supported.includes('tool_choice');
    const reasoning = supported.includes('reasoning') || supported.includes('include_reasoning') || /reason|think|r1|\bo[1-9]/i.test(id);
    const vision = inputMods.includes('image') || /vision|vl|gemini|gpt-4|claude/i.test(id);
    const free = id.endsWith(':free') || id === 'openrouter/free' || (priceInPerM === 0 && priceOutPerM === 0 && id !== 'openrouter/auto');
    const ctx = Number(m?.context_length || m?.top_provider?.context_length || 128000);
    const maxOut = Number(m?.top_provider?.max_completion_tokens || 8192);

    out.push({
      id,
      provider: 'openrouter',
      label: typeof m?.name === 'string' && m.name.trim() ? m.name.trim() : id,
      contextWindow: Number.isFinite(ctx) && ctx > 0 ? ctx : 128000,
      maxOutput: Number.isFinite(maxOut) && maxOut > 0 ? maxOut : 8192,
      tools,
      vision,
      reasoning,
      caching: supported.includes('cache_control'),
      priceInPerM,
      priceOutPerM,
      isFree: free,
      classHint: free || priceOutPerM < 1 ? 'fast' : priceOutPerM > 8 ? 'smart' : 'balanced',
      description: typeof m?.description === 'string' ? m.description.slice(0, 180) : undefined,
    });
  }
  return out;
}

export function loadCachedOpenRouterCatalog(storage?: Storage): CachedCatalogRecord | null {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!target) return null;
  try {
    const raw = target.getItem(OPENROUTER_CATALOG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedCatalogRecord>;
    if (!parsed || typeof parsed.fetchedAt !== 'number' || !Array.isArray(parsed.models)) return null;
    return {
      fetchedAt: parsed.fetchedAt,
      etag: typeof parsed.etag === 'string' ? parsed.etag : undefined,
      models: parsed.models,
    };
  } catch {
    return null;
  }
}

export function saveCachedOpenRouterCatalog(record: CachedCatalogRecord, storage?: Storage): void {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!target) return;
  try {
    target.setItem(OPENROUTER_CATALOG_CACHE_KEY, JSON.stringify(record));
  } catch {
    // ignore quota errors
  }
}

export async function fetchOpenRouterCatalog(options?: {
  force?: boolean;
  ttlHours?: number;
  fetchImpl?: FetchLike;
  storage?: Storage;
  now?: number;
}): Promise<{ models: ModelSpec[]; fetchedAt: number; fromCache: boolean; error?: string }> {
  const now = options?.now ?? Date.now();
  const ttlMs = Math.max(1, options?.ttlHours ?? DEFAULT_CATALOG_TTL_HOURS) * 60 * 60 * 1000;
  const cached = loadCachedOpenRouterCatalog(options?.storage);

  if (!options?.force && cached && cached.models.length > 0 && now - cached.fetchedAt < ttlMs) {
    return { models: cached.models, fetchedAt: cached.fetchedAt, fromCache: true };
  }

  const fetchFn: FetchLike = options?.fetchImpl ?? ((url, init) => fetch(url, init));
  try {
    const headers: Record<string, string> = {};
    if (cached?.etag && !options?.force) {
      headers['If-None-Match'] = cached.etag;
    }
    const res = await fetchFn(OPENROUTER_MODELS_URL, { method: 'GET', headers });
    if (res.status === 304 && cached && cached.models.length > 0) {
      const refreshed: CachedCatalogRecord = { ...cached, fetchedAt: now };
      saveCachedOpenRouterCatalog(refreshed, options?.storage);
      return { models: refreshed.models, fetchedAt: now, fromCache: true };
    }
    if (!res.ok) {
      if (cached && cached.models.length > 0) {
        return { models: cached.models, fetchedAt: cached.fetchedAt, fromCache: true, error: `HTTP ${res.status}` };
      }
      return { models: [], fetchedAt: 0, fromCache: false, error: `HTTP ${res.status}` };
    }
    const json = await res.json();
    const models = parseOpenRouterModelsPayload(json);
    const etag = res.headers?.get?.('etag') || undefined;
    const record: CachedCatalogRecord = { fetchedAt: now, etag, models };
    if (models.length > 0) {
      saveCachedOpenRouterCatalog(record, options?.storage);
    }
    return { models, fetchedAt: now, fromCache: false };
  } catch (err: any) {
    if (cached && cached.models.length > 0) {
      return {
        models: cached.models,
        fetchedAt: cached.fetchedAt,
        fromCache: true,
        error: String(err?.message || err || 'Offline'),
      };
    }
    return { models: [], fetchedAt: 0, fromCache: false, error: String(err?.message || err || 'Offline') };
  }
}

export function mergeModelCatalog(
  customModels?: Partial<ModelSpec>[],
  liveModels?: ModelSpec[],
): ModelSpec[] {
  const byKey = new Map<string, ModelSpec>();
  for (const m of BUNDLED_MODEL_CATALOG) {
    byKey.set(`${m.provider}:${m.id}`, m);
  }
  if (Array.isArray(liveModels)) {
    for (const m of liveModels) {
      if (!m?.id) continue;
      byKey.set(`${m.provider}:${m.id}`, m);
    }
  }
  if (Array.isArray(customModels)) {
    for (const raw of customModels) {
      if (!raw || typeof raw.id !== 'string' || !raw.id.trim()) continue;
      const provider = (raw.provider || 'custom') as ModelSpec['provider'];
      const key = `${provider}:${raw.id}`;
      const existing = byKey.get(key);
      byKey.set(key, {
        id: raw.id.trim(),
        provider,
        label: raw.label || existing?.label || raw.id.trim(),
        contextWindow: raw.contextWindow ?? existing?.contextWindow ?? 128000,
        maxOutput: raw.maxOutput ?? existing?.maxOutput ?? 8192,
        tools: raw.tools ?? existing?.tools ?? true,
        vision: raw.vision ?? existing?.vision ?? false,
        reasoning: raw.reasoning ?? existing?.reasoning ?? false,
        caching: raw.caching ?? existing?.caching ?? false,
        priceInPerM: raw.priceInPerM ?? existing?.priceInPerM ?? 0,
        priceOutPerM: raw.priceOutPerM ?? existing?.priceOutPerM ?? 0,
        priceCachedPerM: raw.priceCachedPerM ?? existing?.priceCachedPerM,
        classHint: raw.classHint ?? existing?.classHint,
        baseUrl: raw.baseUrl ?? existing?.baseUrl,
        isFree: raw.isFree ?? existing?.isFree,
      });
    }
  }
  return Array.from(byKey.values());
}

export function pickDefaultModelForProvider(providerId: string, catalog?: ModelSpec[]): string {
  if (providerId === 'openrouter') return 'openrouter/auto';
  const list = catalog ?? BUNDLED_MODEL_CATALOG;
  const balanced = list.find((m) => m.provider === providerId && m.classHint === 'balanced');
  if (balanced) return balanced.id;
  const first = list.find((m) => m.provider === providerId);
  return first?.id || 'openrouter/auto';
}

export function resolveModelByClass(
  modelOrClass: string | ModelClass,
  settings: Record<string, any>,
  catalog?: ModelSpec[],
): ModelSpec {
  const list = catalog ?? mergeModelCatalog(settings['mono-ai.customModels']);
  const defaultProvider = (settings['mono-ai.provider.default'] || 'openrouter') as string;
  let targetId = modelOrClass;
  if (modelOrClass === 'fast' || modelOrClass === 'balanced' || modelOrClass === 'smart') {
    targetId = settings[`mono-ai.model.${modelOrClass}`] || '';
  }

  const exact = list.find((m) => m.id === targetId);
  if (exact) return exact;

  const byHint =
    modelOrClass === 'fast' || modelOrClass === 'balanced' || modelOrClass === 'smart'
      ? list.find((m) => m.provider === defaultProvider && m.classHint === modelOrClass)
      : undefined;
  if (byHint) return byHint;

  const fallbackByProvider = list.find((m) => m.provider === defaultProvider);
  if (targetId) {
    return {
      id: targetId,
      provider: defaultProvider,
      label: targetId,
      contextWindow: 128000,
      maxOutput: 8192,
      tools: true,
      vision: false,
      reasoning: false,
      caching: false,
      priceInPerM: 0,
      priceOutPerM: 0,
    };
  }
  return fallbackByProvider ?? list[0]!;
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateCostUsd(
  model: ModelSpec,
  inputTokens: number,
  outputTokens: number,
  cachedTokens = 0,
): number {
  const uncachedIn = Math.max(0, inputTokens - cachedTokens);
  const cachedRate = model.priceCachedPerM ?? model.priceInPerM * 0.25;
  const cost =
    (uncachedIn / 1_000_000) * model.priceInPerM +
    (cachedTokens / 1_000_000) * cachedRate +
    (outputTokens / 1_000_000) * model.priceOutPerM;
  return Math.max(0, Number(cost.toFixed(6)));
}
