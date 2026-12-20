// First-run onboarding card for Mono AI with one-tap OpenRouter OAuth PKCE sign-in,
// headless paste-code fallback, other-provider/local shortcuts, and inline Terms link.

import React, { useState } from 'react';
import type { AuthPhase } from '../types';
import { AiIcon } from './icons';
import { S } from './inlineStyles';

interface OnboardingCardProps {
  authPhase: AuthPhase;
  authError: string | null;
  showFreeModels: boolean;
  uiComponents?: {
    Button?: React.ComponentType<any>;
    InputBox?: React.ComponentType<any>;
  };
  onContinueOpenRouter: () => void;
  onPasteCodeFallback: () => void;
  onSubmitManualCode: (code: string) => void;
  onCancelAuth: () => void;
  onOpenOtherProviders: () => void;
  onOpenLocalModels: () => void;
  onOpenTerms: () => void;
}

export const OnboardingCard: React.FC<OnboardingCardProps> = ({
  authPhase,
  authError,
  showFreeModels,
  uiComponents,
  onContinueOpenRouter,
  onPasteCodeFallback,
  onSubmitManualCode,
  onCancelAuth,
  onOpenOtherProviders,
  onOpenLocalModels,
  onOpenTerms,
}) => {
  const [manualCode, setManualCode] = useState('');
  const MsButton = uiComponents?.Button;
  const MsInputBox = uiComponents?.InputBox;

  const renderPrimaryButton = (label: string, onClick: () => void, disabled?: boolean) =>
    MsButton ? (
      <MsButton
        variant="type2"
        fullWidth
        disabled={disabled}
        customStyle={S.msBtnPrimaryCustom}
        onClick={onClick}
      >
        {label}
      </MsButton>
    ) : (
      <button
        type="button"
        className="mono-ai-btn primary"
        style={{ ...S.btnPrimary, width: '100%' }}
        disabled={disabled}
        onClick={onClick}
      >
        {label}
      </button>
    );

  return (
    <div className="mono-ai-onboarding" style={S.onboarding}>
      <div className="mono-ai-onboarding-mark" style={S.onboardingMark}>
        <AiIcon.sparkle size={22} />
      </div>
      <div className="mono-ai-onboarding-title" style={S.onboardingTitle}>Mono AI</div>
      <div className="mono-ai-onboarding-sub" style={S.onboardingSub}>
        Connect a provider to start coding with patches, terminal blocks, web search, and undo checkpoints.
      </div>

      {authPhase === 'waiting_browser' || authPhase === 'exchanging' ? (
        <div className="mono-ai-card" style={{ ...S.card, width: '100%', maxWidth: '280px', textAlign: 'left' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 500, fontSize: '12px' }}>
            <AiIcon.spinner size={13} />
            <span>
              {authPhase === 'exchanging'
                ? 'Completing OpenRouter sign-in…'
                : 'Waiting for OpenRouter…'}
            </span>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--ms-text-faded)' }}>
            {authPhase === 'exchanging'
              ? 'Exchanging your one-time authorization code securely.'
              : 'Authorize Mono Studio in the browser tab to return automatically.'}
          </div>
          {authPhase === 'waiting_browser' && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginTop: '2px' }}>
              <button type="button" className="mono-ai-link-btn" style={S.linkBtn} onClick={onPasteCodeFallback}>
                Having trouble? Paste code
              </button>
              <button type="button" className="mono-ai-btn-tiny" style={S.btnTiny} onClick={onCancelAuth}>
                Cancel
              </button>
            </div>
          )}
        </div>
      ) : authPhase === 'paste_code' ? (
        <div className="mono-ai-card" style={{ ...S.card, width: '100%', maxWidth: '280px', textAlign: 'left' }}>
          <div style={{ fontWeight: 600, fontSize: '11.5px' }}>Paste OpenRouter Code</div>
          <div style={{ fontSize: '10.5px', color: 'var(--ms-text-faded)' }}>
            Copy the authorization code shown by OpenRouter after signing in, then paste it below.
          </div>
          {MsInputBox ? (
            <MsInputBox
              placeholder="Paste authorization code…"
              value={manualCode}
              onChange={setManualCode}
            />
          ) : (
            <input
              type="text"
              className="mono-ai-input"
              style={S.input}
              placeholder="Paste authorization code…"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
            />
          )}
          {authError && (
            <div className="mono-ai-inline-error" style={S.inlineError}>{authError}</div>
          )}
          <div style={{ display: 'flex', gap: '6px', marginTop: '2px' }}>
            {renderPrimaryButton('Connect', () => onSubmitManualCode(manualCode), !manualCode.trim())}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
            <button type="button" className="mono-ai-link-btn" style={S.linkBtn} onClick={onContinueOpenRouter}>
              Reopen browser
            </button>
            <button type="button" className="mono-ai-btn-tiny" style={S.btnTiny} onClick={onCancelAuth}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mono-ai-onboarding-actions" style={S.onboardingActions}>
          {authPhase === 'error' && authError && (
            <div className="mono-ai-card" style={{ ...S.card, borderColor: 'rgba(248,81,73,0.45)', textAlign: 'left' }}>
              <div className="mono-ai-inline-error" style={S.inlineError}>{authError}</div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                <button type="button" className="mono-ai-link-btn" style={S.linkBtn} onClick={onPasteCodeFallback}>
                  Paste code instead
                </button>
              </div>
            </div>
          )}

          {renderPrimaryButton('Continue with OpenRouter', onContinueOpenRouter)}

          {showFreeModels && (
            <div className="mono-ai-onboarding-note" style={S.onboardingNote}>
              Free models available via OpenRouter (:free)
            </div>
          )}

          <div className="mono-ai-onboarding-links" style={S.onboardingLinks}>
            <button type="button" className="mono-ai-row-link" style={S.rowLink} onClick={onOpenOtherProviders}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                Use another provider
              </span>
              <AiIcon.chevronRight size={11} />
            </button>
            <button type="button" className="mono-ai-row-link" style={S.rowLink} onClick={onOpenLocalModels}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                Use a local model (Ollama / LM Studio)
              </span>
              <AiIcon.chevronRight size={11} />
            </button>
          </div>
        </div>
      )}

      <div className="mono-ai-onboarding-terms" style={S.onboardingTerms}>
        By continuing, you accept{' '}
        <button type="button" className="mono-ai-link-btn" style={S.linkBtn} onClick={onOpenTerms}>
          Mono AI Terms
        </button>
        .
      </div>
    </div>
  );
};
