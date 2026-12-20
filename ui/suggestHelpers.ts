// Pure fuzzy matching and suggestion builders for `/` slash commands and `@` workspace mentions.

export interface ComposerSuggestion {
  id: string;
  label: string;
  insertText: string;
  description: string;
  detail: string;
  icon: 'command' | 'file' | 'folder' | 'sparkle' | 'key' | 'history' | 'settings' | 'globe' | 'tool';
  executeImmediately?: boolean;
  matchIndices: number[];
  score: number;
}

export const SLASH_COMMANDS: Array<Omit<ComposerSuggestion, 'matchIndices' | 'score'>> = [
  { id: 'new', label: '/new', insertText: '/new', description: 'Start a new chat', detail: 'command', icon: 'sparkle', executeImmediately: true },
  { id: 'compact', label: '/compact', insertText: '/compact', description: 'Compact older messages', detail: 'context', icon: 'command', executeImmediately: true },
  { id: 'browser', label: '/browser', insertText: '/browser', description: 'Open Mono Browser', detail: 'action', icon: 'globe', executeImmediately: true },
  { id: 'models', label: '/models', insertText: '/models', description: 'Select model', detail: 'picker', icon: 'sparkle', executeImmediately: true },
  { id: 'providers', label: '/providers', insertText: '/providers', description: 'Manage providers & API keys', detail: 'keys', icon: 'key', executeImmediately: true },
  { id: 'history', label: '/history', insertText: '/history', description: 'Open chat history', detail: 'panel', icon: 'history', executeImmediately: true },
  { id: 'tools', label: '/tools', insertText: '/tools', description: 'Toggle lazy toolsets', detail: 'tools', icon: 'tool', executeImmediately: true },
  { id: 'mode-agent', label: '/mode agent', insertText: '/mode agent', description: 'Switch to Agent mode', detail: 'mode', icon: 'sparkle', executeImmediately: true },
  { id: 'mode-plan', label: '/mode plan', insertText: '/mode plan', description: 'Switch to Plan mode', detail: 'mode', icon: 'command', executeImmediately: true },
  { id: 'mode-ask', label: '/mode ask', insertText: '/mode ask', description: 'Switch to Ask (read-only) mode', detail: 'mode', icon: 'command', executeImmediately: true },
  { id: 'export', label: '/export', insertText: '/export', description: 'Copy chat as Markdown', detail: 'export', icon: 'file', executeImmediately: true },
  { id: 'clear', label: '/clear', insertText: '/clear', description: 'Clear active chat', detail: 'command', icon: 'command', executeImmediately: true },
  { id: 'settings', label: '/settings', insertText: '/settings', description: 'Open Mono AI settings', detail: 'prefs', icon: 'settings', executeImmediately: true },
  { id: 'about', label: '/about', insertText: '/about', description: 'About & Terms', detail: 'info', icon: 'command', executeImmediately: true },
  { id: 'help', label: '/help', insertText: '/help', description: 'List slash commands & tips', detail: 'help', icon: 'command', executeImmediately: true },
];

export function matchFuzzy(query: string, candidate: string): { score: number; indices: number[] } | null {
  if (!query) return { score: 10, indices: [] };
  const q = query.toLowerCase();
  const c = candidate.toLowerCase();
  if (c.startsWith(q)) {
    const indices = Array.from({ length: q.length }, (_, i) => i);
    return { score: 220 + (c.length === q.length ? 30 : 0) - Math.min(40, c.length - q.length), indices };
  }
  const subIdx = c.indexOf(q);
  if (subIdx >= 0) {
    const indices = Array.from({ length: q.length }, (_, i) => subIdx + i);
    return { score: 150 - subIdx, indices };
  }
  const indices: number[] = [];
  let qi = 0;
  let bonus = 0;
  for (let ci = 0; ci < c.length && qi < q.length; ci++) {
    if (c[ci] === q[qi]) {
      indices.push(ci);
      if (ci === 0 || /[-_./\s]/.test(candidate[ci - 1]!)) bonus += 10;
      if (indices.length > 1 && indices[indices.length - 2] === ci - 1) bonus += 6;
      qi += 1;
    }
  }
  if (qi !== q.length) return null;
  return { score: 90 + bonus, indices };
}

export function getSlashSuggestions(draft: string): ComposerSuggestion[] {
  if (!draft.startsWith('/')) return [];
  if (draft.includes('\n')) return [];
  const lower = draft.toLowerCase();
  if (draft.includes(' ') && !lower.startsWith('/mode')) return [];

  const q = draft.slice(1).trim().toLowerCase();
  const results: ComposerSuggestion[] = [];
  for (const cmd of SLASH_COMMANDS) {
    const match = matchFuzzy(q, cmd.label.slice(1));
    if (!match) continue;
    results.push({
      ...cmd,
      matchIndices: match.indices.map((i) => i + 1),
      score: match.score,
    });
  }
  results.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  return results.slice(0, 10);
}

export function getMentionToken(draft: string): { query: string; start: number } | null {
  const m = draft.match(/(?:^|\s)@([^\s@]*)$/);
  if (!m) return null;
  const raw = m[1] ?? '';
  return { query: raw, start: draft.length - raw.length - 1 };
}

export function getMentionSuggestions(
  query: string,
  workspaceFiles: Array<{ name: string; path: string; isDirectory: boolean }>,
): ComposerSuggestion[] {
  const q = query.trim().toLowerCase();
  const out: ComposerSuggestion[] = [];
  for (const entry of workspaceFiles) {
    const match = matchFuzzy(q, entry.name);
    if (!match) continue;
    out.push({
      id: `file:${entry.path}`,
      label: entry.isDirectory ? `${entry.name}/` : entry.name,
      insertText: `@${entry.name}${entry.isDirectory ? '/' : ' '}`,
      description: entry.isDirectory ? 'folder' : 'workspace file',
      detail: entry.isDirectory ? 'dir' : 'file',
      icon: entry.isDirectory ? 'folder' : 'file',
      matchIndices: match.indices,
      score: match.score + (entry.isDirectory ? 0 : 12),
    });
  }
  out.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  return out.slice(0, 8);
}
