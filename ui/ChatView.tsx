// Full Mono AI ChatView shell with Copilot-exact rail timeline, History/Keys/About overlays,
// ChangedFilesBar, UsageMeter, and Composer (mode/model/tools pickers, slash commands, Send/Stop/Steer).

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMonoAiStore } from '../store';
import { isProviderLocal } from '../providers/registry';
import { defaultCheckpointManager } from '../checkpoints/checkpointStore';
import { LAZY_TOOLSET_DESCRIPTIONS } from '../tools/toolRegistry';
import { MONO_AI_EXT_ID } from '../manifest';
import type { AgentMode, ModelSpec, NeutralMessage, ToolCallPart, ToolResultPart } from '../types';
import { AiIcon } from './icons';
import { AboutModal } from './AboutModal';
import { OnboardingCard } from './OnboardingCard';
import { ProvidersOverlay } from './ProvidersOverlay';
import { ModelPickerOverlay } from './ModelPickerOverlay';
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
  'Search the web for latest React 19 docs',
];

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
  const [historyQuery, setHistoryQuery] = useState('');
  const [dockSide, setDockSide] = useState<'left' | 'right'>(() =>
    apiRef?.window?.sidebar?.getLocation?.(MONO_AI_EXT_ID, 'left') || 'left',
  );
  const scrollRef = useRef<HTMLDivElement>(null);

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

  // Tool result lookup map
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
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [session.messages.length, streamingText, streamingSteps.length]);

  const handleToggleDock = () => {
    const next: 'left' | 'right' = dockSide === 'left' ? 'right' : 'left';
    setDockSide(next);
    apiRef?.window?.sidebar?.setLocation?.(MONO_AI_EXT_ID, next, true);
  };

  const handleSubmit = (steer = false) => {
    const clean = draft.trim();
    if (!clean) return;

    // Built-in slash commands
    if (clean === '/new' || clean === '/clear') {
      setDraft('');
      newSession();
      return;
    }
    if (clean === '/compact') {
      setDraft('');
      compactActive();
      return;
    }
    if (clean === '/about') {
      setDraft('');
      setShowAbout(true);
      return;
    }
    if (clean === '/keys' || clean === '/key' || clean === '/providers') {
      setDraft('');
      setShowKeyModal(true, 'all');
      return;
    }
    if (clean === '/models' || clean === '/model') {
      setDraft('');
      setShowModelPicker(true);
      return;
    }
    if (clean.startsWith('/mode ')) {
      const m = clean.slice(6).trim().toLowerCase() as AgentMode;
      if (m === 'ask' || m === 'plan' || m === 'agent') setMode(m);
      setDraft('');
      return;
    }

    setDraft('');
    void sendMessage(clean, { steer });
  };

  const activeModel: ModelSpec =
    catalog.find((m) => m.id === selectedModelId) ??
    catalog.find((m) => m.provider === activeProviderId) ??
    catalog[0]!;
  const totalTokens = (session.usage.inputTokens || 0) + (session.usage.outputTokens || 0);
  const ctxPct = Math.min(100, Math.round((totalTokens / Math.max(1, activeModel.contextWindow)) * 100));
  const activeProvKey =
    keys[String(activeModel.provider)] ||
    (activeModel.provider === 'custom' ? keys['openai-compat'] : '') ||
    '';
  const needsKey = !isProviderLocal(String(activeModel.provider)) && !activeProvKey;
  const showOnboarding = !isRunning && session.messages.length === 0 && (authPhase !== 'idle' || needsKey);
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

  const renderMessage = (msg: NeutralMessage) => {
    if (msg.role === 'tool') return null; // rendered inline on the assistant rail
    if (msg.role === 'user') {
      const text = msg.parts.filter((p) => p.type === 'text').map((p) => (p as any).text).join('\n');
      const cpId = msg.meta.checkpointId;
      const cp = cpId ? defaultCheckpointManager.get(cpId) : undefined;
      const hasEdits = cp && Object.keys(cp.files).length > 0;
      return (
        <div key={msg.id} className="mono-ai-user-msg" style={S.userMsg}>
          <div>{text}</div>
          {hasEdits && (
            <div className="mono-ai-user-meta" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginTop: '4px', fontSize: '10px', color: 'var(--ms-text-faded, #858585)' }}>
              <span>{Object.keys(cp!.files).length} file(s) touched</span>
              <button
                type="button"
                className="mono-ai-btn-tiny"
                style={S.btnTiny}
                onClick={() => void restoreCheckpoint(cpId!)}
              >
                <AiIcon.undo size={10} /> Restore
              </button>
            </div>
          )}
        </div>
      );
    }

    // Assistant turn rendered on vertical rail
    const thinkingPart = msg.parts.find((p) => p.type === 'thinking') as any;
    const toolCalls = msg.parts.filter((p) => p.type === 'toolCall') as ToolCallPart[];
    const answerText = msg.parts.filter((p) => p.type === 'text').map((p) => (p as any).text).join('');
    const hasRail = Boolean((thinkingPart?.text && settings['mono-ai.showThinking'] !== false) || toolCalls.length > 0);

    return (
      <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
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
      </div>
    );
  };

  return (
    <div className={`mono-ai-root ${densityClass}`} style={S.root}>
      {/* Header */}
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
          <button type="button" className="mono-ai-icon-btn" style={S.iconBtn} title="History" onClick={() => setShowHistory(!showHistory)}>
            <AiIcon.history size={13} />
          </button>
          <button type="button" className="mono-ai-icon-btn" style={S.iconBtn} title="Providers & API Keys" onClick={() => setShowKeyModal(!showKeyModal)}>
            <AiIcon.key size={13} />
          </button>
          <button
            type="button"
            className="mono-ai-icon-btn"
            style={S.iconBtn}
            title={dockSide === 'left' ? 'Move to Right Sidebar' : 'Move to Left Sidebar'}
            onClick={handleToggleDock}
          >
            {dockSide === 'left' ? <AiIcon.dockRight size={13} /> : <AiIcon.dockLeft size={13} />}
          </button>
          <button type="button" className="mono-ai-icon-btn" style={S.iconBtn} title="About & Terms" onClick={() => setShowAbout(true)}>
            <AiIcon.info size={13} />
          </button>
          <button
            type="button"
            className="mono-ai-icon-btn"
            style={S.iconBtn}
            title="Mono AI Settings"
            onClick={() => apiRef?.commands?.executeCommand?.('workbench.action.openSettings', 'mono-ai')}
          >
            <AiIcon.settings size={13} />
          </button>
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

      {/* Messages Stream */}
      <div ref={scrollRef} className="mono-ai-messages" style={S.messages}>
        {session.messages.length === 0 && !isRunning ? (
          showOnboarding ? (
            <OnboardingCard
              authPhase={authPhase}
              authError={authError}
              showFreeModels={settings['mono-ai.onboarding.showFreeModels'] !== false}
              uiComponents={uiComponents}
              onContinueOpenRouter={() => void startOpenRouterOAuth()}
              onPasteCodeFallback={openPasteCodeFallback}
              onSubmitManualCode={(code) => void submitManualOpenRouterCode(code)}
              onCancelAuth={cancelOpenRouterAuth}
              onOpenOtherProviders={() => setShowKeyModal(true, 'popular')}
              onOpenLocalModels={() => setShowKeyModal(true, 'local')}
              onOpenTerms={() => setShowAbout(true)}
            />
          ) : (
            <div className="mono-ai-onboarding" style={S.onboarding}>
              <div className="mono-ai-onboarding-mark" style={S.onboardingMark}>
                <AiIcon.sparkle size={22} />
              </div>
              <div className="mono-ai-onboarding-title" style={S.onboardingTitle}>Mono AI</div>
              <div className="mono-ai-onboarding-sub" style={S.onboardingSub}>
                Multi-provider coding agent with patches, terminal blocks, web search, and undo checkpoints.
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
            {session.messages.map(renderMessage)}

            {/* Plan card */}
            {session.plan && session.plan.steps.length > 0 && (
              <PlanCard plan={session.plan} onStart={approvePlanAndStart} uiComponents={uiComponents} />
            )}

            {/* Active Streaming Turn */}
            {isRunning && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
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

      {/* Composer */}
      <div className="mono-ai-composer-wrap" style={S.composerWrap}>
        {(steeringQueue.length > 0 || followupQueue.length > 0) && (
          <div style={{ fontSize: '10px', color: 'var(--ms-text-faded, #858585)', marginBottom: '4px' }}>
            {steeringQueue.length > 0 && `${steeringQueue.length} steering queued · `}
            {followupQueue.length > 0 && `${followupQueue.length} follow-up queued`}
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

        <div className="mono-ai-composer-box" style={S.composerBox}>
          <textarea
            className="mono-ai-textarea"
            style={S.textarea}
            placeholder={isRunning ? 'Type to steer or queue next message…' : 'Ask Mono AI… (/new, /models, /providers, /compact)'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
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
                title={`${activeModel.label} (${activeModel.provider}) — click to switch`}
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
          pinnedModelIds={pinnedModelIds}
          catalogLoading={catalogLoading}
          catalogLastUpdated={catalogLastUpdated}
          uiComponents={uiComponents}
          onSelectModel={handleSelectModel}
          onTogglePin={togglePinnedModel}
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
