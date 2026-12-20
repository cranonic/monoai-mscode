// Core & lazy toolsets giving Mono AI full control over Mono Studio subsystems.
// Keep tool descriptions concise (1 line) to minimize base token overhead.

import type { ToolDefinition, TodoItem } from '../types';
import { defaultTavilyPool, safeWebFetch } from '../web/tavilyPool';

function resolvePath(rawPath: string, workspaceRoot: string): string {
  const clean = (rawPath || '').trim();
  if (!clean) return workspaceRoot || '/';
  if (clean.startsWith('/') || clean.startsWith('content://') || clean.startsWith('file://')) {
    return clean;
  }
  const base = (workspaceRoot || '/').replace(/\/+$/, '');
  return `${base}/${clean.replace(/^\.\//, '')}`;
}

// Shell cwd must be a plain absolute path. Extension APIs hand out `file:///...` URIs
// (workspaceFolders[0].uri) which core taskManager silently ignores (it only accepts '/...'),
// so commands used to run in the wrong directory.
export function toShellPath(raw: string | undefined | null): string | null {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  if (s.startsWith('content:')) return null; // SAF URI: not a valid process cwd
  if (s.startsWith('file://')) {
    const rest = s.slice(7);
    try { return decodeURIComponent(rest) || '/'; } catch { return rest || '/'; }
  }
  return s.startsWith('/') ? s : null;
}

// eslint-disable-next-line no-control-regex
const ANSI_RE = /\u001b\[[0-9;?]*[ -\/]*[@-~]|\u001b\][^\u0007]*\u0007|\r(?!\n)/g;
export function cleanTerminalText(t: string): string { return t.replace(ANSI_RE, ''); }

export function clipOutput(text: string, maxLines = 200, maxBytes = 8000): { text: string; truncated: boolean } {
  let lines = text.split('\n');
  let truncated = false;
  if (lines.length > maxLines) {
    const head = lines.slice(0, 20);
    const tail = lines.slice(-(maxLines - 20));
    lines = [...head, `… ${lines.length - maxLines} lines omitted …`, ...tail];
    truncated = true;
  }
  let out = lines.join('\n');
  if (out.length > maxBytes) {
    const omitted = out.length - maxBytes;
    out = `${out.slice(0, 1500)}\n… ${omitted} chars omitted …\n${out.slice(-(maxBytes - 1500))}`;
    truncated = true;
  }
  return { text: out, truncated };
}

const PROMPT_HINT_RE = /(\?\s*[›>»]|\(y\/n\)|\[y\/N\]|\[Y\/n\]|press enter|Ok to proceed\?|select a (framework|variant)|Project name:)/i;

export const LAZY_TOOLSET_DESCRIPTIONS: Record<string, string> = {
  editor: 'Open/reveal files, inspect active editor text/selection, tabs.',
  git: 'Inspect git status, diff, log, branches, stage, commit.',
  terminal: 'Open terminal panel and send/run commands.',
  commands: 'Search and invoke any registered Mono Studio command (e.g. Open Mono Browser, preview file, sidebar, theme, UI actions).',
  settings: 'Read or update Mono Studio settings.',
  extensions: 'List installed extensions and check status.',
  web: 'Search the web (Tavily key pool) and fetch readable web pages.',
};

/**
 * Lightweight intent detector so Mono AI automatically activates the right lazy toolset(s)
 * before the first model turn when the user asks for IDE commands (e.g. "open mono browser"),
 * settings, extensions, git, or web research.
 */
export function inferToolsetsForPrompt(prompt: string): string[] {
  const q = (prompt || '').toLowerCase();
  const out = new Set<string>();
  if (/\b(mono\s*browser|browser|preview|command|palette|sidebar|theme|layout|panel|devtools|focus|toggle|launch|open\s+(the\s+)?(browser|terminal|settings|explorer|search|git|debug|extensions?|output|problems)|show\s+|hide\s+)\b/.test(q)) {
    out.add('commands');
  }
  if (/\b(setting|config|preference|font\s*size|word\s*wrap|tab\s*size)\b/.test(q)) {
    out.add('settings');
    out.add('commands');
  }
  if (/\b(extension|plugin|msxt|installed)\b/.test(q)) {
    out.add('extensions');
  }
  if (/\b(git|commit|branch|diff|status|stash|push|pull)\b/.test(q)) {
    out.add('git');
  }
  if (/\b(active\s+file|selection|editor|open\s+file|tab)\b/.test(q)) {
    out.add('editor');
  }
  if (/\b(search\s+(the\s+)?web|google|browse|latest|docs?|http:\/\/|https:\/\/|fetch\s+url)\b/.test(q)) {
    out.add('web');
  }
  if (/\b(terminal|shell|run\s+in\s+terminal)\b/.test(q)) {
    out.add('terminal');
    out.add('commands');
  }
  return Array.from(out);
}

export interface ToolRegistryCallbacks {
  onPlanUpdate?: (title: string, steps: TodoItem[]) => void;
  onTodosUpdate?: (steps: TodoItem[]) => void;
  getTavilyKeys?: () => string[];
}

export function createMonoAiTools(callbacks: ToolRegistryCallbacks = {}): ToolDefinition[] {
  const tools: ToolDefinition[] = [
    // ── CORE (always on) ─────────────────────────────────────────────────────
    {
      name: 'read_file',
      toolset: 'core',
      description: 'Read a workspace file, optionally sliced by startLine/endLine.',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Absolute or workspace-relative file path.' },
          startLine: { type: 'number', description: '1-based starting line.' },
          endLine: { type: 'number', description: '1-based ending line.' },
        },
        required: ['path'],
      },
      handler: async (args, ctx) => {
        const target = resolvePath(args.path, ctx.workspaceRoot);
        const content = await ctx.api.fs.readFile(target);
        if (args.startLine || args.endLine) {
          const lines = String(content).split('\n');
          const s = Math.max(1, Number(args.startLine || 1));
          const e = Math.min(lines.length, Number(args.endLine || lines.length));
          const slice = lines.slice(s - 1, e).map((l, idx) => `${s + idx}: ${l}`).join('\n');
          return { ok: true, content: slice, meta: { path: target, totalLines: lines.length } };
        }
        return { ok: true, content: String(content), meta: { path: target } };
      },
    },
    {
      name: 'list_dir',
      toolset: 'core',
      description: 'List files and subdirectories in a directory.',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Directory path (defaults to workspace root).' },
        },
      },
      handler: async (args, ctx) => {
        const target = resolvePath(args.path || '', ctx.workspaceRoot);
        const entries = await ctx.api.fs.readDir(target);
        const list = (Array.isArray(entries) ? entries : [])
          .map((e: any) => `${e.isDirectory ? 'dir ' : 'file'} ${e.name}`)
          .join('\n');
        return { ok: true, content: list || '(empty directory)', meta: { path: target } };
      },
    },
    {
      name: 'search',
      toolset: 'core',
      description: 'Search text or regex across workspace files.',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search text or regex pattern.' },
          isRegex: { type: 'boolean', description: 'Interpret query as regex.' },
          includes: { type: 'array', description: 'Optional glob include filters.' },
        },
        required: ['query'],
      },
      handler: async (args, ctx) => {
        const res = await ctx.api.search.search({
          query: args.query,
          useRegex: Boolean(args.isRegex),
          includes: Array.isArray(args.includes) ? args.includes : undefined,
        });
        if (!Array.isArray(res) || res.length === 0) {
          return { ok: true, content: 'No matches found.' };
        }
        const formatted = res.slice(0, 60).map((m: any) => {
          const line = m.lineNumber ?? m.line ?? '';
          const preview = m.preview ?? m.text ?? m.match ?? '';
          return `${m.path || m.file}:${line}: ${String(preview).trim()}`;
        });
        return { ok: true, content: formatted.join('\n') };
      },
    },
    {
      name: 'apply_patch',
      toolset: 'core',
      description: 'Replace an exact text snippet inside an existing file.',
      readOnly: false,
      risk: 'write',
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'File path.' },
          search: { type: 'string', description: 'Exact existing snippet to replace.' },
          replace: { type: 'string', description: 'Replacement text.' },
        },
        required: ['path', 'search', 'replace'],
      },
      handler: async (args, ctx) => {
        const target = resolvePath(args.path, ctx.workspaceRoot);
        if (ctx.recordCheckpoint) await ctx.recordCheckpoint(target);
        const current = String(await ctx.api.fs.readFile(target));
        const idx = current.indexOf(args.search);
        if (idx === -1) {
          return { ok: false, content: `Search snippet not found in ${target}. Read the file first and retry with exact text.` };
        }
        const next = current.slice(0, idx) + args.replace + current.slice(idx + args.search.length);
        await ctx.api.fs.writeFile(target, next);
        return { ok: true, content: `Patched ${target}`, meta: { path: target, before: current, after: next } };
      },
    },
    {
      name: 'edit_lines',
      toolset: 'core',
      description: 'Replace an inclusive 1-based line range in a file.',
      readOnly: false,
      risk: 'write',
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'File path.' },
          startLine: { type: 'number', description: '1-based start line.' },
          endLine: { type: 'number', description: '1-based end line.' },
          content: { type: 'string', description: 'Replacement lines.' },
        },
        required: ['path', 'startLine', 'endLine', 'content'],
      },
      handler: async (args, ctx) => {
        const target = resolvePath(args.path, ctx.workspaceRoot);
        if (ctx.recordCheckpoint) await ctx.recordCheckpoint(target);
        const current = String(await ctx.api.fs.readFile(target));
        const lines = current.split('\n');
        const s = Math.max(1, Number(args.startLine));
        const e = Math.min(lines.length, Math.max(s, Number(args.endLine)));
        const replacement = String(args.content).split('\n');
        lines.splice(s - 1, e - s + 1, ...replacement);
        const next = lines.join('\n');
        await ctx.api.fs.writeFile(target, next);
        return { ok: true, content: `Updated lines ${s}-${e} in ${target}`, meta: { path: target, before: current, after: next } };
      },
    },
    {
      name: 'write_file',
      toolset: 'core',
      description: 'Create or overwrite a file with full contents.',
      readOnly: false,
      risk: 'write',
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Target file path.' },
          content: { type: 'string', description: 'Complete file content.' },
        },
        required: ['path', 'content'],
      },
      handler: async (args, ctx) => {
        const target = resolvePath(args.path, ctx.workspaceRoot);
        if (ctx.recordCheckpoint) await ctx.recordCheckpoint(target);
        let before = '';
        try { before = String(await ctx.api.fs.readFile(target)); } catch { before = ''; }
        await ctx.api.fs.writeFile(target, String(args.content));
        return { ok: true, content: `Wrote ${target} (${String(args.content).length} bytes)`, meta: { path: target, before, after: String(args.content) } };
      },
    },
    {
      name: 'run_command',
      toolset: 'core',
      description: 'Run a NON-interactive shell command in the workspace; returns output and exit code. No stdin: always pass flags that avoid prompts (--yes, -y, explicit names).',
      readOnly: false,
      risk: 'exec',
      schema: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Shell command (non-interactive).' },
          cwd: { type: 'string', description: 'Optional working directory (default: workspace root).' },
          timeoutSec: { type: 'number', description: 'Kill after N seconds (default 120, max 900).' },
        },
        required: ['command'],
      },
      handler: async (args, ctx) => {
        const cmd = String(args.command || '').trim();
        if (!cmd) return { ok: false, content: 'Empty command.' };
        const baseShellRoot = toShellPath(ctx.workspaceRoot);
        const resolvedRaw = args.cwd
          ? resolvePath(String(args.cwd), baseShellRoot || ctx.workspaceRoot)
          : ctx.workspaceRoot;
        const cwd = toShellPath(resolvedRaw);
        if (!cwd) {
          return {
            ok: false,
            content: 'Cannot run commands here: the workspace is not a plain filesystem path (e.g. an Android SAF content:// folder). Ask the user to open a folder under Termux/app storage, or pass an absolute cwd.',
            meta: { kind: 'terminal', command: cmd, exitCode: -1, durationMs: 0 },
          };
        }
        const tasks = ctx.api.tasks;
        if (!tasks?.execute) return { ok: false, content: 'tasks API unavailable; cannot capture command output.' };
        const timeoutMs = Math.min(900, Math.max(5, Number(args.timeoutSec) || 120)) * 1000;
        const start = Date.now();
        let buf = '';
        const MAX_BUF = 400_000;
        const exec = tasks.execute(cmd, (d: string) => {
          buf += d;
          if (buf.length > MAX_BUF) buf = buf.slice(-MAX_BUF);
          ctx.onProgress?.(cleanTerminalText(d));
        }, {
          cwd,
          env: { CI: '1', npm_config_yes: 'true', npm_config_update_notifier: 'false', FORCE_COLOR: '0', TERM: 'dumb' },
          execType: ctx.api.terminalSwitch?.getDefaultBackend?.(),
        });
        let timedOut = false;
        let aborted = false;
        const timer = setTimeout(() => { timedOut = true; try { exec.terminate(); } catch { /* ignore */ } }, timeoutMs);
        const onAbort = () => { aborted = true; try { exec.terminate(); } catch { /* ignore */ } };
        ctx.signal?.addEventListener('abort', onAbort, { once: true });
        try {
          const res = await exec.result;
          const exitCode = typeof res?.exitCode === 'number' ? res.exitCode : 1;
          const clean = cleanTerminalText(buf).trim();
          const { text, truncated } = clipOutput(clean);
          const waiting = exitCode !== 0 || timedOut ? PROMPT_HINT_RE.test(clean.slice(-400)) : false;
          const notes: string[] = [];
          if (timedOut) notes.push(`Timed out after ${timeoutMs / 1000}s and was killed.`);
          if (aborted) notes.push('Aborted by user.');
          if (waiting) notes.push('The command appears to have been waiting for interactive input. Re-run with non-interactive flags.');
          if (!clean) notes.push('No output was produced. Do NOT assume success: verify results (list_dir/read_file) before reporting.');
          if (truncated) notes.push('Output truncated.');
          return {
            ok: exitCode === 0 && !timedOut && !aborted,
            content: `exit code ${exitCode}  cwd ${cwd}\n${text || '(no output)'}${notes.length ? `\n[${notes.join(' ')}]` : ''}`,
            meta: { kind: 'terminal', command: cmd, exitCode, durationMs: Date.now() - start, cwd, timedOut, truncated },
          };
        } catch (err: any) {
          return {
            ok: false,
            content: err?.message || String(err),
            meta: { kind: 'terminal', command: cmd, exitCode: 1, durationMs: Date.now() - start, cwd },
          };
        } finally {
          clearTimeout(timer);
          ctx.signal?.removeEventListener('abort', onAbort);
        }
      },
    },
    {
      name: 'diagnostics',
      toolset: 'core',
      description: 'Read current editor diagnostics (errors and warnings).',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Optional file path filter.' },
        },
      },
      handler: async (args, ctx) => {
        const list = ctx.api.languages?.getDiagnostics?.(args.path) ?? [];
        if (!Array.isArray(list) || list.length === 0) {
          return { ok: true, content: 'No diagnostics reported.' };
        }
        return {
          ok: true,
          content: list.slice(0, 50).map((d: any) => `${d.severity || 'warn'} ${d.file || ''}:${d.line || 0} ${d.message || ''}`).join('\n'),
        };
      },
    },
    {
      name: 'ask_user',
      toolset: 'core',
      description: 'Ask the user a clarifying question with optional quick choices.',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: {
          question: { type: 'string', description: 'Short question for the user.' },
          options: { type: 'array', description: 'Optional quick-pick answer choices.' },
        },
        required: ['question'],
      },
      handler: async (args, ctx) => {
        if (!ctx.askUser) return { ok: true, content: 'No interactive user prompt available.' };
        const answer = await ctx.askUser({
          id: `q_${Date.now().toString(36)}`,
          question: String(args.question),
          options: Array.isArray(args.options) ? args.options.map(String) : undefined,
        });
        return { ok: true, content: answer };
      },
    },
    {
      name: 'plan',
      toolset: 'core',
      description: 'Create or update the structured task plan/todo list shown to the user.',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Plan title.' },
          steps: { type: 'array', description: 'Array of {text, status} items.' },
        },
        required: ['steps'],
      },
      handler: async (args) => {
        const steps: TodoItem[] = (Array.isArray(args.steps) ? args.steps : []).map((s: any, idx: number) => ({
          id: s?.id || `step_${idx + 1}`,
          text: typeof s === 'string' ? s : String(s?.text || ''),
          status: s?.status === 'done' || s?.status === 'in_progress' ? s.status : 'pending',
        }));
        if (args.title) callbacks.onPlanUpdate?.(String(args.title), steps);
        else callbacks.onTodosUpdate?.(steps);
        return { ok: true, content: `Plan updated (${steps.length} steps).`, meta: { kind: 'plan', title: args.title, steps } };
      },
    },
    {
      name: 'tool_search',
      toolset: 'core',
      description: 'Discover and enable lazy toolsets (editor, git, terminal, commands, settings, extensions, web).',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: {
          enable: { type: 'string', description: 'Toolset id to activate immediately.' },
          query: { type: 'string', description: 'Optional keyword to search available toolsets.' },
        },
      },
      handler: async (args, ctx) => {
        if (args.enable && LAZY_TOOLSET_DESCRIPTIONS[args.enable]) {
          ctx.enableToolset?.(args.enable);
          const activated = tools
            .filter((t) => t.toolset === args.enable)
            .map((t) => `- ${t.name}: ${t.description}`)
            .join('\n');
          return {
            ok: true,
            content: `Enabled toolset '${args.enable}' (${LAZY_TOOLSET_DESCRIPTIONS[args.enable]}). Now available for immediate use:\n${activated}`,
          };
        }
        const q = String(args.query || '').toLowerCase();
        const matchingSets = Object.entries(LAZY_TOOLSET_DESCRIPTIONS)
          .filter(([k, v]) => !q || k.includes(q) || v.toLowerCase().includes(q))
          .map(([k, v]) => `${k} (${ctx.enabledToolsets.includes(k) ? 'enabled' : 'available'}): ${v}`);
        const matchingTools = q
          ? tools
              .filter((t) => t.toolset !== 'core' && (`${t.name} ${t.description} ${t.toolset}`).toLowerCase().includes(q))
              .map((t) => `tool ${t.name} [toolset=${t.toolset}]: ${t.description}`)
          : [];
        const lines = [...matchingSets, ...matchingTools];
        return { ok: true, content: lines.join('\n') || 'No matching toolsets. Call tool_search with enable="commands" to search all Mono Studio commands.' };
      },
    },

    // ── LAZY: EDITOR ─────────────────────────────────────────────────────────
    {
      name: 'editor_open_file',
      toolset: 'editor',
      description: 'Open a file in the Mono Studio editor.',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: { path: { type: 'string', description: 'File path to open.' } },
        required: ['path'],
      },
      handler: async (args, ctx) => {
        const target = resolvePath(args.path, ctx.workspaceRoot);
        await ctx.api.commands.executeCommand('vscode.open', target).catch(() =>
          ctx.api.window?.showTextDocument?.(target),
        );
        return { ok: true, content: `Opened ${target}` };
      },
    },
    {
      name: 'editor_active_context',
      toolset: 'editor',
      description: 'Get the currently open editor file path and selected text.',
      readOnly: true,
      risk: 'safe',
      schema: { type: 'object', properties: {} },
      handler: async (_args, ctx) => {
        const ed = ctx.api.window?.activeTextEditor;
        if (!ed) return { ok: true, content: 'No active editor.' };
        const filePath = ed.document?.uri || ed.document?.fileName || '';
        const selection = ed.selection ? ed.document?.getText?.(ed.selection) : '';
        return { ok: true, content: JSON.stringify({ filePath, selection: selection || '' }) };
      },
    },

    // ── LAZY: GIT ────────────────────────────────────────────────────────────
    {
      name: 'git_status',
      toolset: 'git',
      description: 'Inspect git repository status in the active workspace.',
      readOnly: true,
      risk: 'safe',
      schema: { type: 'object', properties: {} },
      handler: async (_args, ctx) => {
        const status = await ctx.api.git?.status?.(ctx.workspaceRoot);
        return { ok: true, content: JSON.stringify(status ?? { note: 'No git status available' }, null, 2) };
      },
    },
    {
      name: 'git_diff',
      toolset: 'git',
      description: 'Read current git diff for workspace changes.',
      readOnly: true,
      risk: 'safe',
      schema: { type: 'object', properties: { staged: { type: 'boolean' } } },
      handler: async (args, ctx) => {
        const diff = await ctx.api.git?.diff?.(ctx.workspaceRoot, { staged: Boolean(args.staged) });
        return { ok: true, content: typeof diff === 'string' ? diff : JSON.stringify(diff ?? '') };
      },
    },

    // ── LAZY: COMMANDS ───────────────────────────────────────────────────────
    {
      name: 'list_commands',
      toolset: 'commands',
      description: 'Search all registered Mono Studio commands by keyword.',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: { query: { type: 'string', description: 'Optional filter text.' } },
      },
      handler: async (args, ctx) => {
        const list = ctx.api.commands?.getCommands?.(args.query) ?? [];
        const lines = list.slice(0, 40).map((c: any) => `${c.id} — ${c.title || ''}${c.description ? ` (${c.description})` : ''}`);
        return { ok: true, content: lines.join('\n') || 'No matching commands.' };
      },
    },
    {
      name: 'run_command_by_id',
      toolset: 'commands',
      description: 'Execute a registered Mono Studio command by its command ID (e.g. mscode.browser.open).',
      readOnly: false,
      risk: 'exec',
      schema: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Command ID to execute.' },
          args: { type: 'array', description: 'Optional arguments.' },
        },
        required: ['id'],
      },
      handler: async (args, ctx) => {
        const result = await ctx.api.commands.executeCommand(args.id, ...(Array.isArray(args.args) ? args.args : []));
        return { ok: true, content: result === undefined ? `Executed ${args.id}` : JSON.stringify(result) };
      },
    },

    // ── LAZY: SETTINGS ───────────────────────────────────────────────────────
    {
      name: 'get_setting',
      toolset: 'settings',
      description: 'Read a Mono Studio setting value by key.',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: { key: { type: 'string', description: 'Full setting key.' } },
        required: ['key'],
      },
      handler: async (args, ctx) => {
        const val = ctx.api.workspace?.getConfiguration?.()?.get?.(args.key);
        return { ok: true, content: JSON.stringify({ key: args.key, value: val }) };
      },
    },
    {
      name: 'set_setting',
      toolset: 'settings',
      description: 'Update a Mono Studio setting value.',
      readOnly: false,
      risk: 'write',
      schema: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'Full setting key.' },
          value: { description: 'New setting value.' },
        },
        required: ['key', 'value'],
      },
      handler: async (args, ctx) => {
        await ctx.api.workspace?.getConfiguration?.()?.update?.(args.key, args.value);
        return { ok: true, content: `Updated ${args.key}` };
      },
    },

    // ── LAZY: EXTENSIONS ─────────────────────────────────────────────────────
    {
      name: 'list_extensions',
      toolset: 'extensions',
      description: 'List installed Mono Studio extensions and active status.',
      readOnly: true,
      risk: 'safe',
      schema: { type: 'object', properties: {} },
      handler: async (_args, ctx) => {
        const exts = ctx.api.extensions?.all?.() ?? [];
        return {
          ok: true,
          content: exts.map((e: any) => `${e.id} v${e.version} (${e.isActive ? 'active' : 'lazy'})`).join('\n') || 'None',
        };
      },
    },

    // ── LAZY: WEB (Tavily key pool + fetch) ──────────────────────────────────
    {
      name: 'web_search',
      toolset: 'web',
      description: 'Search the live web using the configured Tavily key pool.',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query.' },
          depth: { type: 'string', enum: ['basic', 'advanced'], description: 'Search depth.' },
          maxResults: { type: 'number', description: 'Result count (1-10).' },
        },
        required: ['query'],
      },
      handler: async (args, ctx) => {
        if (ctx.settings['mono-ai.web.enabled'] === false) {
          return { ok: false, content: 'Web search is disabled in settings (mono-ai.web.enabled).' };
        }
        if (callbacks.getTavilyKeys) {
          defaultTavilyPool.setKeys(callbacks.getTavilyKeys());
        }
        const res = await defaultTavilyPool.search(String(args.query), {
          depth: args.depth || ctx.settings['mono-ai.web.tavily.depth'] || 'basic',
          maxResults: Number(args.maxResults || ctx.settings['mono-ai.web.maxResults'] || 5),
          cacheTtlMin: Number(ctx.settings['mono-ai.web.cacheTtlMin'] ?? 60),
          proxyUrl: ctx.settings['mono-ai.web.tavily.proxyUrl'],
          usePool: ctx.settings['mono-ai.web.tavily.usePool'] !== false,
          signal: ctx.signal,
        });
        if (!res.ok) return { ok: false, content: res.error || 'Web search failed.' };
        const formatted = res.results.map((r, i) => `${i + 1}. ${r.title} (${r.domain})\n   ${r.url}\n   ${r.snippet}`).join('\n');
        return {
          ok: true,
          content: formatted || 'No web results.',
          meta: { kind: 'web', query: res.query, results: res.results, source: res.source },
        };
      },
    },
    {
      name: 'web_fetch',
      toolset: 'web',
      description: 'Fetch a web page as clean readable text or raw output.',
      readOnly: true,
      risk: 'safe',
      schema: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'HTTP/HTTPS URL to fetch.' },
          mode: { type: 'string', enum: ['text', 'markdown', 'raw'], description: 'Extraction mode.' },
        },
        required: ['url'],
      },
      handler: async (args, ctx) => {
        if (ctx.settings['mono-ai.web.enabled'] === false) {
          return { ok: false, content: 'Web fetch is disabled in settings (mono-ai.web.enabled).' };
        }
        const res = await safeWebFetch(String(args.url), {
          mode: args.mode || 'text',
          maxBytes: Number(ctx.settings['mono-ai.web.fetch.maxBytes'] || 1_048_576),
          allowDomains: Array.isArray(ctx.settings['mono-ai.web.domains.allow']) ? ctx.settings['mono-ai.web.domains.allow'] : [],
          denyDomains: Array.isArray(ctx.settings['mono-ai.web.domains.deny']) ? ctx.settings['mono-ai.web.domains.deny'] : [],
          signal: ctx.signal,
        });
        return { ok: res.ok, content: res.content, meta: { kind: 'web_fetch', url: res.url, status: res.status } };
      },
    },
  ];

  return tools;
}

export function selectActiveTools(
  allTools: ToolDefinition[],
  mode: 'ask' | 'plan' | 'agent',
  enabledToolsets: string[],
  lazyTools = true,
): ToolDefinition[] {
  return allTools.filter((t) => {
    if (mode === 'ask' && !t.readOnly) return false;
    if (mode === 'plan' && !t.readOnly && t.name !== 'plan') return false;
    if (t.toolset === 'core') return true;
    if (!lazyTools) return true;
    return enabledToolsets.includes(t.toolset);
  });
}
