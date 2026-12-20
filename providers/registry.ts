// Comprehensive AI Provider Registry for Mono AI.
// Single source of truth for Onboarding, Providers screen, adapter routing, default headers, and key validation.

import type { ProviderDef, ProviderKind } from '../types';

export const OPENROUTER_DEFAULT_HEADERS: Record<string, string> = {
  'HTTP-Referer': 'https://monostudio.in',
  'X-Title': 'Mono Studio',
};

export const PROVIDER_REGISTRY: ProviderDef[] = [
  // Default (One-tap OAuth PKCE Sign-In)
  {
    id: 'openrouter',
    label: 'OpenRouter',
    shortLabel: 'OpenRouter',
    adapter: 'openrouter',
    category: 'default',
    popular: true,
    baseUrl: 'https://openrouter.ai/api/v1',
    docsUrl: 'https://openrouter.ai/docs',
    keyUrl: 'https://openrouter.ai/settings/keys',
    authMethods: [
      { type: 'oauth-pkce', flow: 'openrouter', label: 'Continue with OpenRouter' },
      { type: 'apiKey', keyUrl: 'https://openrouter.ai/settings/keys', placeholder: 'sk-or-v1-…', hint: 'Includes free (:free) & 300+ models' },
    ],
    defaultModel: 'openrouter/free',
    description: 'Sign in once for 300+ models including GPT, Claude, Gemini, Grok, Llama, DeepSeek & free tiers.',
    defaultHeaders: OPENROUTER_DEFAULT_HEADERS,
  },

  // Flagship Labs
  {
    id: 'openai',
    label: 'OpenAI (ChatGPT)',
    shortLabel: 'OpenAI',
    adapter: 'openai',
    category: 'flagship',
    popular: true,
    baseUrl: 'https://api.openai.com/v1',
    docsUrl: 'https://platform.openai.com/docs',
    keyUrl: 'https://platform.openai.com/api-keys',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://platform.openai.com/api-keys', placeholder: 'sk-…' },
    ],
    defaultModel: 'gpt-4.1',
    description: 'GPT-4.1, GPT-4o mini, o3/o4 reasoning models via official API key.',
  },
  {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    shortLabel: 'Claude',
    adapter: 'anthropic',
    category: 'flagship',
    popular: true,
    baseUrl: 'https://api.anthropic.com/v1',
    docsUrl: 'https://docs.anthropic.com',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://console.anthropic.com/settings/keys', placeholder: 'sk-ant-…' },
    ],
    defaultModel: 'claude-sonnet-4-20250514',
    description: 'Claude Sonnet, Haiku & Opus models with tool use and caching.',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    adapter: 'gemini',
    category: 'flagship',
    popular: true,
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    docsUrl: 'https://ai.google.dev/gemini-api/docs',
    keyUrl: 'https://aistudio.google.com/apikey',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://aistudio.google.com/apikey', placeholder: 'AIza…' },
    ],
    defaultModel: 'gemini-2.5-flash',
    description: 'Gemini 2.5 Flash & Pro with 1M context window and free tier.',
  },
  {
    id: 'xai',
    label: 'xAI (Grok)',
    shortLabel: 'Grok',
    adapter: 'openai-compat',
    category: 'flagship',
    popular: true,
    baseUrl: 'https://api.x.ai/v1',
    docsUrl: 'https://docs.x.ai',
    keyUrl: 'https://console.x.ai',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://console.x.ai', placeholder: 'xai-…' },
    ],
    defaultModel: 'grok-3-mini',
    description: 'Grok reasoning and fast chat models directly from xAI.',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    shortLabel: 'DeepSeek',
    adapter: 'openai-compat',
    category: 'flagship',
    popular: true,
    baseUrl: 'https://api.deepseek.com/v1',
    docsUrl: 'https://api-docs.deepseek.com',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://platform.deepseek.com/api_keys', placeholder: 'sk-…' },
    ],
    defaultModel: 'deepseek-chat',
    description: 'DeepSeek Chat and Reasoner (R1) direct API.',
  },
  {
    id: 'mistral',
    label: 'Mistral AI',
    shortLabel: 'Mistral',
    adapter: 'openai-compat',
    category: 'flagship',
    popular: true,
    baseUrl: 'https://api.mistral.ai/v1',
    docsUrl: 'https://docs.mistral.ai',
    keyUrl: 'https://console.mistral.ai/api-keys',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://console.mistral.ai/api-keys', placeholder: 'Enter Mistral API key…' },
    ],
    defaultModel: 'codestral-latest',
    description: 'Codestral, Mistral Large & Small models.',
  },
  {
    id: 'meta-llama',
    label: 'Meta Llama API',
    shortLabel: 'Llama',
    adapter: 'openai-compat',
    category: 'flagship',
    popular: true,
    baseUrl: 'https://api.llama.com/compat/v1',
    docsUrl: 'https://llama.developer.meta.com/docs',
    keyUrl: 'https://llama.developer.meta.com',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://llama.developer.meta.com', placeholder: 'LLM|…' },
    ],
    defaultModel: 'Llama-4-Maverick-17B-128E-Instruct-FP8',
    description: 'Official Meta Llama API (Llama also available via OpenRouter, Groq & Ollama).',
  },

  // Model Hubs & GitHub
  {
    id: 'huggingface',
    label: 'Hugging Face',
    shortLabel: 'HF Router',
    adapter: 'openai-compat',
    category: 'hub',
    popular: true,
    baseUrl: 'https://router.huggingface.co/v1',
    docsUrl: 'https://huggingface.co/docs/inference-providers',
    keyUrl: 'https://huggingface.co/settings/tokens',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://huggingface.co/settings/tokens', placeholder: 'hf_…', hint: 'Enable Inference Providers permission on your token' },
    ],
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct',
    description: 'Unified Inference Providers router for open-weight models.',
  },
  {
    id: 'github-models',
    label: 'GitHub Models (Copilot API alt)',
    shortLabel: 'GitHub',
    adapter: 'openai-compat',
    category: 'hub',
    popular: true,
    baseUrl: 'https://models.github.ai/inference',
    docsUrl: 'https://docs.github.com/en/github-models',
    keyUrl: 'https://github.com/settings/tokens',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://github.com/settings/tokens', placeholder: 'github_pat_…', hint: 'Fine-grained PAT with models:read scope' },
    ],
    defaultModel: 'openai/gpt-4.1',
    description: 'Official GitHub-hosted GPT, DeepSeek, Llama & Mistral models via PAT.',
  },

  // Fast Inference Clouds & Global Labs
  {
    id: 'groq',
    label: 'Groq',
    shortLabel: 'Groq',
    adapter: 'openai-compat',
    category: 'cloud',
    popular: true,
    baseUrl: 'https://api.groq.com/openai/v1',
    docsUrl: 'https://console.groq.com/docs',
    keyUrl: 'https://console.groq.com/keys',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://console.groq.com/keys', placeholder: 'gsk_…' },
    ],
    defaultModel: 'llama-3.3-70b-versatile',
    description: 'Ultra-fast LPU inference with generous free tier.',
  },
  {
    id: 'together',
    label: 'Together AI',
    shortLabel: 'Together',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://api.together.xyz/v1',
    docsUrl: 'https://docs.together.ai',
    keyUrl: 'https://api.together.ai/settings/api-keys',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://api.together.ai/settings/api-keys', placeholder: 'Enter Together API key…' },
    ],
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    description: 'Fast open-weight Llama, Qwen & DeepSeek hosting.',
  },
  {
    id: 'fireworks',
    label: 'Fireworks AI',
    shortLabel: 'Fireworks',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://api.fireworks.ai/inference/v1',
    docsUrl: 'https://docs.fireworks.ai',
    keyUrl: 'https://fireworks.ai/account/api-keys',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://fireworks.ai/account/api-keys', placeholder: 'fw_…' },
    ],
    defaultModel: 'accounts/fireworks/models/llama-v3p3-70b-instruct',
    description: 'Low-latency serverless open models and function calling.',
  },
  {
    id: 'cerebras',
    label: 'Cerebras',
    shortLabel: 'Cerebras',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://api.cerebras.ai/v1',
    docsUrl: 'https://inference-docs.cerebras.ai',
    keyUrl: 'https://cloud.cerebras.ai',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://cloud.cerebras.ai', placeholder: 'csk-…' },
    ],
    defaultModel: 'llama-3.3-70b',
    description: 'Wafer-scale high-speed Llama & Qwen inference.',
  },
  {
    id: 'perplexity',
    label: 'Perplexity',
    shortLabel: 'Perplexity',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://api.perplexity.ai',
    docsUrl: 'https://docs.perplexity.ai',
    keyUrl: 'https://www.perplexity.ai/settings/api',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://www.perplexity.ai/settings/api', placeholder: 'pplx-…' },
    ],
    defaultModel: 'sonar-pro',
    description: 'Search-grounded Sonar models with live web citations.',
  },
  {
    id: 'cohere',
    label: 'Cohere',
    shortLabel: 'Cohere',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://api.cohere.ai/compatibility/v1',
    docsUrl: 'https://docs.cohere.com',
    keyUrl: 'https://dashboard.cohere.com/api-keys',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://dashboard.cohere.com/api-keys', placeholder: 'Enter Cohere API key…' },
    ],
    defaultModel: 'command-a-03-2025',
    description: 'Command A & R enterprise reasoning models.',
  },
  {
    id: 'qwen',
    label: 'Qwen (Alibaba DashScope)',
    shortLabel: 'Qwen',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    docsUrl: 'https://www.alibabacloud.com/help/en/model-studio',
    keyUrl: 'https://dashscope.console.aliyun.com/apiKey',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://dashscope.console.aliyun.com/apiKey', placeholder: 'sk-…' },
    ],
    defaultModel: 'qwen-plus',
    description: 'Qwen Coder, Plus & Max models via DashScope.',
  },
  {
    id: 'moonshot',
    label: 'Kimi (Moonshot AI)',
    shortLabel: 'Kimi',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://api.moonshot.ai/v1',
    docsUrl: 'https://platform.moonshot.ai/docs',
    keyUrl: 'https://platform.moonshot.ai/console/api-keys',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://platform.moonshot.ai/console/api-keys', placeholder: 'sk-…' },
    ],
    defaultModel: 'kimi-latest',
    description: 'Long-context Kimi coding & reasoning models.',
  },
  {
    id: 'zhipu',
    label: 'Z.ai (Zhipu GLM)',
    shortLabel: 'GLM',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    docsUrl: 'https://docs.z.ai',
    keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys', placeholder: 'Enter GLM API key…' },
    ],
    defaultModel: 'glm-4.5',
    description: 'GLM flagship reasoning and coding models.',
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    shortLabel: 'NVIDIA',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    docsUrl: 'https://docs.api.nvidia.com/nim',
    keyUrl: 'https://build.nvidia.com',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://build.nvidia.com', placeholder: 'nvapi-…' },
    ],
    defaultModel: 'meta/llama-3.3-70b-instruct',
    description: 'NVIDIA-accelerated NIM endpoints for open models.',
  },
  {
    id: 'siliconflow',
    label: 'SiliconFlow',
    shortLabel: 'SiliconFlow',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://api.siliconflow.com/v1',
    docsUrl: 'https://docs.siliconflow.com',
    keyUrl: 'https://cloud.siliconflow.com/account/ak',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://cloud.siliconflow.com/account/ak', placeholder: 'sk-…' },
    ],
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    description: 'High-throughput DeepSeek, Qwen & open models.',
  },
  {
    id: 'sambanova',
    label: 'SambaNova',
    shortLabel: 'SambaNova',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://api.sambanova.ai/v1',
    docsUrl: 'https://docs.sambanova.ai',
    keyUrl: 'https://cloud.sambanova.ai/apis',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://cloud.sambanova.ai/apis', placeholder: 'Enter SambaNova API key…' },
    ],
    defaultModel: 'Meta-Llama-3.3-70B-Instruct',
    description: 'RDU-accelerated Llama & DeepSeek inference.',
  },
  {
    id: 'nebius',
    label: 'Nebius AI Studio',
    shortLabel: 'Nebius',
    adapter: 'openai-compat',
    category: 'cloud',
    baseUrl: 'https://api.studio.nebius.ai/v1',
    docsUrl: 'https://docs.nebius.com/studio',
    keyUrl: 'https://studio.nebius.ai/settings/api-keys',
    authMethods: [
      { type: 'apiKey', keyUrl: 'https://studio.nebius.ai/settings/api-keys', placeholder: 'Enter Nebius API key…' },
    ],
    defaultModel: 'meta-llama/Llama-3.3-70B-Instruct',
    description: 'European GPU cloud with fast open-weight models.',
  },

  // Local / Self-Hosted (No Key Required)
  {
    id: 'ollama',
    label: 'Ollama (Local)',
    shortLabel: 'Ollama',
    adapter: 'openai-compat',
    category: 'local',
    popular: true,
    baseUrl: 'http://localhost:11434/v1',
    docsUrl: 'https://ollama.com',
    authMethods: [
      { type: 'none', baseUrlDefault: 'http://localhost:11434/v1', hint: 'Runs locally with no API key required' },
    ],
    defaultModel: 'qwen2.5-coder:7b',
    isLocal: true,
    description: 'Run Llama, Qwen, DeepSeek & Mistral offline on device or LAN.',
  },
  {
    id: 'lmstudio',
    label: 'LM Studio (Local)',
    shortLabel: 'LM Studio',
    adapter: 'openai-compat',
    category: 'local',
    baseUrl: 'http://localhost:1234/v1',
    docsUrl: 'https://lmstudio.ai/docs',
    authMethods: [
      { type: 'none', baseUrlDefault: 'http://localhost:1234/v1', hint: 'Start Local Server inside LM Studio' },
    ],
    defaultModel: 'local-model',
    isLocal: true,
    description: 'Desktop/LAN OpenAI-compatible local model server.',
  },
  {
    id: 'vllm',
    label: 'vLLM (Self-Hosted)',
    shortLabel: 'vLLM',
    adapter: 'openai-compat',
    category: 'local',
    baseUrl: 'http://localhost:8000/v1',
    docsUrl: 'https://docs.vllm.ai',
    authMethods: [
      { type: 'none', baseUrlDefault: 'http://localhost:8000/v1', hint: 'Optional API key if server enforces --api-key' },
    ],
    defaultModel: 'default',
    isLocal: true,
    description: 'Self-hosted high-throughput vLLM OpenAI endpoint.',
  },
  {
    id: 'llamacpp',
    label: 'llama.cpp Server',
    shortLabel: 'llama.cpp',
    adapter: 'openai-compat',
    category: 'local',
    baseUrl: 'http://localhost:8080/v1',
    docsUrl: 'https://github.com/ggml-org/llama.cpp',
    authMethods: [
      { type: 'none', baseUrlDefault: 'http://localhost:8080/v1', hint: 'Works with Termux llama-server on localhost' },
    ],
    defaultModel: 'local-model',
    isLocal: true,
    description: 'Lightweight GGUF server ideal for Termux / local ARM64.',
  },

  // Custom OpenAI-Compatible Endpoint
  {
    id: 'custom',
    label: 'Custom OpenAI-Compatible',
    shortLabel: 'Custom',
    adapter: 'openai-compat',
    category: 'custom',
    baseUrl: '',
    docsUrl: 'https://openrouter.ai/docs',
    authMethods: [
      { type: 'apiKey', placeholder: 'Optional API key…', hint: 'Set any OpenAI-compatible Base URL under Advanced' },
    ],
    defaultModel: 'gpt-4o-mini',
    description: 'Connect any self-hosted proxy, gateway, or third-party endpoint.',
  },
];

const PROVIDER_MAP = new Map<string, ProviderDef>(PROVIDER_REGISTRY.map((p) => [p.id, p]));

export function getProviderDef(providerId: string): ProviderDef | undefined {
  if (providerId === 'openai-compat') {
    return PROVIDER_MAP.get('custom');
  }
  return PROVIDER_MAP.get(providerId);
}

export function resolveProviderAdapterKind(providerId: string): ProviderKind {
  const def = getProviderDef(providerId);
  if (def) return def.adapter;
  if (providerId === 'openrouter' || providerId === 'openai' || providerId === 'anthropic' || providerId === 'gemini') {
    return providerId;
  }
  return 'openai-compat';
}

export function getProviderDefaultHeaders(providerId: string): Record<string, string> {
  return { ...(getProviderDef(providerId)?.defaultHeaders ?? {}) };
}

export function getProviderBaseUrl(
  providerId: string,
  settings?: Record<string, any>,
  overrides?: Record<string, string>,
): string {
  if (overrides?.[providerId]?.trim()) {
    return overrides[providerId]!.trim().replace(/\/+$/, '');
  }
  const settingVal = settings?.[`mono-ai.provider.${providerId}.baseUrl`];
  if (typeof settingVal === 'string' && settingVal.trim()) {
    return settingVal.trim().replace(/\/+$/, '');
  }
  if (providerId === 'custom' || providerId === 'openai-compat') {
    const compatVal = settings?.['mono-ai.provider.openai-compat.baseUrl'];
    if (typeof compatVal === 'string' && compatVal.trim()) {
      return compatVal.trim().replace(/\/+$/, '');
    }
  }
  return (getProviderDef(providerId)?.baseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
}

export function isProviderLocal(providerId: string, baseUrl?: string): boolean {
  if (getProviderDef(providerId)?.isLocal) return true;
  if (!baseUrl) return false;
  return /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(
    baseUrl.trim(),
  );
}
