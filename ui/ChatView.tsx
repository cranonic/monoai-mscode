// Full Mono AI ChatView shell with fixed header & composer, branching message tree (< 1/2 >),
// user message Copy/Edit + assistant timestamp/Copy/Regenerate footers, Explorer-style `/` & `@`
// suggestion palette, header overflow menu (max 2 visible buttons), smart scroll memory,
// and strict single-provider isolation.

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getSavedSessionScroll, setSavedSessionScroll, useMonoAiStore } from '../store';
import { getProviderDef, isProviderLocal } from '../providers/registry';
import { defaultCheckpointManager } from '../checkpoints/checkpointStore';
import { getActiveBranch } from '../session/messageTree';
import { LAZY_TOOLSET_DESCRIPTIONS } from '../tools/toolRegistry';
import { MONO_AI_EXT_ID } from '../manifest';
import type { AgentMode, ModelSpec, NeutralMessage, ToolCallPart, ToolResultPart } from '../types';
import { AiIcon } from './icons';
import { AboutModal } from './AboutModal';
import { OnboardingCard } from './OnboardingCard';
import { ProvidersOverlay } from './ProvidersOverlay';
import { ModelPickerOverlay } from './ModelPickerOverlay';
import {
  SLASH_COMMANDS,
  SlashSuggestPopup,
  getMentionSuggestions,
  getMentionToken,
  getSlashSuggestions,
  type ComposerSuggestion,
} from './SlashSuggestPopup';
import { ensureMonoAiStyles } from './ensureStyles';
import { BORDER, S } from './inlineStyles';
import {
  ApprovalCard,
  DiffCard,
  MarkdownText,
  PlanCard,
  QuestionCard,
  ThinkingRow,
  ToolRow,
} from './MessageRows';

const STARTER_PROMPTS = [
  'Explain this workspace structure',
  'Search for bugs or TODOs in the project',
  'Run tests and fix any failures',
  'Open Mono Browser to preview the app',
];

function formatMessageTimestamp(ts?: number): string {
  if (!ts || !Number.isFinite(ts)) return '';
  try {
    const d = new Date(ts);
    const datePart = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    const timePart = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return `${datePart}, ${timePart}`;
  } catch {
    return '';
  }
}

export const MonoAiChatView: React.FC = () => {
  const {
    apiRef,
    sessions,
    activeSessionId,
    mode,
    activeProviderId,
    selectedModelId,
    enabledToolsets,
    isRunning,
    streamingText,
    streamingThinking,
    streamingSteps,
    pendingApproval,
    pendingQuestion,
    lastError,
    lastErrorAuthProvider,
    termsAcceptedVersion,
    showAbout,
    showHistory,
    showKeyModal,
    editingMessageId,
    providersFilter,
    keys,
    providerBaseUrlOverrides,
    providerStatus,
    authPhase,
    authError,
    authToast,
    liveOpenRouterModels,
    catalogLoading,
    catalogLastUpdated,
    pinnedModelIds,
    steeringQueue,
    followupQueue,
    setShowAbout,
    setShowHistory,
    setShowKeyModal,
    setProvidersFilter,
    setMode,
    setSelectedModelId,
    setActiveProviderId,
    setProviderBaseUrlOverride,
    toggleToolset,
    setApiKey,
    setTavilyKeysText,
    disconnectProvider,
    testProvider,
    startOpenRouterOAuth,
    submitManualOpenRouterCode,
    cancelOpenRouterAuth,
    openPasteCodeFallback,
    clearAuthToast,
    refreshOpenRouterCatalog,
    togglePinnedModel,
    acceptTerms,
    newSession,
    selectSession,
    deleteSession,
    clearHistory,
    compactActive,
    exportActive,
    sendMessage,
    startEditingMessage,
    cancelEditingMessage,
    switchBranch,
    regenerateFrom,
    stop,
    resolveApproval,
    resolveQuestion,
    approvePlanAndStart,
    undoCheckpointFile,
    keepCheckpointFile,
    restoreCheckpoint,
    getSettings,
    getCatalog,
  } = useMonoAiStore();

  const [draft, setDraft] = useState('');
  const [showToolsPicker, setShowToolsPicker] = useState(false);
  const [showModelPicker, setShowModelPicker] = useState(false);
  const [showOverflowMenu, setShowOverflowMenu] = useState(false);
  const [showHelpBanner, setShowHelpBanner] = useState(false);
  const [historyQuery, setHistoryQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [suggestIndex, setSuggestIndex] = useState(0);
  const [suggestDismissed, setSuggestDismissed] = useState(false);
  const [workspaceFiles, setWorkspaceFiles] = useState<Array<{ name: string; path: string; isDirectory: boolean }>>([]);
  const [showJumpBottom, setShowJumpBottom] = useState(false);
  const [dockSide, setDockSide] = useState<'left' | 'right'>(() =>
    apiRef?.window?.sidebar?.getLocation?.(MONO_AI_EXT_ID, 'left') || 'left',
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const composerBoxRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const overflowRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const filesLoadedRootRef = useRef<string>('');
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const session = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? sessions[0]!,
    [sessions, activeSessionId],
  );
  const settings = getSettings();
  const catalog = useMemo(
    () => getCatalog(),
    [settings['mono-ai.customModels'], liveOpenRouterModels],
  );
  const checkpoints = defaultCheckpointManager.listForSession(session.id);

  const { activeMessages, branchInfoById } = useMemo(
    () => getActiveBranch(session.messages, session.activeChildByParent),
    [session.messages, session.activeChildByParent],
  );

  const uiComponents = apiRef?.ui?.components || {};
  const MsSelect = uiComponents.Select;
  const MsInputBox = uiComponents.InputBox;

  const modeOptions = useMemo(
    () => [
      { value: 'agent', label: 'Agent' },
      { value: 'plan', label: 'Plan' },
      { value: 'ask', label: 'Ask' },
    ],
    [],
  );

  // Strict single-provider resolution: never fall back to openrouter/auto when another provider is active
  const activeProvider = useMemo(() => getProviderDef(activeProviderId), [activeProviderId]);
  const activeModel: ModelSpec = useMemo(() => {
    const exact = catalog.find(
      (m) => m.id === selectedModelId && String(m.provider) === String(activeProviderId),
    );
    if (exact) return exact;
    const sameProvider = catalog.find((m) => String(m.provider) === String(activeProviderId));
    if (sameProvider) return sameProvider;
    return {
      id: selectedModelId || `${activeProviderId}/default`,
      label: selectedModelId || activeProvider?.label || activeProviderId,
      provider: activeProviderId as any,
      contextWindow: 128000,
      priceInPerM: 0,
      priceOutPerM: 0,
      tools: true,
      vision: false,
      reasoning: false,
    };
  }, [catalog, selectedModelId, activeProviderId, activeProvider]);

  // Changed files summary across checkpoints for sticky ChangedFilesBar
  const changedFiles = useMemo(() => {
    const out: Array<{ cpId: string; snap: any }> = [];
    for (const cp of checkpoints) {
      for (const snap of Object.values(cp.files)) {
        if (!snap.undone && snap.after !== undefined) out.push({ cpId: cp.id, snap });
      }
    }
    return out;
  }, [checkpoints, session.updatedAt, session.messages.length, streamingSteps.length]);

  // Tool result lookup map across all branches
  const toolResultById = useMemo(() => {
    const m = new Map<string, ToolResultPart>();
    for (const msg of session.messages) {
      if (msg.role === 'tool') {
        for (const p of msg.parts) {
          if (p.type === 'toolResult') m.set(p.id, p);
        }
      }
    }
    return m;
  }, [session.messages]);

  useEffect(() => {
    ensureMonoAiStyles();
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Close header overflow menu on outside pointerdown or Escape
  useEffect(() => {
    if (!showOverflowMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
        setShowOverflowMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowOverflowMenu(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [showOverflowMenu]);

  // Smart scroll memory across Activity Bar switches & session changes
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const saved = getSavedSessionScroll(session.id);
    if (saved.atBottom) {
      el.scrollTop = el.scrollHeight;
      atBottomRef.current = true;
      setShowJumpBottom(false);
    } else {
      el.scrollTop = saved.top;
      const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
      const nearBottom = dist < 48;
      atBottomRef.current = nearBottom;
      setShowJumpBottom(!nearBottom);
    }
  }, [session.id]);

  // Keep pinned to bottom during streaming/new messages ONLY when user was already at bottom
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (atBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      setSavedSessionScroll(session.id, el.scrollTop, true);
      setShowJumpBottom(false);
    } else {
      setShowJumpBottom(true);
    }
  }, [activeMessages.length, streamingText, streamingSteps.length, session.id]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = dist < 48;
    atBottomRef.current = nearBottom;
    setShowJumpBottom(!nearBottom);
    setSavedSessionScroll(session.id, el.scrollTop, nearBottom);
  }, [session.id]);

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    atBottomRef.current = true;
    setShowJumpBottom(false);
    setSavedSessionScroll(session.id, el.scrollTop, true);
  }, [session.id]);

  // Lazy load shallow workspace entries for `@file` mentions
  const mentionToken = useMemo(() => getMentionToken(draft), [draft]);
  useEffect(() => {
    if (!mentionToken || !apiRef?.fs?.readDir) return;
    const root = apiRef?.workspace?.workspaceFolders?.[0]?.uri || apiRef?.workspace?.workspacePath || '';
    if (!root || filesLoadedRootRef.current === root) return;
    filesLoadedRootRef.current = root;
    void Promise.resolve(apiRef.fs.readDir(root))
      .then((entries: any[]) => {
        if (!Array.isArray(entries)) return;
        const normalized = entries
          .filter((e) => e && e.name && !String(e.name).startsWith('.git'))
          .slice(0, 60)
          .map((e) => ({
            name: String(e.name),
            path: String(e.path || e.uri || e.name),
            isDirectory: Boolean(e.isDirectory || e.type === 'directory' || e.type === 2),
          }));
        setWorkspaceFiles(normalized);
      })
      .catch(() => {
        filesLoadedRootRef.current = '';
      });
  }, [mentionToken, apiRef]);

  const slashSuggestions = useMemo(
    () => (draft.startsWith('/') ? getSlashSuggestions(draft) : []),
    [draft],
  );
  const mentionSuggestions = useMemo(
    () => (!draft.startsWith('/') && mentionToken ? getMentionSuggestions(mentionToken.query, workspaceFiles) : []),
    [draft, mentionToken, workspaceFiles],
  );
  const activeSuggestions = slashSuggestions.length > 0 ? slashSuggestions : mentionSuggestions;
  const isSuggestOpen = !suggestDismissed && activeSuggestions.length > 0;
  const suggestMode: 'slash' | 'mention' = slashSuggestions.length > 0 ? 'slash' : 'mention';

  useEffect(() => {
    setSuggestIndex(0);
    setSuggestDismissed(false);
  }, [draft]);

  const copyTextWithFeedback = (id: string, text: string) => {
    if (!text) return;
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
  };

  const handleToggleDock = () => {
    const next: 'left' | 'right' = dockSide === 'left' ? 'right' : 'left';
    setDockSide(next);
    apiRef?.window?.sidebar?.setLocation?.(MONO_AI_EXT_ID, next, true);
  };

  const executeSlashCommand = (clean: string): boolean => {
    if (clean === '/new' || clean === '/clear') {
      newSession();
      return true;
    }
    if (clean === '/compact') {
      compactActive();
      return true;
    }
    if (clean === '/browser') {
      void apiRef?.commands?.executeCommand?.('mscode.browser.open');
      return true;
    }
    if (clean === '/history') {
      setShowHistory(true);
      return true;
    }
    if (clean === '/tools') {
      setShowToolsPicker((v) => !v);
      return true;
    }
    if (clean === '/export') {
      const md = exportActive('md');
      void navigator.clipboard?.writeText(md);
      apiRef?.window?.showInformationMessage?.('Chat copied as Markdown');
      return true;
    }
    if (clean === '/settings') {
      void apiRef?.commands?.executeCommand?.('workbench.action.openSettings', 'mono-ai');
      return true;
    }
    if (clean === '/about') {
      setShowAbout(true);
      return true;
    }
    if (clean === '/help') {
      setShowHelpBanner((v) => !v);
      return true;
    }
    if (clean === '/keys' || clean === '/key' || clean === '/providers') {
      setShowKeyModal(true, 'connected');
      return true;
    }
    if (clean === '/models' || clean === '/model') {
      setShowModelPicker(true);
      return true;
    }
    if (clean.startsWith('/mode ')) {
      const m = clean.slice(6).trim().toLowerCase() as AgentMode;
      if (m === 'ask' || m === 'plan' || m === 'agent') setMode(m);
      return true;
    }
    return false;
  };

  const handleSubmit = (steer = false) => {
    const clean = draft.trim();
    if (!clean) return;

    if (!editingMessageId && executeSlashCommand(clean)) {
      setDraft('');
      setSuggestDismissed(false);
      return;
    }

    const editId = editingMessageId ?? undefined;
    setDraft('');
    setSuggestDismissed(false);
    atBottomRef.current = true;
    void sendMessage(clean, { steer, editMessageId: editId });
  };

  const handleAcceptSuggestion = (item: ComposerSuggestion, runNow: boolean) => {
    if (suggestMode === 'slash') {
      if (runNow && item.executeImmediately) {
        setDraft('');
        setSuggestDismissed(false);
        executeSlashCommand(item.insertText);
        textareaRef.current?.focus();
        return;
      }
      setDraft(item.insertText);
      setSuggestDismissed(true);
      textareaRef.current?.focus();
      return;
    }

    if (mentionToken) {
      const next = `${draft.slice(0, mentionToken.start)}${item.insertText}`;
      setDraft(next);
      setSuggestDismissed(true);
      textareaRef.current?.focus();
    }
  };

  const handleStartEdit = (msgId: string, text: string) => {
    startEditingMessage(msgId);
    setDraft(text);
    setSuggestDismissed(true);
    setTimeout(() => {
      const ta = textareaRef.current;
      if (ta) {
        ta.focus();
        ta.setSelectionRange(text.length, text.length);
      }
    }, 0);
  };

  const handleCancelEdit = () => {
    cancelEditingMessage();
    setDraft('');
  };

  const totalTokens = (session.usage.inputTokens || 0) + (session.usage.outputTokens || 0);
  const ctxPct = Math.min(100, Math.round((totalTokens / Math.max(1, activeModel.contextWindow)) * 100));
  const activeProvKey =
    keys[String(activeModel.provider)] ||
    (activeModel.provider === 'custom' ? keys['openai-compat'] : '') ||
    '';
  const needsKey = !isProviderLocal(String(activeModel.provider)) && !activeProvKey;
  const showOnboarding = !isRunning && activeMessages.length === 0 && (authPhase !== 'idle' || needsKey);
  const densityClass = settings['mono-ai.density'] === 'comfortable' ? 'density-comfortable' : '';

  const handleSelectModel = (model: ModelSpec) => {
    if (String(model.provider) !== activeProviderId) {
      setActiveProviderId(String(model.provider));
    }
    setSelectedModelId(model.id);
    setShowModelPicker(false);
  };

  const filteredSessions = sessions.filter(
    (s) => !historyQuery.trim() || s.title.toLowerCase().includes(historyQuery.trim().toLowerCase()),
  );

  const renderBranchNav = (msgId: string) => {
    const info = branchInfoById.get(msgId);
    if (!info || info.total <= 1) return null;
    return (
      <span className="mono-ai-branch-nav" style={S.branchNav} aria-label="Message branch navigation">
        <button
          type="button"
          className="mono-ai-branch-btn"
          style={S.branchBtn}
          disabled={info.index <= 0}
          aria-label="Previous version"
          onClick={() => switchBranch(info.parentKey, -1)}
        >
          <AiIcon.chevronLeft size={10} />
        </button>
        <span>{info.index + 1}/{info.total}</span>
        <button
          type="button"
          className="mono-ai-branch-btn"
          style={S.branchBtn}
          disabled={info.index >= info.total - 1}
          aria-label="Next version"
          onClick={() => switchBranch(info.parentKey, 1)}
        >
          <AiIcon.chevronRight size={10} />
        </button>
      </span>
    );
  };

  const renderMessage = (msg: NeutralMessage) => {
    if (msg.role === 'tool') return null; // rendered inline on the assistant rail

    if (msg.role === 'user') {
      const text = msg.parts.filter((p) => p.type === 'text').map((p) => (p as any).text).join('\n');
      const cpId = msg.meta.checkpointId;
      const cp = cpId ? defaultCheckpointManager.get(cpId) : undefined;
      const hasEdits = cp && Object.keys(cp.files).length > 0;
      const isCopied = copiedId === msg.id;

      return (
        <div key={msg.id} className="mono-ai-user-turn">
          <div className="mono-ai-user-msg" style={S.userMsg}>
            <div>{text}</div>
          </div>
          <div className="mono-ai-msg-actions user" style={S.msgActions}>
            {renderBranchNav(msg.id)}
            <button
              type="button"
              className="mono-ai-msg-action-btn"
              style={S.msgActionBtn}
              title="Copy message"
              onClick={() => copyTextWithFeedback(msg.id, text)}
            >
              {isCopied ? <AiIcon.check size={11} /> : <AiIcon.copy size={11} />}
              <span>{isCopied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              className="mono-ai-msg-action-btn"
              style={S.msgActionBtn}
              title="Edit message and branch"
              disabled={isRunning}
              onClick={() => handleStartEdit(msg.id, text)}
            >
              <AiIcon.edit size={11} />
              <span>Edit</span>
            </button>
            {hasEdits && (
              <button
                type="button"
                className="mono-ai-msg-action-btn"
                style={S.msgActionBtn}
                title={`Restore ${Object.keys(cp!.files).length} file(s)`}
                onClick={() => void restoreCheckpoint(cpId!)}
              >
                <AiIcon.undo size={11} />
                <span>Restore ({Object.keys(cp!.files).length})</span>
              </button>
            )}
            {msg.meta.edited && (
              <span className="mono-ai-msg-timestamp" style={{ opacity: 0.68 }}>edited</span>
            )}
          </div>
        </div>
      );
    }

    // Assistant turn rendered on vertical rail
    const thinkingPart = msg.parts.find((p) => p.type === 'thinking') as any;
    const toolCalls = msg.parts.filter((p) => p.type === 'toolCall') as ToolCallPart[];
    const answerText = msg.parts.filter((p) => p.type === 'text').map((p) => (p as any).text).join('');
    const hasRail = Boolean((thinkingPart?.text && settings['mono-ai.showThinking'] !== false) || toolCalls.length > 0);
    const tsLabel = formatMessageTimestamp(msg.meta.ts);
    const isCopied = copiedId === msg.id;

    return (
      <div key={msg.id} className="mono-ai-assistant-turn">
        {hasRail && (
          <div className="mono-ai-rail" style={S.rail}>
            {thinkingPart?.text && settings['mono-ai.showThinking'] !== false && (
              <ThinkingRow text={thinkingPart.text} durationMs={thinkingPart.durationMs} />
            )}
            {toolCalls.map((tc) => (
              <ToolRow key={tc.id} call={tc} result={toolResultById.get(tc.id)} />
            ))}
          </div>
        )}
        {answerText && <MarkdownText text={answerText} />}
        {(answerText || tsLabel) && (
          <div className="mono-ai-msg-actions assistant" style={{ ...S.msgActions, justifyContent: 'space-between' }}>
            <span className="mono-ai-msg-timestamp">{tsLabel}</span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              {renderBranchNav(msg.id)}
              {answerText && (
                <button
                  type="button"
                  className="mono-ai-msg-action-btn"
                  style={S.msgActionBtn}
                  title="Copy response"
                  onClick={() => copyTextWithFeedback(msg.id, answerText)}
                >
                  {isCopied ? <AiIcon.check size={11} /> : <AiIcon.copy size={11} />}
                  <span>{isCopied ? 'Copied' : 'Copy'}</span>
                </button>
              )}
              <button
                type="button"
                className="mono-ai-msg-action-btn"
                style={S.msgActionBtn}
                title="Regenerate response (new branch)"
                disabled={isRunning}
                onClick={() => void regenerateFrom(msg.id)}
              >
                <AiIcon.refresh size={11} />
                <span>Retry</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={`mono-ai-root ${densityClass}`} style={S.root}>
      {/* Fixed Header (max 2 primary actions + overflow menu) */}
      <div className="mono-ai-header" style={S.header}>
        <div className="mono-ai-header-title" style={S.headerTitle}>
          <AiIcon.sparkle size={13} />
          <span>Mono AI</span>
          {settings['mono-ai.showUsage'] !== false && (
            <span style={{ fontSize: '10px', color: 'var(--ms-text-faded, #858585)', fontWeight: 400 }}>
              {ctxPct}% · ${(session.usage.estimatedCostUsd ?? 0).toFixed(3)}
            </span>
          )}
        </div>
        <div className="mono-ai-header-actions" style={S.headerActions}>
          <button type="button" className="mono-ai-icon-btn" style={S.iconBtn} title="New Chat" onClick={newSession}>
            <AiIcon.plus size={14} />
          </button>
          <button
            type="button"
            className="mono-ai-icon-btn"
            style={S.iconBtn}
            title="History"
            onClick={() => {
              setShowOverflowMenu(false);
              setShowHistory(!showHistory);
            }}
          >
            <AiIcon.history size={13} />
          </button>
          <div ref={overflowRef} className="mono-ai-overflow-anchor" style={S.overflowAnchor}>
            <button
              type="button"
              className="mono-ai-icon-btn"
              style={S.iconBtn}
              title="More Actions"
              aria-label="More Actions"
              aria-haspopup="menu"
              aria-expanded={showOverflowMenu}
              onClick={() => setShowOverflowMenu((v) => !v)}
            >
              <AiIcon.ellipsis size={14} />
            </button>
            {showOverflowMenu && (
              <div className="mono-ai-overflow-menu" style={S.overflowMenu} role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="mono-ai-overflow-item"
                  style={S.overflowItem}
                  onClick={() => {
                    setShowOverflowMenu(false);
                    setShowKeyModal(true, 'connected');
                  }}
                >
                  <AiIcon.key size={13} />
                  <span>Providers &amp; API Keys</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="mono-ai-overflow-item"
                  style={S.overflowItem}
                  onClick={() => {
                    setShowOverflowMenu(false);
                    handleToggleDock();
                  }}
                >
                  {dockSide === 'left' ? <AiIcon.dockRight size={13} /> : <AiIcon.dockLeft size={13} />}
                  <span>{dockSide === 'left' ? 'Move to Right Sidebar' : 'Move to Left Sidebar'}</span>
                </button>
                <div className="mono-ai-overflow-divider" style={S.overflowDivider} />
                <button
                  type="button"
                  role="menuitem"
                  className="mono-ai-overflow-item"
                  style={S.overflowItem}
                  onClick={() => {
                    setShowOverflowMenu(false);
                    compactActive();
                  }}
                >
                  <AiIcon.listTodo size={13} />
                  <span>Compact Chat</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="mono-ai-overflow-item"
                  style={S.overflowItem}
                  onClick={() => {
                    setShowOverflowMenu(false);
                    const md = exportActive('md');
                    void navigator.clipboard?.writeText(md);
                    apiRef?.window?.showInformationMessage?.('Chat copied as Markdown');
                  }}
                >
                  <AiIcon.copy size={13} />
                  <span>Export Markdown</span>
                </button>
                <div className="mono-ai-overflow-divider" style={S.overflowDivider} />
                <button
                  type="button"
                  role="menuitem"
                  className="mono-ai-overflow-item"
                  style={S.overflowItem}
                  onClick={() => {
                    setShowOverflowMenu(false);
                    setShowAbout(true);
                  }}
                >
                  <AiIcon.info size={13} />
                  <span>About &amp; Terms</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="mono-ai-overflow-item"
                  style={S.overflowItem}
                  onClick={() => {
                    setShowOverflowMenu(false);
                    void apiRef?.commands?.executeCommand?.('workbench.action.openSettings', 'mono-ai');
                  }}
                >
                  <AiIcon.settings size={13} />
                  <span>Mono AI Settings</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Transient Auth Toast */}
      {authToast && (
        <div className="mono-ai-toast" style={S.toast} role="status">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <span className="mono-ai-dot ok" style={{ ...S.dot, background: '#3fb950' }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{authToast}</span>
          </span>
          <button type="button" className="mono-ai-icon-btn" aria-label="Dismiss" onClick={clearAuthToast} style={{ ...S.iconBtn, width: '20px', height: '20px' }}>
            <AiIcon.x size={11} />
          </button>
        </div>
      )}

      {/* Scrollable Messages Stage */}
      <div className="mono-ai-messages-stage" style={S.messagesStage}>
        <div
          ref={scrollRef}
          className="mono-ai-messages"
          style={S.messages}
          onScroll={handleScroll}
        >
          {activeMessages.length === 0 && !isRunning ? (
            showOnboarding ? (
              <OnboardingCard
                activeProvider={activeProvider}
                activeModelLabel={activeModel.label}
                authPhase={authPhase}
                authError={authError}
                showFreeModels={settings['mono-ai.onboarding.showFreeModels'] !== false}
                uiComponents={uiComponents}
                onContinueOpenRouter={() => void startOpenRouterOAuth()}
                onPasteCodeFallback={openPasteCodeFallback}
                onSubmitManualCode={(code) => void submitManualOpenRouterCode(code)}
                onCancelAuth={cancelOpenRouterAuth}
                onSaveProviderKey={(providerId, keyVal) => {
                  setApiKey(providerId, keyVal);
                  void testProvider(providerId);
                }}
                onOpenOtherProviders={() => setShowKeyModal(true, 'popular')}
                onOpenLocalModels={() => setShowKeyModal(true, 'local')}
                onOpenTerms={() => setShowAbout(true)}
              />
            ) : (
              <div className="mono-ai-onboarding" style={S.onboarding}>
                <div className="mono-ai-onboarding-mark" style={S.onboardingMark}>
                  <AiIcon.sparkle size={22} />
                </div>
                <div className="mono-ai-onboarding-title" style={S.onboardingTitle}>
                  {activeProvider ? activeProvider.label : 'Mono AI'}
                </div>
                <div className="mono-ai-onboarding-sub" style={S.onboardingSub}>
                  {`Ready with ${activeModel.label}. Type / for commands or @ to attach a file.`}
                </div>
                <div className="mono-ai-onboarding-actions" style={S.onboardingActions}>
                  {STARTER_PROMPTS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className="mono-ai-row-link"
                      style={S.rowLink}
                      onClick={() => setDraft(p)}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{p}</span>
                      <AiIcon.chevronRight size={11} />
                    </button>
                  ))}
                </div>
              </div>
            )
          ) : (
            <>
              {activeMessages.map(renderMessage)}

              {/* Plan card */}
              {session.plan && session.plan.steps.length > 0 && (
                <PlanCard plan={session.plan} onStart={approvePlanAndStart} uiComponents={uiComponents} />
              )}

              {/* Active Streaming Turn */}
              {isRunning && (
                <div className="mono-ai-assistant-turn">
                  <div className="mono-ai-rail" style={S.rail}>
                    {streamingThinking && <ThinkingRow text={streamingThinking} running />}
                    {streamingSteps.map((st) => (
                      <ToolRow
                        key={st.id}
                        call={st.call}
                        result={st.result}
                        running={st.status === 'running'}
                        progressText={st.progressText}
                      />
                    ))}
                    {!streamingThinking && streamingSteps.length === 0 && !streamingText && (
                      <div className="mono-ai-step-header" style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', color: 'var(--ms-text-faded, #858585)' }}>
                        <AiIcon.spinner size={12} />
                        <span>Thinking…</span>
                      </div>
                    )}
                  </div>
                  {streamingText && <MarkdownText text={streamingText} />}
                </div>
              )}

              {pendingApproval && (
                <ApprovalCard req={pendingApproval.req} onDecide={resolveApproval} uiComponents={uiComponents} />
              )}
              {pendingQuestion && (
                <QuestionCard req={pendingQuestion.req} onAnswer={resolveQuestion} uiComponents={uiComponents} />
              )}
              {lastError && !isRunning && (
                <div className="mono-ai-card" style={{ ...S.card, borderColor: 'rgba(248,81,73,0.45)', color: '#ffa198', fontSize: '11px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
                      <AiIcon.alert size={12} /> Error
                    </div>
                    {lastErrorAuthProvider && (
                      <button
                        type="button"
                        className="mono-ai-btn-tiny"
                        style={S.btnTiny}
                        onClick={() => {
                          if (lastErrorAuthProvider === 'openrouter') {
                            void startOpenRouterOAuth();
                          } else {
                            setShowKeyModal(true, 'all');
                          }
                        }}
                      >
                        Reconnect
                      </button>
                    )}
                  </div>
                  <div>{lastError}</div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Floating Jump-to-Bottom Button */}
        {showJumpBottom && activeMessages.length > 0 && (
          <button
            type="button"
            className="mono-ai-jump-bottom"
            style={S.jumpBottomBtn}
            title="Jump to latest"
            aria-label="Jump to latest message"
            onClick={scrollToBottom}
          >
            <AiIcon.arrowDown size={13} />
          </button>
        )}
      </div>

      {/* Changed files sticky bar */}
      {changedFiles.length > 0 && (
        <div style={{ flexShrink: 0, borderTop: `1px solid ${BORDER}`, padding: '4px 8px', display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '130px', overflowY: 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10.5px', color: 'var(--ms-text-faded, #858585)' }}>
            <span>{changedFiles.length} file(s) changed</span>
            <div style={{ display: 'flex', gap: '4px' }}>
              <button
                type="button"
                className="mono-ai-btn-tiny"
                style={S.btnTiny}
                onClick={() => changedFiles.forEach((f) => keepCheckpointFile(f.cpId, f.snap.filePath))}
              >
                Keep all
              </button>
              <button
                type="button"
                className="mono-ai-btn-tiny"
                style={S.btnTiny}
                onClick={() => changedFiles.forEach((f) => void undoCheckpointFile(f.cpId, f.snap.filePath))}
              >
                Undo all
              </button>
            </div>
          </div>
          {changedFiles.map(({ cpId, snap }) => (
            <DiffCard
              key={`${cpId}:${snap.filePath}`}
              snap={snap}
              onKeep={() => keepCheckpointFile(cpId, snap.filePath)}
              onUndo={() => void undoCheckpointFile(cpId, snap.filePath)}
            />
          ))}
        </div>
      )}

      {/* Fixed Bottom Composer */}
      <div className="mono-ai-composer-wrap" style={S.composerWrap}>
        {(steeringQueue.length > 0 || followupQueue.length > 0) && (
          <div style={{ fontSize: '10px', color: 'var(--ms-text-faded, #858585)', marginBottom: '4px' }}>
            {steeringQueue.length > 0 && `${steeringQueue.length} steering queued · `}
            {followupQueue.length > 0 && `${followupQueue.length} follow-up queued`}
          </div>
        )}

        {showHelpBanner && (
          <div className="mono-ai-card" style={{ ...S.card, marginBottom: '6px', padding: '6px 8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '10.5px', fontWeight: 600 }}>
              <span>Slash Commands</span>
              <button type="button" className="mono-ai-icon-btn" style={{ ...S.iconBtn, width: '18px', height: '18px' }} onClick={() => setShowHelpBanner(false)}>
                <AiIcon.x size={11} />
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '2px', fontSize: '10.5px', color: 'var(--ms-text-faded)' }}>
              {SLASH_COMMANDS.map((c) => (
                <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <code style={{ color: 'var(--ms-text-main)' }}>{c.label}</code>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.description}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {showToolsPicker && (
          <div className="mono-ai-card" style={{ ...S.card, marginBottom: '6px', padding: '6px' }}>
            <div style={{ fontSize: '10.5px', fontWeight: 600 }}>Lazy Toolsets</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
              {Object.keys(LAZY_TOOLSET_DESCRIPTIONS).map((id) => {
                const active = enabledToolsets.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    className={`mono-ai-btn-tiny ${active ? 'primary' : ''}`}
                    style={
                      active
                        ? { ...S.btnTiny, background: 'var(--ms-accent, #007acc)', color: '#fff', borderColor: 'var(--ms-accent, #007acc)' }
                        : S.btnTiny
                    }
                    onClick={() => toggleToolset(id)}
                  >
                    {id}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {editingMessageId && (
          <div className="mono-ai-edit-banner" style={S.editBanner}>
            <span>Editing message · sends a new branch</span>
            <button type="button" className="mono-ai-btn-tiny" style={S.btnTiny} onClick={handleCancelEdit}>
              Cancel
            </button>
          </div>
        )}

        <SlashSuggestPopup
          open={isSuggestOpen}
          items={activeSuggestions}
          selectedIndex={suggestIndex}
          anchorRef={composerBoxRef}
          uiComponents={uiComponents}
          footerHint={suggestMode === 'slash' ? 'Tab insert · Enter run' : 'Tab/Enter insert file'}
          onSelectIndex={setSuggestIndex}
          onAccept={(item) => handleAcceptSuggestion(item, suggestMode === 'slash')}
        />

        <div ref={composerBoxRef} className="mono-ai-composer-box" style={S.composerBox}>
          <textarea
            ref={textareaRef}
            className="mono-ai-textarea"
            style={S.textarea}
            placeholder={
              editingMessageId
                ? 'Edit your message and press Send…'
                : isRunning
                  ? 'Type to steer or queue next message…'
                  : 'Ask anything… (/ for commands, @ for files)'
            }
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (isSuggestOpen) {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setSuggestIndex((i) => (i + 1) % activeSuggestions.length);
                  return;
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setSuggestIndex((i) => (i - 1 + activeSuggestions.length) % activeSuggestions.length);
                  return;
                }
                if (e.key === 'Tab') {
                  e.preventDefault();
                  const item = activeSuggestions[Math.max(0, Math.min(suggestIndex, activeSuggestions.length - 1))];
                  if (item) handleAcceptSuggestion(item, false);
                  return;
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setSuggestDismissed(true);
                  return;
                }
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  const item = activeSuggestions[Math.max(0, Math.min(suggestIndex, activeSuggestions.length - 1))];
                  if (item) handleAcceptSuggestion(item, suggestMode === 'slash');
                  return;
                }
              }
              if (e.key === 'Escape' && editingMessageId) {
                e.preventDefault();
                handleCancelEdit();
                return;
              }
              if (e.key === 'Enter' && !e.shiftKey && settings['mono-ai.sendWithEnter'] !== false) {
                e.preventDefault();
                handleSubmit(isRunning);
              }
            }}
          />
          <div className="mono-ai-composer-bar" style={S.composerBar}>
            <div className="mono-ai-composer-pickers" style={S.composerPickers}>
              {MsSelect ? (
                <MsSelect
                  compact
                  portal
                  placement="top"
                  className="mono-ai-mode-select"
                  style={{ flexShrink: 0, width: 'auto', minWidth: '64px' }}
                  options={modeOptions}
                  value={mode}
                  ariaLabel="Agent mode"
                  onChange={(val: string) => setMode(val as AgentMode)}
                />
              ) : (
                <select
                  className="mono-ai-select"
                  style={S.select}
                  value={mode}
                  aria-label="Agent mode"
                  onChange={(e) => setMode(e.target.value as AgentMode)}
                >
                  <option value="agent">Agent</option>
                  <option value="plan">Plan</option>
                  <option value="ask">Ask</option>
                </select>
              )}
              <button
                type="button"
                className="mono-ai-model-trigger"
                style={S.modelTrigger}
                title={`${activeModel.label} (${activeProvider?.shortLabel || activeModel.provider}) — click to switch`}
                onClick={() => setShowModelPicker(true)}
              >
                <span className="mono-ai-model-trigger-label" style={S.modelTriggerLabel}>{activeModel.label}</span>
                <AiIcon.chevronDown size={10} />
              </button>
              <button
                type="button"
                className="mono-ai-btn-tiny"
                style={{ ...S.btnTiny, flexShrink: 0 }}
                title="Toggle Toolsets"
                onClick={() => setShowToolsPicker((v) => !v)}
              >
                <AiIcon.tool size={11} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
              {isRunning ? (
                <>
                  {draft.trim() && (
                    <button type="button" className="mono-ai-btn-tiny" style={S.btnTiny} onClick={() => handleSubmit(true)}>
                      Steer
                    </button>
                  )}
                  <button type="button" className="mono-ai-icon-btn" title="Stop" onClick={stop} style={{ ...S.iconBtn, color: '#f85149' }}>
                    <AiIcon.stop size={13} />
                  </button>
                </>
              ) : (
                <button type="button" className="mono-ai-icon-btn" style={S.iconBtn} title="Send" onClick={() => handleSubmit(false)}>
                  <AiIcon.send size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* History overlay */}
      {showHistory && (
        <div className="mono-ai-overlay" style={S.overlay}>
          <div className="mono-ai-header" style={S.header}>
            <div className="mono-ai-header-title" style={S.headerTitle}>
              <AiIcon.history size={13} />
              <span>Chat History</span>
            </div>
            <div className="mono-ai-header-actions" style={S.headerActions}>
              <button
                type="button"
                className="mono-ai-btn-tiny"
                style={S.btnTiny}
                onClick={() => {
                  const md = exportActive('md');
                  void navigator.clipboard?.writeText(md);
                }}
              >
                Copy MD
              </button>
              <button type="button" className="mono-ai-btn-tiny" style={S.btnTiny} onClick={clearHistory}>Clear</button>
              <button type="button" className="mono-ai-icon-btn" style={S.iconBtn} onClick={() => setShowHistory(false)}>
                <AiIcon.x size={13} />
              </button>
            </div>
          </div>
          <div className="mono-ai-overlay-body" style={S.overlayBody}>
            {MsInputBox ? (
              <MsInputBox
                placeholder="Search chats…"
                value={historyQuery}
                onChange={setHistoryQuery}
              />
            ) : (
              <input
                className="mono-ai-input"
                style={S.input}
                placeholder="Search chats…"
                value={historyQuery}
                onChange={(e) => setHistoryQuery(e.target.value)}
              />
            )}
            {filteredSessions.map((s) => (
              <div
                key={s.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  padding: '6px 8px',
                  borderRadius: '3px',
                  border: `1px solid ${s.id === session.id ? 'var(--ms-accent, #007acc)' : BORDER}`,
                  cursor: 'pointer',
                  boxSizing: 'border-box',
                }}
                onClick={() => selectSession(s.id)}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: '11.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.title}</div>
                  <div style={{ fontSize: '10px', color: 'var(--ms-text-faded, #858585)' }}>{s.messages.length} msgs · {s.mode}</div>
                </div>
                <button
                  type="button"
                  className="mono-ai-icon-btn"
                  style={S.iconBtn}
                  onClick={(e) => { e.stopPropagation(); deleteSession(s.id); }}
                >
                  <AiIcon.trash size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Model Picker Overlay */}
      {showModelPicker && (
        <ModelPickerOverlay
          models={catalog}
          selectedModelId={activeModel.id}
          activeProviderId={activeProviderId}
          keys={keys}
          providerStatus={providerStatus}
          pinnedModelIds={pinnedModelIds}
          catalogLoading={catalogLoading}
          catalogLastUpdated={catalogLastUpdated}
          uiComponents={uiComponents}
          onSelectModel={handleSelectModel}
          onTogglePin={togglePinnedModel}
          onOpenProviders={() => {
            setShowModelPicker(false);
            setShowKeyModal(true, 'connected');
          }}
          onRefresh={() => void refreshOpenRouterCatalog(true)}
          onClose={() => setShowModelPicker(false)}
        />
      )}

      {/* Searchable Providers & API Keys Overlay */}
      {showKeyModal && (
        <ProvidersOverlay
          apiRef={apiRef}
          keys={keys}
          activeProviderId={activeProviderId}
          filter={providersFilter}
          baseUrlOverrides={providerBaseUrlOverrides}
          providerStatus={providerStatus}
          settings={settings}
          authPhase={authPhase}
          authError={authError}
          uiComponents={uiComponents}
          onFilterChange={setProvidersFilter}
          onSetApiKey={setApiKey}
          onSetTavilyKeysText={setTavilyKeysText}
          onSetActiveProvider={setActiveProviderId}
          onSetBaseUrlOverride={setProviderBaseUrlOverride}
          onTestProvider={(id) => void testProvider(id)}
          onDisconnectProvider={disconnectProvider}
          onStartOpenRouterOAuth={() => void startOpenRouterOAuth()}
          onOpenPasteCode={() => {
            setShowKeyModal(false);
            openPasteCodeFallback();
          }}
          onOpenAbout={() => setShowAbout(true)}
          onClose={() => setShowKeyModal(false)}
        />
      )}

      {/* About / Terms Modal (non-blocking; opens after first connect or via header/inline link) */}
      {showAbout && (
        <AboutModal
          acceptedVersion={termsAcceptedVersion}
          onAccept={acceptTerms}
          onClose={() => setShowAbout(false)}
          uiComponents={uiComponents}
        />
      )}
    </div>
  );
};
