// One-time migration from legacy localStorage key map (`ms-mono-ai-keys-v1`)
// into `mscode.secrets` (per-extension secret storage API).

export const LEGACY_SECRETS_KEY = 'ms-mono-ai-keys-v1';
export const MIGRATION_DONE_KEY = 'ms-mono-ai-keys-migrated-v1';
const LEGACY_SALT = 'mono-ai-local-v1';
const SECRET_PREFIX = 'key:';

export interface SecretsLike {
  get: (key: string) => Promise<string | undefined>;
  store: (key: string, value: string) => Promise<void>;
  delete: (key: string) => Promise<void>;
}

export function obfuscateLegacy(raw: string): string {
  try {
    const bytes = new TextEncoder().encode(raw);
    const kb = new TextEncoder().encode(LEGACY_SALT);
    const out = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) out[i] = bytes[i]! ^ kb[i % kb.length]!;
    let bin = '';
    out.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  } catch {
    return raw;
  }
}

export function deobfuscateLegacy(enc: string): string {
  try {
    const bin = atob(enc);
    const bytes = new Uint8Array(bin.length);
    const kb = new TextEncoder().encode(LEGACY_SALT);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) ^ kb[i % kb.length]!;
    return new TextDecoder().decode(bytes);
  } catch {
    return enc;
  }
}

export function readLegacyLocalKeys(storage?: Storage): Record<string, string> {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!target) return {};
  try {
    const raw = target.getItem(LEGACY_SECRETS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.trim()) out[k] = deobfuscateLegacy(v);
    }
    return out;
  } catch {
    return {};
  }
}

export function writeLegacyLocalKeys(keys: Record<string, string>, storage?: Storage): void {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!target) return;
  try {
    const enc: Record<string, string> = {};
    for (const [k, v] of Object.entries(keys)) {
      if (v) enc[k] = obfuscateLegacy(v);
    }
    target.setItem(LEGACY_SECRETS_KEY, JSON.stringify(enc));
  } catch {
    // ignore storage errors
  }
}

export async function migrateLegacyKeysToSecrets(
  secrets: SecretsLike,
  knownProviderIds: string[],
  storage?: Storage,
): Promise<{ migratedCount: number; keys: Record<string, string> }> {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const loaded: Record<string, string> = {};

  const legacy = readLegacyLocalKeys(target);
  const alreadyMigrated = target?.getItem(MIGRATION_DONE_KEY) === '1';
  let migratedCount = 0;

  if (!alreadyMigrated && Object.keys(legacy).length > 0) {
    for (const [provider, val] of Object.entries(legacy)) {
      const clean = val.trim();
      if (!clean) continue;
      await secrets.store(`${SECRET_PREFIX}${provider}`, clean);
      loaded[provider] = clean;
      migratedCount++;
    }
    try {
      target?.removeItem(LEGACY_SECRETS_KEY);
      target?.setItem(MIGRATION_DONE_KEY, '1');
    } catch {
      // ignore
    }
  }

  // Load any keys already stored inside mscode.secrets
  const allIds = Array.from(new Set([...knownProviderIds, 'openai-compat', 'tavily', ...Object.keys(legacy)]));
  for (const id of allIds) {
    if (loaded[id]) continue;
    try {
      const v = await secrets.get(`${SECRET_PREFIX}${id}`);
      if (typeof v === 'string' && v.trim()) {
        loaded[id] = v.trim();
      }
    } catch {
      // ignore individual read failures
    }
  }

  return { migratedCount, keys: loaded };
}

export async function persistProviderSecret(
  secrets: SecretsLike | undefined,
  providerId: string,
  value: string,
  allKeys: Record<string, string>,
): Promise<void> {
  if (secrets) {
    if (value.trim()) {
      await secrets.store(`${SECRET_PREFIX}${providerId}`, value.trim());
    } else {
      await secrets.delete(`${SECRET_PREFIX}${providerId}`);
    }
    return;
  }
  writeLegacyLocalKeys(allKeys);
}
