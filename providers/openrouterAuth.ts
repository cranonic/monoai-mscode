// OpenRouter OAuth PKCE (S256) flow, persisted single-use pending record store,
// callback parsing, code exchange, and provider connection testing.

import type { PendingOAuthRecord, ProviderKeyInfo } from '../types';
import { getProviderBaseUrl, getProviderDefaultHeaders, getProviderDef } from './registry';
import { redactSecrets } from './redact';
import type { FetchLike } from './adapters';

export const OPENROUTER_AUTH_URL = 'https://openrouter.ai/auth';
export const OPENROUTER_EXCHANGE_URL = 'https://openrouter.ai/api/v1/auth/keys';
export const OPENROUTER_CALLBACK_URL = 'mscode://auth/ext/mono.ai/openrouter';
export const OPENROUTER_KEYS_DASHBOARD_URL = 'https://openrouter.ai/settings/keys';
export const PENDING_OAUTH_STORAGE_KEY = 'ms-mono-ai-pending-oauth-v1';
export const PENDING_OAUTH_TTL_MS = 10 * 60 * 1000;

export function base64UrlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]!);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generateCodeVerifier(byteLength = 48): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  // 48 bytes → 64 URL-safe chars (within RFC 7636 range 43..128)
  return base64UrlEncode(bytes);
}

function sha256Fallback(bytes: Uint8Array): Uint8Array {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let i = 0; i < paddedLen; i += 64) {
    for (let j = 0; j < 16; j++) w[j] = view.getUint32(i + j * 4, false);
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(w[j - 15]!, 7) ^ rotr(w[j - 15]!, 18) ^ (w[j - 15]! >>> 3);
      const s1 = rotr(w[j - 2]!, 17) ^ rotr(w[j - 2]!, 19) ^ (w[j - 2]! >>> 10);
      w[j] = (w[j - 16]! + s0 + w[j - 7]! + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let j = 0; j < 64; j++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[j]! + w[j]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => ov.setUint32(idx * 4, val, false));
  return out;
}

export async function computeCodeChallengeS256(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return base64UrlEncode(new Uint8Array(digest));
  }
  return base64UrlEncode(sha256Fallback(data));
}

export function generateStateNonce(): string {
  return generateCodeVerifier(24);
}

export function buildOpenRouterAuthUrl(params: {
  codeChallenge: string;
  state: string;
  mode: 'scheme' | 'paste';
  callbackUrl?: string;
}): string {
  const url = new URL(OPENROUTER_AUTH_URL);
  if (params.mode === 'scheme') {
    url.searchParams.set('callback_url', params.callbackUrl || OPENROUTER_CALLBACK_URL);
  }
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('state', params.state);
  return url.toString();
}

export function parseOpenRouterCallbackQuery(rawQuery: string): {
  code?: string;
  state?: string;
  error?: string;
  errorDescription?: string;
} {
  const clean = rawQuery.startsWith('?') ? rawQuery.slice(1) : rawQuery;
  const sp = new URLSearchParams(clean);
  return {
    code: sp.get('code')?.trim() || undefined,
    state: sp.get('state')?.trim() || undefined,
    error: sp.get('error')?.trim() || undefined,
    errorDescription: sp.get('error_description')?.trim() || undefined,
  };
}

export function savePendingOAuthRecord(record: PendingOAuthRecord, storage?: Storage): void {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!target) return;
  try {
    target.setItem(PENDING_OAUTH_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
}

export function loadPendingOAuthRecord(
  now = Date.now(),
  storage?: Storage,
): PendingOAuthRecord | null {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!target) return null;
  try {
    const raw = target.getItem(PENDING_OAUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingOAuthRecord>;
    if (
      parsed.provider !== 'openrouter' ||
      typeof parsed.verifier !== 'string' ||
      !parsed.verifier ||
      typeof parsed.createdAt !== 'number'
    ) {
      return null;
    }
    if (now - parsed.createdAt > PENDING_OAUTH_TTL_MS) {
      target.removeItem(PENDING_OAUTH_STORAGE_KEY);
      return null;
    }
    return {
      provider: 'openrouter',
      verifier: parsed.verifier,
      state: typeof parsed.state === 'string' ? parsed.state : '',
      mode: parsed.mode === 'paste' ? 'paste' : 'scheme',
      createdAt: parsed.createdAt,
    };
  } catch {
    return null;
  }
}

export function clearPendingOAuthRecord(storage?: Storage): void {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!target) return;
  try {
    target.removeItem(PENDING_OAUTH_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Validates and consumes the pending PKCE record (single-use).
 * Returns error if missing, expired, or state mismatched (when OpenRouter echoes state).
 */
export function consumePendingOAuthRecord(
  incomingState?: string,
  now = Date.now(),
  storage?: Storage,
): { ok: true; record: PendingOAuthRecord } | { ok: false; reason: 'missing_or_expired' | 'state_mismatch' } {
  const rec = loadPendingOAuthRecord(now, storage);
  if (!rec) {
    return { ok: false, reason: 'missing_or_expired' };
  }
  // OpenRouter docs note state may or may not be echoed; only reject when both are present and differ.
  if (incomingState && rec.state && incomingState !== rec.state) {
    return { ok: false, reason: 'state_mismatch' };
  }
  clearPendingOAuthRecord(storage);
  return { ok: true, record: rec };
}

export type OpenRouterExchangeResult =
  | { ok: true; key: string; userId?: string }
  | { ok: false; error: string; kind: 'invalid_code' | 'cors' | 'network' | 'http' };

export async function exchangeOpenRouterCode(params: {
  code: string;
  verifier: string;
  fetchImpl?: FetchLike;
}): Promise<OpenRouterExchangeResult> {
  const fetchFn: FetchLike = params.fetchImpl ?? ((url, init) => fetch(url, init));
  const code = params.code.trim();
  const verifier = params.verifier.trim();
  if (!code || !verifier) {
    return { ok: false, error: 'Missing authorization code or verifier.', kind: 'invalid_code' };
  }

  try {
    const res = await fetchFn(OPENROUTER_EXCHANGE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code,
        code_verifier: verifier,
        code_challenge_method: 'S256',
      }),
    });

    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      const clean = redactSecrets(bodyText.slice(0, 240));
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        return {
          ok: false,
          error: clean || 'Authorization code is invalid or expired. Please start sign-in again.',
          kind: 'invalid_code',
        };
      }
      return {
        ok: false,
        error: clean || `OpenRouter exchange failed (HTTP ${res.status}).`,
        kind: 'http',
      };
    }

    const json = (await res.json()) as { key?: string; user_id?: string };
    if (!json || typeof json.key !== 'string' || !json.key.trim()) {
      return {
        ok: false,
        error: 'OpenRouter did not return an API key. Please try again.',
        kind: 'http',
      };
    }

    return {
      ok: true,
      key: json.key.trim(),
      userId: typeof json.user_id === 'string' ? json.user_id : undefined,
    };
  } catch (err: any) {
    const msg = redactSecrets(String(err?.message || err || 'Network error'));
    const looksLikeCors = /cors|cross-origin|blocked/i.test(msg);
    return {
      ok: false,
      error: looksLikeCors
        ? 'Browser blocked the token exchange (CORS). Try pasting an API key manually or retrying on the Android app.'
        : `Could not reach OpenRouter: ${msg}`,
      kind: looksLikeCors ? 'cors' : 'network',
    };
  }
}

export async function testProviderConnection(params: {
  providerId: string;
  apiKey?: string;
  baseUrl?: string;
  headers?: Record<string, string>;
  settings?: Record<string, any>;
  fetchImpl?: FetchLike;
}): Promise<ProviderKeyInfo> {
  const fetchFn: FetchLike = params.fetchImpl ?? ((url, init) => fetch(url, init));
  const def = getProviderDef(params.providerId);
  const root = (params.baseUrl || getProviderBaseUrl(params.providerId, params.settings)).replace(/\/+$/, '');
  const extraHeaders = {
    ...getProviderDefaultHeaders(params.providerId),
    ...(params.headers || {}),
  };

  try {
    if (params.providerId === 'openrouter') {
      const res = await fetchFn(`${root}/key`, {
        method: 'GET',
        headers: {
          ...extraHeaders,
          ...(params.apiKey ? { Authorization: `Bearer ${params.apiKey}` } : {}),
        },
      });
      if (!res.ok) {
        return {
          ok: false,
          authError: res.status === 401 || res.status === 403,
          error:
            res.status === 401 || res.status === 403
              ? 'OpenRouter key is invalid or revoked. Reconnect to continue.'
              : `OpenRouter check failed (HTTP ${res.status}).`,
        };
      }
      const json = (await res.json()) as { data?: Record<string, any> };
      const data = json?.data || {};
      return {
        ok: true,
        label: typeof data.label === 'string' ? data.label : undefined,
        usageUsd: typeof data.usage === 'number' ? data.usage : undefined,
        limitUsd: typeof data.limit === 'number' ? data.limit : null,
        limitRemainingUsd: typeof data.limit_remaining === 'number' ? data.limit_remaining : null,
        isFreeTier: Boolean(data.is_free_tier),
      };
    }

    if (def?.adapter === 'gemini') {
      const qs = params.apiKey ? `?key=${encodeURIComponent(params.apiKey)}` : '';
      const res = await fetchFn(`${root}/models${qs}`, { method: 'GET', headers: extraHeaders });
      if (!res.ok) {
        return {
          ok: false,
          authError: res.status === 400 || res.status === 401 || res.status === 403,
          error: res.status === 401 || res.status === 403 ? 'Gemini API key is invalid.' : `Check failed (HTTP ${res.status}).`,
        };
      }
      return { ok: true };
    }

    if (def?.adapter === 'anthropic') {
      const res = await fetchFn(`${root}/models`, {
        method: 'GET',
        headers: {
          ...extraHeaders,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
          ...(params.apiKey ? { 'x-api-key': params.apiKey } : {}),
        },
      });
      if (!res.ok) {
        return {
          ok: false,
          authError: res.status === 401 || res.status === 403,
          error: res.status === 401 || res.status === 403 ? 'Anthropic API key is invalid.' : `Check failed (HTTP ${res.status}).`,
        };
      }
      return { ok: true };
    }

    const res = await fetchFn(`${root}/models`, {
      method: 'GET',
      headers: {
        ...extraHeaders,
        ...(params.apiKey ? { Authorization: `Bearer ${params.apiKey}` } : {}),
      },
    });
    if (!res.ok) {
      return {
        ok: false,
        authError: res.status === 401 || res.status === 403,
        error:
          res.status === 401 || res.status === 403
            ? `${def?.shortLabel || params.providerId} API key is invalid or unauthorized.`
            : `Connection check failed (HTTP ${res.status}).`,
      };
    }
    return { ok: true };
  } catch (err: any) {
    const msg = redactSecrets(String(err?.message || err || 'Network error'));
    const looksLikeCors = /cors|cross-origin/i.test(msg);
    return {
      ok: false,
      corsError: looksLikeCors,
      networkError: !looksLikeCors,
      error: looksLikeCors
        ? 'Blocked by CORS in browser preview. Test directly on Android or use OpenRouter.'
        : `Could not reach ${def?.shortLabel || params.providerId}: ${msg}`,
    };
  }
}
