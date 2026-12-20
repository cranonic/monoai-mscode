// Memoized Copilot-exact rail timeline rows: ThinkingRow, ToolRow, TerminalBlock, DiffCard, WebResultsRow, PlanCard, ApprovalCard, QuestionCard, MarkdownRenderer.

import React, { useState } from 'react';
import type {
  ApprovalDecision,
  ApprovalRequest,
  FileDiffSnapshot,
  PlanState,
  QuestionRequest,
  ToolCallPart,
  ToolResultPart,
} from '../types';
import { computeSimpleDiff } from '../checkpoints/checkpointStore';
import { AiIcon, ToolKindIcon } from './icons';
import { BORDER, MONO_FONT, S, SURFACE_BG, dotColor } from './inlineStyles';

// ── Safe lightweight markdown renderer (no raw innerHTML) ───────────────────

export const MarkdownText: React.FC<{ text: string; onCopy?: (code: string) => void }> = React.memo(({ text, onCopy }) => {
  if (!text) return null;
  const segments = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="mono-ai-markdown">
      {segments.map((seg, i) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const inner = seg.slice(3, -3);
          const nl = inner.indexOf('\n');
          const lang = nl >= 0 ? inner.slice(0, nl).trim() : '';
          const code = nl >= 0 ? inner.slice(nl + 1) : inner;
          return (
            <div key={i} style={{ position: 'relative', margin: '6px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', color: 'var(--ms-text-faded)', padding: '2px 6px', border: '1px solid var(--ms-border-light, var(--ms-separator, rgba(255,255,255,0.12)))', borderBottom: 'none', borderRadius: '3px 3px 0 0', background: 'var(--ms-bg-surface, var(--ms-icon-hover-bg, rgba(255,255,255,0.06)))' }}>
                <span>{lang || 'code'}</span>
                <button
                  type="button"
                  className="mono-ai-btn-tiny"
                  style={S.btnTiny}
                  onClick={() => {
                    void navigator.clipboard?.writeText(code);
                    onCopy?.(code);
                  }}
                >
                  Copy
                </button>
              </div>
              <pre style={{ margin: 0, borderRadius: '0 0 3px 3px' }}><code>{code}</code></pre>
            </div>
          );
        }

        const paragraphs = seg.split(/\n{2,}/).filter((p) => p.trim().length > 0);
        return (
          <React.Fragment key={i}>
            {paragraphs.map((p, pi) => {
              const inlineParts = p.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
              return (
                <p key={pi}>
                  {inlineParts.map((ip, ii) => {
                    if (ip.startsWith('`') && ip.endsWith('`')) {
                      return <code key={ii}>{ip.slice(1, -1)}</code>;
                    }
                    if (ip.startsWith('**') && ip.endsWith('**')) {
                      return <strong key={ii}>{ip.slice(2, -2)}</strong>;
                    }
                    return <React.Fragment key={ii}>{ip}</React.Fragment>;
                  })}
                </p>
              );
            })}
          </React.Fragment>
        );
      })}
    </div>
  );
});

// ── ThinkingRow ─────────────────────────────────────────────────────────────

export const ThinkingRow: React.FC<{ text: string; durationMs?: number; running?: boolean }> = React.memo(
  ({ text, durationMs, running }) => {
    const [open, setOpen] = useState(Boolean(running));
    if (!text) return null;
    const secs = durationMs ? `${Math.max(1, Math.round(durationMs / 1000))}s` : '';
    return (
      <div className="mono-ai-step-row" style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
        <button
          type="button"
          className="mono-ai-step-header"
          style={{ display: 'flex', alignItems: 'center', gap: '5px', width: '100%', padding: '2px 0', border: 'none', background: 'transparent', color: 'var(--ms-text-main, #cccccc)', fontFamily: 'inherit', fontSize: '11.5px', textAlign: 'left', cursor: 'pointer', minWidth: 0 }}
          onClick={() => setOpen((o) => !o)}
        >
          <AiIcon.brain size={12} />
          <span className="mono-ai-step-title">{running ? 'Thinking…' : `Thought${secs ? ` for ${secs}` : ''}`}</span>
          <span className="mono-ai-step-detail" style={{ flex: 1, minWidth: 0 }} />
          {open ? <AiIcon.chevronDown size={10} /> : <AiIcon.chevronRight size={10} />}
        </button>
        {open && (
          <div
            className="mono-ai-step-body"
            style={{ color: 'var(--ms-text-faded, #858585)', fontSize: '11px', whiteSpace: 'pre-wrap', wordBreak: 'break-word', padding: '5px 7px', border: `1px solid ${BORDER}`, borderRadius: '3px', background: SURFACE_BG }}
          >
            {text}
          </div>
        )}
      </div>
    );
  },
);

// ── TerminalBlock (tight padding, collapsed on success, auto-expanded on error) ──

export const TerminalBlock: React.FC<{
  command: string;
  output: string;
  exitCode?: number;
  durationMs?: number;
  running?: boolean;
}> = React.memo(({ command, output, exitCode, durationMs, running }) => {
  const failed = !running && exitCode !== undefined && exitCode !== 0;
  const [open, setOpen] = useState(Boolean(running || failed));
  const dotClass = running ? 'run' : failed ? 'err' : 'ok';

  return (
    <div className="mono-ai-term" style={{ border: `1px solid ${BORDER}`, borderRadius: '4px', overflow: 'hidden', background: 'var(--ms-code-bg, var(--ms-bg-main, #1e1e1e))' }}>
      <button
        type="button"
        className="mono-ai-term-head"
        style={{ display: 'flex', alignItems: 'center', gap: '5px', width: '100%', padding: '5px 7px', border: 'none', background: SURFACE_BG, color: 'var(--ms-text-main, #cccccc)', fontFamily: MONO_FONT, fontSize: '11px', cursor: 'pointer', textAlign: 'left', minWidth: 0, boxSizing: 'border-box' }}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={`mono-ai-dot ${dotClass}`} style={{ ...S.dot, background: dotColor(dotClass) }} />
        <span style={{ color: 'var(--ms-text-faded, #858585)' }}>$</span>
        <span className="mono-ai-term-cmd" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{command}</span>
        {durationMs !== undefined && !running && (
          <span style={{ color: 'var(--ms-text-faded, #858585)', fontSize: '10px' }}>{(durationMs / 1000).toFixed(1)}s</span>
        )}
        {exitCode !== undefined && !running && (
          <span style={{ color: failed ? '#f85149' : '#3fb950', fontSize: '10px' }}>({exitCode})</span>
        )}
        {open ? <AiIcon.chevronDown size={10} /> : <AiIcon.chevronRight size={10} />}
      </button>
      {open && (
        <div
          className="mono-ai-term-body"
          style={{ padding: '6px 8px', fontFamily: MONO_FONT, fontSize: '10.5px', lineHeight: 1.4, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: '220px', overflowY: 'auto', borderTop: `1px solid ${BORDER}`, color: 'var(--ms-code-fg, var(--ms-text-main, #cccccc))' }}
        >
          {output || (running ? 'Running…' : '(no output)')}
        </div>
      )}
    </div>
  );
});

// ── DiffCard / FileEditRow ──────────────────────────────────────────────────

export const DiffCard: React.FC<{
  snap: FileDiffSnapshot;
  onKeep?: () => void;
  onUndo?: () => void;
}> = React.memo(({ snap, onKeep, onUndo }) => {
  const [open, setOpen] = useState(false);
  const name = snap.filePath.split(/[\\/]/).pop() || snap.filePath;
  const diffLines = open && snap.after !== undefined ? computeSimpleDiff(snap.before, snap.after).lines : [];

  return (
    <div className="mono-ai-diff-card" style={{ border: `1px solid ${BORDER}`, borderRadius: '4px', overflow: 'hidden', background: SURFACE_BG }}>
      <div
        className="mono-ai-diff-head"
        style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '5px 7px', cursor: 'pointer', minWidth: 0 }}
        onClick={() => setOpen((o) => !o)}
      >
        <AiIcon.edit size={12} />
        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: MONO_FONT, fontSize: '11px' }}>
          {name}
        </span>
        <span className="mono-ai-diff-add" style={{ color: '#3fb950', fontSize: '10.5px', fontFamily: MONO_FONT }}>+{snap.added}</span>
        <span className="mono-ai-diff-rem" style={{ color: '#f85149', fontSize: '10.5px', fontFamily: MONO_FONT }}>−{snap.removed}</span>
        {onKeep && !snap.kept && !snap.undone && (
          <button type="button" className="mono-ai-btn-tiny" style={S.btnTiny} onClick={(e) => { e.stopPropagation(); onKeep(); }}>Keep</button>
        )}
        {onUndo && !snap.undone && (
          <button type="button" className="mono-ai-btn-tiny" style={S.btnTiny} onClick={(e) => { e.stopPropagation(); onUndo(); }}>Undo</button>
        )}
        {snap.kept && <span style={{ fontSize: '10px', color: '#3fb950' }}>kept</span>}
        {snap.undone && <span style={{ fontSize: '10px', color: 'var(--ms-text-faded, #858585)' }}>undone</span>}
        {open ? <AiIcon.chevronDown size={10} /> : <AiIcon.chevronRight size={10} />}
      </div>
      {open && diffLines.length > 0 && (
        <div
          className="mono-ai-diff-lines"
          style={{ borderTop: `1px solid ${BORDER}`, padding: '4px 6px', fontFamily: MONO_FONT, fontSize: '10.5px', maxHeight: '220px', overflowY: 'auto', background: 'var(--ms-code-bg, var(--ms-bg-main, #1e1e1e))' }}
        >
          {diffLines.slice(0, 120).map((ln, idx) => (
            <div
              key={idx}
              className={`mono-ai-diff-line ${ln.kind}`}
              style={{
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                background: ln.kind === 'add' ? 'rgba(63,185,80,0.14)' : ln.kind === 'remove' ? 'rgba(248,81,73,0.14)' : 'transparent',
                color: ln.kind === 'add' ? '#7ee787' : ln.kind === 'remove' ? '#ffa198' : 'inherit',
              }}
            >
              {ln.kind === 'add' ? '+ ' : ln.kind === 'remove' ? '- ' : '  '}
              {ln.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

// ── Generic ToolRow ─────────────────────────────────────────────────────────

export const ToolRow: React.FC<{
  call?: ToolCallPart;
  result?: ToolResultPart;
  running?: boolean;
  progressText?: string;
}> = React.memo(({ call, result, running, progressText }) => {
  const name = call?.name || result?.name || 'tool';
  const [open, setOpen] = useState(false);

  if (name === 'run_command' || result?.meta?.kind === 'terminal') {
    return (
      <TerminalBlock
        command={result?.meta?.command || call?.args?.command || 'command'}
        output={result?.content || progressText || ''}
        exitCode={result?.meta?.exitCode}
        durationMs={result?.meta?.durationMs ?? result?.durationMs}
        running={running}
      />
    );
  }

  if (result?.meta?.kind === 'web' && Array.isArray(result.meta.results)) {
    return (
      <div className="mono-ai-step-row" style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
        <button
          type="button"
          className="mono-ai-step-header"
          style={{ display: 'flex', alignItems: 'center', gap: '5px', width: '100%', padding: '2px 0', border: 'none', background: 'transparent', color: 'var(--ms-text-main, #cccccc)', fontFamily: 'inherit', fontSize: '11.5px', textAlign: 'left', cursor: 'pointer', minWidth: 0 }}
          onClick={() => setOpen((o) => !o)}
        >
          <AiIcon.globe size={12} />
          <span className="mono-ai-step-title">Web search</span>
          <span className="mono-ai-step-detail" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ms-text-faded, #858585)', fontSize: '10.5px' }}>{result.meta.query} ({result.meta.results.length})</span>
          {open ? <AiIcon.chevronDown size={10} /> : <AiIcon.chevronRight size={10} />}
        </button>
        {open && (
          <div className="mono-ai-step-body" style={{ fontFamily: 'inherit', padding: '5px 7px', border: `1px solid ${BORDER}`, borderRadius: '3px', background: SURFACE_BG }}>
            {result.meta.results.map((r: any, idx: number) => (
              <div key={idx} style={{ marginBottom: '4px' }}>
                <div className="mono-ai-web-link" style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--ms-accent, #007acc)' }}>
                  <AiIcon.globe size={10} />
                  <span>{r.title} ({r.domain})</span>
                </div>
                <div style={{ fontSize: '10.5px', color: 'var(--ms-text-faded, #858585)' }}>{r.snippet}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  const detail = call?.args?.path || call?.args?.query || call?.args?.id || call?.args?.url || '';
  return (
    <div className="mono-ai-step-row" style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
      <button
        type="button"
        className="mono-ai-step-header"
        style={{ display: 'flex', alignItems: 'center', gap: '5px', width: '100%', padding: '2px 0', border: 'none', background: 'transparent', color: 'var(--ms-text-main, #cccccc)', fontFamily: 'inherit', fontSize: '11.5px', textAlign: 'left', cursor: 'pointer', minWidth: 0 }}
        onClick={() => setOpen((o) => !o)}
      >
        {running ? <AiIcon.spinner size={12} /> : <ToolKindIcon name={name} />}
        <span className="mono-ai-step-title">{name}</span>
        <span className="mono-ai-step-detail" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--ms-text-faded, #858585)', fontSize: '10.5px' }}>{detail}</span>
        {!running && result && (
          result.ok ? <AiIcon.check size={11} /> : <AiIcon.alert size={11} />
        )}
        {open ? <AiIcon.chevronDown size={10} /> : <AiIcon.chevronRight size={10} />}
      </button>
      {open && (
        <div
          className="mono-ai-step-body"
          style={{ padding: '5px 7px', border: `1px solid ${BORDER}`, borderRadius: '3px', background: 'var(--ms-code-bg, var(--ms-bg-main, #1e1e1e))', fontFamily: MONO_FONT, fontSize: '10.5px', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: '200px', overflowY: 'auto' }}
        >
          {call && <div style={{ color: 'var(--ms-text-faded, #858585)', marginBottom: '4px' }}>args: {JSON.stringify(call.args)}</div>}
          {result ? result.content : progressText || 'Running…'}
        </div>
      )}
    </div>
  );
});

// ── PlanCard ────────────────────────────────────────────────────────────────

type HostUiComponents = {
  Button?: React.ComponentType<any>;
  InputBox?: React.ComponentType<any>;
};

export const PlanCard: React.FC<{
  plan: PlanState;
  onStart?: () => void;
  uiComponents?: HostUiComponents;
}> = ({ plan, onStart, uiComponents }) => {
  const doneCount = plan.steps.filter((s) => s.status === 'done').length;
  const MsButton = uiComponents?.Button;
  return (
    <div className="mono-ai-card" style={S.card}>
      <div className="mono-ai-card-title" style={S.cardTitle}>
        <AiIcon.listTodo size={13} />
        <span style={{ flex: 1 }}>{plan.title || 'Plan'}</span>
        <span style={{ fontSize: '10.5px', color: 'var(--ms-text-faded, #858585)' }}>{doneCount}/{plan.steps.length}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
        {plan.steps.map((s) => (
          <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', color: s.status === 'done' ? 'var(--ms-text-faded, #858585)' : 'var(--ms-text-main, #cccccc)' }}>
            {s.status === 'done' ? <AiIcon.check size={11} /> : s.status === 'in_progress' ? <AiIcon.spinner size={11} /> : <span className="mono-ai-dot" style={{ ...S.dot, background: dotColor('muted') }} />}
            <span style={{ textDecoration: s.status === 'done' ? 'line-through' : 'none' }}>{s.text}</span>
          </div>
        ))}
      </div>
      {!plan.approved && onStart && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          {MsButton ? (
            <MsButton variant="type2" narrow customStyle={S.msBtnCompactCustom} onClick={onStart}>Start Plan</MsButton>
          ) : (
            <button type="button" className="mono-ai-btn primary" style={S.btnPrimary} onClick={onStart}>Start Plan</button>
          )}
        </div>
      )}
    </div>
  );
};

// ── ApprovalCard ────────────────────────────────────────────────────────────

export const ApprovalCard: React.FC<{
  req: ApprovalRequest;
  onDecide: (d: ApprovalDecision) => void;
  uiComponents?: HostUiComponents;
}> = ({ req, onDecide, uiComponents }) => {
  const [editedCmd, setEditedCmd] = useState(req.editableCommand || '');
  const MsButton = uiComponents?.Button;
  const MsInputBox = uiComponents?.InputBox;
  return (
    <div className="mono-ai-card" style={{ ...S.card, borderColor: 'rgba(210, 153, 34, 0.5)' }}>
      <div className="mono-ai-card-title" style={S.cardTitle}>
        <AiIcon.alert size={13} />
        <span>Approval required: {req.toolName}</span>
      </div>
      {req.editableCommand !== undefined ? (
        MsInputBox ? (
          <MsInputBox value={editedCmd} onChange={setEditedCmd} />
        ) : (
          <input className="mono-ai-input" style={S.input} value={editedCmd} onChange={(e) => setEditedCmd(e.target.value)} />
        )
      ) : (
        <div style={{ fontFamily: MONO_FONT, fontSize: '10.5px', color: 'var(--ms-text-faded, #858585)', wordBreak: 'break-word' }}>
          {req.summary}
        </div>
      )}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {MsButton ? (
          <>
            <MsButton variant="type2" narrow customStyle={S.msBtnCompactCustom} onClick={() => onDecide({ action: 'allow_once', ...(req.editableCommand !== undefined ? { editedCommand: editedCmd } : {}) })}>
              Allow once
            </MsButton>
            <MsButton variant="type1" narrow customStyle={S.msBtnCompactCustom} onClick={() => onDecide({ action: 'allow_session' })}>
              Always (session)
            </MsButton>
            <MsButton variant="danger" narrow customStyle={S.msBtnCompactCustom} onClick={() => onDecide({ action: 'deny' })}>
              Deny
            </MsButton>
          </>
        ) : (
          <>
            <button type="button" className="mono-ai-btn primary" style={S.btnPrimary} onClick={() => onDecide({ action: 'allow_once', ...(req.editableCommand !== undefined ? { editedCommand: editedCmd } : {}) })}>
              Allow once
            </button>
            <button type="button" className="mono-ai-btn" style={S.btn} onClick={() => onDecide({ action: 'allow_session' })}>
              Always (session)
            </button>
            <button type="button" className="mono-ai-btn" style={S.btnTinyDanger} onClick={() => onDecide({ action: 'deny' })}>
              Deny
            </button>
          </>
        )}
      </div>
    </div>
  );
};

// ── QuestionCard ────────────────────────────────────────────────────────────

export const QuestionCard: React.FC<{
  req: QuestionRequest;
  onAnswer: (ans: string) => void;
  uiComponents?: HostUiComponents;
}> = ({ req, onAnswer, uiComponents }) => {
  const [freeText, setFreeText] = useState('');
  const MsButton = uiComponents?.Button;
  const MsInputBox = uiComponents?.InputBox;
  return (
    <div className="mono-ai-card" style={S.card}>
      <div className="mono-ai-card-title" style={S.cardTitle}>{req.question}</div>
      {req.options && req.options.length > 0 && (
        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
          {req.options.map((opt) =>
            MsButton ? (
              <MsButton key={opt} variant="type1" narrow customStyle={S.msBtnCompactCustom} onClick={() => onAnswer(opt)}>{opt}</MsButton>
            ) : (
              <button key={opt} type="button" className="mono-ai-btn" style={S.btn} onClick={() => onAnswer(opt)}>{opt}</button>
            ),
          )}
        </div>
      )}
      <div style={{ display: 'flex', gap: '4px', minWidth: 0 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {MsInputBox ? (
            <MsInputBox
              placeholder="Type answer…"
              value={freeText}
              onChange={setFreeText}
              onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                if (e.key === 'Enter' && freeText.trim()) onAnswer(freeText.trim());
              }}
            />
          ) : (
            <input
              className="mono-ai-input"
              style={S.input}
              placeholder="Type answer…"
              value={freeText}
              onChange={(e) => setFreeText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && freeText.trim()) onAnswer(freeText.trim()); }}
            />
          )}
        </div>
        {MsButton ? (
          <MsButton variant="type2" narrow customStyle={S.msBtnCompactCustom} onClick={() => freeText.trim() && onAnswer(freeText.trim())}>Send</MsButton>
        ) : (
          <button type="button" className="mono-ai-btn primary" style={S.btnPrimary} onClick={() => freeText.trim() && onAnswer(freeText.trim())}>Send</button>
        )}
      </div>
    </div>
  );
};

