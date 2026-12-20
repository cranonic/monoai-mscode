// Standalone external extension entry for Mono AI (`mono.ai`).
// Registers sidebar panel, commands, public AI API v0 (commands), and v1 typed exports.

import * as mscodeModule from '@mscode/api';
import { MONO_AI_EXT_ID } from './manifest';
import { useMonoAiStore } from './store';
import { MonoAiPublicApiService } from './api/publicApi';
import { MonoAiChatView } from './ui/ChatView';
import { ensureMonoAiStyles, removeMonoAiStyles } from './ui/ensureStyles';

let publicApi: MonoAiPublicApiService | null = null;

function resolveMscodeApi(apiArg?: any): any {
  if (apiArg && typeof apiArg === 'object' && ('window' in apiArg || 'commands' in apiArg || 'ui' in apiArg)) {
    return apiArg;
  }
  const mod = mscodeModule as Record<string, any> | undefined;
  return mod?.mscode ?? mod?.default ?? mod;
}

export function activate(context: any, injectedApi?: any) {
  const api = resolveMscodeApi(injectedApi);
  ensureMonoAiStyles();

  const store = useMonoAiStore.getState();
  store.bindApi(api);

  publicApi = new MonoAiPublicApiService({
    getSettings: () => useMonoAiStore.getState().getSettings(),
    getApiKey: async (provider) => useMonoAiStore.getState().getApiKey(provider),
    requestPermission: async (callerId, purpose) => {
      const picked = await api.window?.showQuickPick?.(
        [
          { id: 'allow', label: `Allow '${callerId}' to use Mono AI`, description: purpose },
          { id: 'deny', label: `Deny '${callerId}'`, description: 'Block API access for this extension' },
        ],
        { placeHolder: `Allow extension "${callerId}" to call Mono AI (${purpose})?` },
      );
      return picked?.id === 'allow' ? 'allow' : 'deny';
    },
  });

  const panelDisp = api.window.sidebar.registerPanel({
    activityBarId: MONO_AI_EXT_ID,
    header: { title: 'Mono AI' },
    hideHeader: true,
    sections: [
      {
        id: 'chat',
        title: '',
        fillHeight: true,
        permanent: true,
        showGuideLine: false,
        scrollBody: false,
        content: MonoAiChatView,
      },
    ],
  });
  api.window.sidebar.setHeaderVisible?.(MONO_AI_EXT_ID, false);
  if (panelDisp && Array.isArray(context?.subscriptions)) {
    context.subscriptions.push(panelDisp);
  }

  // Register extension deep-link handler for OpenRouter OAuth PKCE callback
  if (typeof api.window?.registerUriHandler === 'function') {
    const uriDisp = api.window.registerUriHandler({
      handleUri: (uri: { path?: string; query?: string; raw?: string }) => {
        if (!uri.path || uri.path === '/' || uri.path.startsWith('/openrouter')) {
          return useMonoAiStore.getState().handleOpenRouterCallbackUri(uri);
        }
      },
    });
    if (uriDisp && Array.isArray(context?.subscriptions)) {
      context.subscriptions.push(uriDisp);
    }
  }

  if (typeof api.env?.onDidFinishExternalBrowser === 'function') {
    const browserDisp = api.env.onDidFinishExternalBrowser(() => {
      useMonoAiStore.getState().onExternalBrowserFinished();
    });
    if (browserDisp && Array.isArray(context?.subscriptions)) {
      context.subscriptions.push(browserDisp);
    }
  }

  const openView = () => {
    const loc = api.window.sidebar.getLocation?.(MONO_AI_EXT_ID, 'left') || 'left';
    api.window.sidebar.setLocation?.(MONO_AI_EXT_ID, loc, true);
  };

  const cmd = (id: string, handler: (...args: any[]) => any, meta?: any) => {
    const d = api.commands.registerCommand(id, handler, meta);
    if (d && Array.isArray(context?.subscriptions)) {
      context.subscriptions.push(d);
    }
  };

  cmd('monoAi.open', openView);
  cmd('monoAi.focus', openView);
  cmd('monoAi.newChat', () => {
    useMonoAiStore.getState().newSession();
    openView();
  });
  cmd('monoAi.moveToLeft', () => api.window.sidebar.setLocation?.(MONO_AI_EXT_ID, 'left', true));
  cmd('monoAi.moveToRight', () => api.window.sidebar.setLocation?.(MONO_AI_EXT_ID, 'right', true));
  cmd('monoAi.stop', () => useMonoAiStore.getState().stop());
  cmd('monoAi.compact', () => useMonoAiStore.getState().compactActive());
  cmd('monoAi.exportChat', () => useMonoAiStore.getState().exportActive('md'));
  cmd('monoAi.openSettings', () => api.commands.executeCommand('workbench.action.openSettings', 'mono-ai'));
  cmd('monoAi.addKey', () => { useMonoAiStore.getState().setShowKeyModal(true); openView(); });
  cmd('monoAi.connectOpenRouter', () => { openView(); void useMonoAiStore.getState().startOpenRouterOAuth('scheme'); });
  cmd('monoAi.about', () => {
    useMonoAiStore.getState().setShowAbout(true);
    openView();
  });
  cmd('monoAi.clearHistory', () => useMonoAiStore.getState().clearHistory());
  cmd('monoAi.selectMode', (m?: 'ask' | 'plan' | 'agent') => {
    if (m) useMonoAiStore.getState().setMode(m);
    openView();
  });
  cmd('monoAi.selectModel', (id?: string) => {
    if (id) useMonoAiStore.getState().setSelectedModelId(id);
    openView();
  });
  cmd('monoAi.explainSelection', () => {
    const ed = api.window?.activeTextEditor;
    const sel = ed?.selection ? ed.document?.getText?.(ed.selection) : '';
    openView();
    void useMonoAiStore
      .getState()
      .sendMessage(sel ? `Explain this selection:\n\`\`\`\n${sel}\n\`\`\`` : 'Explain the active file.');
  });
  cmd('monoAi.fixDiagnostics', () => {
    openView();
    void useMonoAiStore.getState().sendMessage('Inspect current diagnostics and fix any errors.');
  });
  cmd('monoAi.generateCommit', () => {
    openView();
    void useMonoAiStore.getState().sendMessage('Inspect git diff and suggest a concise commit message.');
  });

  // Public API v0 (commands returning Promises)
  cmd('monoAi.api.complete', (req: any) => publicApi!.complete(req));
  cmd('monoAi.api.structured', (req: any) => publicApi!.structured(req));
  cmd('monoAi.api.chat', (req: any) => publicApi!.complete(req));
  cmd('monoAi.api.listModels', () => publicApi!.models.list());
  cmd('monoAi.api.usage', (purpose?: string) => publicApi!.usage.get(purpose));

  // Public API v1 (typed extension exports on extensions.getExtension('mono.ai').exports)
  return {
    isAvailable: () => publicApi!.isAvailable(),
    onDidChangeAvailability: (h: (a: boolean) => void) => publicApi!.onDidChangeAvailability(h),
    complete: (req: any) => publicApi!.complete(req),
    structured: (req: any) => publicApi!.structured(req),
    chat: (req: any) => publicApi!.complete(req),
    models: publicApi!.models,
    usage: publicApi!.usage,
  };
}

export function deactivate(): void {
  useMonoAiStore.getState().stop();
  publicApi = null;
  removeMonoAiStyles();
}
