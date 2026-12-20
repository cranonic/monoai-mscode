// Searchable Providers & API Keys management screen supporting OpenRouter OAuth,
// all major AI providers, fast inference clouds, local keyless runtimes, Custom endpoints,
// base URL confirmation guards, connection tests, and Tavily web search pool.

import React, { useMemo, useState } from 'react';
import { PROVIDER_REGISTRY, getProviderBaseUrl } from '../providers/registry';
import { OPENROUTER_KEYS_DASHBOARD_URL } from '../providers/openrouterAuth';
import type { AuthPhase, ProviderDef, ProviderKeyInfo } from '../types';
import { AiIcon } from './icons';
import { BORDER, S, dotColor } from './inlineStyles';

interface ProvidersOverlayProps {
  apiRef: any | null;
  keys: Record<string, string>;
  activeProviderId: string;
  filter: 'all' | 'popular' | 'local' | 'connected';
  baseUrlOverrides: Record<string, string>;
  providerStatus: Record<string, ProviderKeyInfo & { checking?: boolean }>;
  settings: Record<string, any>;
  authPhase: AuthPhase;
  authError: string | null;
  uiComponents?: {
    Button?: React.ComponentType<any>;
    InputBox?: React.ComponentType<any>;
  };
  onFilterChange: (f: 'all' | 'popular' | 'local' | 'connected') => void;
  onSetApiKey: (providerId: string, val: string) => void;
  onSetTavilyKeysText: (text: string) => void;
  onSetActiveProvider: (providerId: string) => void;
  onSetBaseUrlOverride: (providerId: string, url: string) => void;
  onTestProvider: (providerId: string) => void;
  onDisconnectProvider: (providerId: string) => void;
  onStartOpenRouterOAuth: () => void;
  onOpenPasteCode: () => void;
  onOpenAbout: () => void;
  onClose: () => void;
}

type LocalProviderTab = 'available' | 'try' | 'all' | 'popular' | 'local';

export const ProvidersOverlay: React.FC<ProvidersOverlayProps> = ({
  apiRef,
  keys,
  activeProviderId,
  filter,
  baseUrlOverrides,
  providerStatus,
  settings,
  authPhase,
  authError,
  uiComponents,
  onFilterChange,
  onSetApiKey,
  onSetTavilyKeysText,
  onSetActiveProvider,
  onSetBaseUrlOverride,
  onTestProvider,
  onDisconnectProvider,
  onStartOpenRouterOAuth,
  onOpenPasteCode,
  onOpenAbout,
  onClose,
}) => {
  const hasKey = (p: ProviderDef) =>
    Boolean(keys[p.id]?.trim() || (p.id === 'custom' && keys['openai-compat']?.trim()));

  const isConnected = (p: ProviderDef) =>
    Boolean(providerStatus[p.id]?.ok || (hasKey(p) && !providerStatus[p.id]?.error));

  const hasConnected = useMemo(
    () => PROVIDER_REGISTRY.some((p) => isConnected(p)),
    [keys, providerStatus],
  );

  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<LocalProviderTab>(() => {
    if (filter === 'popular' || filter === 'local') return filter;
    if (filter === 'connected') return hasConnected ? 'available' : 'try';
    return hasConnected ? 'available' : 'try';
  });
  const [expandedId, setExpandedId] = useState<string | null>(activeProviderId || 'openrouter');
  const [advancedOpenId, setAdvancedOpenId] = useState<string | null>(null);
  const [draftBaseUrl, setDraftBaseUrl] = useState<Record<string, string>>({});
  const [confirmUrlId, setConfirmUrlId] = useState<string | null>(null);

  // Sync when parent explicitly opens overlay with a specific filter
  React.useEffect(() => {
    if (filter === 'popular' || filter === 'local') {
      setActiveTab(filter);
    } else if (filter === 'connected') {
      setActiveTab(hasConnected ? 'available' : 'try');
    }
  }, [filter, hasConnected]);

  // Keep leading tab valid when the user connects or disconnects their only key
  React.useEffect(() => {
    if (hasConnected && activeTab === 'try') setActiveTab('available');
    else if (!hasConnected && activeTab === 'available') setActiveTab('try');
  }, [hasConnected, activeTab]);

  const filterTabs = useMemo<Array<{ id: LocalProviderTab; label: string }>>(() => {
    const lead: { id: LocalProviderTab; label: string } = hasConnected
      ? { id: 'available', label: 'Available' }
      : { id: 'try', label: 'Try' };
    return [
      lead,
      { id: 'all', label: 'All' },
      { id: 'popular', label: 'Popular' },
      { id: 'local', label: 'Local' },
    ];
  }, [hasConnected]);

  const MsButton = uiComponents?.Button;
  const MsInputBox = uiComponents?.InputBox;

  const openExternal = (url: string) => {
    if (!url) return;
    if (apiRef?.env?.openExternal) {
      void apiRef.env.openExternal(url);
    } else if (typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const filteredProviders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PROVIDER_REGISTRY.filter((p) => {
      if (activeTab === 'available' && !isConnected(p)) return false;
      if (activeTab === 'try' && p.id !== 'openrouter' && !p.isLocal) return false;
      if (activeTab === 'popular' && !p.popular) return false;
      if (activeTab === 'local' && !p.isLocal) return false;
      if (!q) return true;
      return (
        p.label.toLowerCase().includes(q) ||
        p.shortLabel.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [activeTab, query, keys, providerStatus]);

  const handleSaveBaseUrl = (p: ProviderDef) => {
    const nextUrl = (draftBaseUrl[p.id] ?? getProviderBaseUrl(p.id, settings, baseUrlOverrides)).trim();
    const curUrl = getProviderBaseUrl(p.id, settings, baseUrlOverrides);
    const shouldConfirm = settings['mono-ai.keys.confirmBaseUrlChange'] !== false;
    if (hasKey(p) && nextUrl !== curUrl && shouldConfirm && confirmUrlId !== p.id) {
      setConfirmUrlId(p.id);
      return;
    }
    onSetBaseUrlOverride(p.id, nextUrl);
    setConfirmUrlId(null);
  };

  const renderStatusText = (p: ProviderDef) => {
    const st = providerStatus[p.id];
    const configured = hasKey(p);
    if (st?.checking) {
      return (
        <span className="mono-ai-status-text" style={S.statusText}>
          <span className="mono-ai-dot run" style={{ ...S.dot, background: dotColor('run') }} /> Testing…
        </span>
      );
    }
    if (st?.ok) {
      return (
        <span className="mono-ai-status-text ok" style={{ ...S.statusText, color: '#3fb950' }}>
          <span className="mono-ai-dot ok" style={{ ...S.dot, background: dotColor('ok') }} /> Connected
        </span>
      );
    }
    if (st?.error) {
      return (
        <span className="mono-ai-status-text err" style={{ ...S.statusText, color: '#ffa198' }}>
          <span className="mono-ai-dot err" style={{ ...S.dot, background: dotColor('err') }} /> {st.authError ? 'Invalid key' : 'Error'}
        </span>
      );
    }
    if (p.isLocal) {
      return (
        <span className="mono-ai-status-text" style={S.statusText}>
          <span className="mono-ai-dot local" style={{ ...S.dot, background: dotColor('local') }} /> Local
        </span>
      );
    }
    if (configured) {
      return (
        <span className="mono-ai-status-text" style={S.statusText}>
          <span className="mono-ai-dot ok" style={{ ...S.dot, background: dotColor('ok') }} /> Key set
        </span>
      );
    }
    return <span className="mono-ai-status-text muted" style={S.statusText}>Not set</span>;
  };

  return (
    <div className="mono-ai-overlay" style={S.overlay} role="dialog" aria-label="AI Providers">
      <div className="mono-ai-header" style={S.header}>
        <div className="mono-ai-header-title" style={S.headerTitle}>
          <AiIcon.key size={13} />
          <span>Providers ({PROVIDER_REGISTRY.length})</span>
        </div>
        <button type="button" className="mono-ai-icon-btn" style={S.iconBtn} onClick={onClose} aria-label="Close Providers">
          <AiIcon.x size={13} />
        </button>
      </div>

      <div className="mono-ai-overlay-body" style={S.overlayBody}>
        <div style={{ fontSize: '10.5px', color: 'var(--ms-text-faded, #858585)' }}>
          Keys are stored locally via <code>mscode.secrets</code> (lightweight obfuscation until Keystore lands).{' '}
          <button type="button" className="mono-ai-link-btn" style={S.linkBtn} onClick={onOpenAbout}>
            Details
          </button>
        </div>

        {/* Search */}
        {MsInputBox ? (
          <MsInputBox
            placeholder="Search OpenRouter, Grok, Claude, Gemini, HF, Ollama…"
            value={query}
            onChange={setQuery}
          />
        ) : (
          <input
            type="text"
            className="mono-ai-input"
            style={S.input}
            placeholder="Search providers…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}

        {/* Filter segmented tabs */}
        <div className="mono-ai-filter-bar" style={S.filterBar} role="tablist" aria-label="Filter providers">
          {filterTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`mono-ai-filter-tab ${active ? 'active' : ''}`}
                style={active ? { ...S.filterTab, ...S.filterTabActive } : S.filterTab}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'available' || tab.id === 'try') onFilterChange('connected');
                  else onFilterChange(tab.id);
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Provider list */}
        <div className="mono-ai-provider-list" style={S.providerList}>
          {filteredProviders.map((p) => {
            const isOpen = expandedId === p.id;
            const isDefault = activeProviderId === p.id;
            const configured = hasKey(p);
            const st = providerStatus[p.id];
            const keyVal = keys[p.id] || (p.id === 'custom' ? keys['openai-compat'] || '' : '');
            const currentBaseUrl = draftBaseUrl[p.id] ?? getProviderBaseUrl(p.id, settings, baseUrlOverrides);
            const apiKeyMethod = p.authMethods.find((m) => m.type === 'apiKey') as
              | { type: 'apiKey'; keyUrl?: string; placeholder: string; hint?: string }
              | undefined;
            const hasOAuth = p.authMethods.some((m) => m.type === 'oauth-pkce');

            return (
              <div
                key={p.id}
                className={`mono-ai-provider-item ${isDefault ? 'is-active' : ''}`}
                style={isDefault ? { ...S.providerItem, ...S.providerItemActive } : S.providerItem}
              >
                <button
                  type="button"
                  className="mono-ai-provider-head"
                  style={S.providerHead}
                  onClick={() => setExpandedId(isOpen ? null : p.id)}
                  aria-expanded={isOpen}
                >
                  <div className="mono-ai-provider-head-left" style={S.providerHeadLeft}>
                    <span className="mono-ai-provider-name" style={S.providerName}>{p.label}</span>
                    {isDefault && <span className="mono-ai-provider-default" style={S.providerDefault}>· Active</span>}
                  </div>
                  <div className="mono-ai-provider-head-right" style={S.providerHeadRight}>
                    {renderStatusText(p)}
                    {isOpen ? <AiIcon.chevronDown size={11} /> : <AiIcon.chevronRight size={11} />}
                  </div>
                </button>

                {isOpen && (
                  <div className="mono-ai-provider-body" style={S.providerBody}>
                    <div className="mono-ai-provider-desc" style={S.providerDesc}>{p.description}</div>

                    {hasOAuth && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {MsButton ? (
                          <MsButton
                            variant="type2"
                            fullWidth
                            customStyle={S.msBtnPrimaryCustom}
                            disabled={authPhase === 'waiting_browser' || authPhase === 'exchanging'}
                            onClick={onStartOpenRouterOAuth}
                          >
                            {configured ? 'Reconnect with OpenRouter' : 'Continue with OpenRouter'}
                          </MsButton>
                        ) : (
                          <button
                            type="button"
                            className="mono-ai-btn primary"
                            style={{ ...S.btnPrimary, width: '100%' }}
                            disabled={authPhase === 'waiting_browser' || authPhase === 'exchanging'}
                            onClick={onStartOpenRouterOAuth}
                          >
                            {configured ? 'Reconnect with OpenRouter' : 'Continue with OpenRouter'}
                          </button>
                        )}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                          <button type="button" className="mono-ai-link-btn" style={S.linkBtn} onClick={onOpenPasteCode}>
                            Paste auth code
                          </button>
                          {configured && (
                            <button
                              type="button"
                              className="mono-ai-link-btn"
                              style={S.linkBtn}
                              onClick={() => openExternal(OPENROUTER_KEYS_DASHBOARD_URL)}
                            >
                              Revoke on OpenRouter
                            </button>
                          )}
                        </div>
                        {authError && authPhase === 'error' && (
                          <div className="mono-ai-inline-error" style={S.inlineError}>{authError}</div>
                        )}
                      </div>
                    )}

                    {/* API Key input */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                        <span style={{ fontSize: '10.5px', fontWeight: 500, color: 'var(--ms-text-faded, #858585)' }}>
                          {p.isLocal ? 'API Key (optional)' : 'API Key'}
                        </span>
                        {(apiKeyMethod?.keyUrl || p.keyUrl) && (
                          <button
                            type="button"
                            className="mono-ai-link-btn"
                            style={S.linkBtn}
                            onClick={() => openExternal(apiKeyMethod?.keyUrl || p.keyUrl || '')}
                          >
                            Get key
                          </button>
                        )}
                      </div>
                      {MsInputBox ? (
                        <MsInputBox
                          type="password"
                          placeholder={apiKeyMethod?.placeholder || `Enter ${p.shortLabel} API key…`}
                          value={keyVal}
                          onChange={(val: string) => onSetApiKey(p.id, val)}
                        />
                      ) : (
                        <input
                          type="password"
                          className="mono-ai-input"
                          style={S.input}
                          placeholder={apiKeyMethod?.placeholder || `Enter ${p.shortLabel} API key…`}
                          value={keyVal}
                          onChange={(e) => onSetApiKey(p.id, e.target.value)}
                        />
                      )}
                      {apiKeyMethod?.hint && (
                        <div style={{ fontSize: '10px', color: 'var(--ms-text-faded, #858585)' }}>{apiKeyMethod.hint}</div>
                      )}
                    </div>

                    {/* OpenRouter key usage/limit readout from GET /api/v1/key */}
                    {p.id === 'openrouter' && st?.ok && (st.usageUsd !== undefined || st.limitRemainingUsd !== null) && (
                      <div className="mono-ai-key-meta" style={{ fontSize: '10.5px', color: 'var(--ms-text-faded, #858585)' }}>
                        Usage: ${(st.usageUsd ?? 0).toFixed(4)}
                        {typeof st.limitRemainingUsd === 'number'
                          ? ` · Remaining limit: $${st.limitRemainingUsd.toFixed(2)}`
                          : st.isFreeTier
                            ? ' · Free tier'
                            : ''}
                      </div>
                    )}

                    {st?.error && (
                      <div className="mono-ai-inline-error" style={S.inlineError}>{st.error}</div>
                    )}

                    {/* Action row */}
                    <div className="mono-ai-provider-actions" style={S.providerActions}>
                      <button
                        type="button"
                        className="mono-ai-btn-tiny"
                        style={S.btnTiny}
                        onClick={() => onTestProvider(p.id)}
                        disabled={st?.checking}
                      >
                        {st?.checking ? 'Testing…' : 'Test'}
                      </button>
                      {!isDefault && (
                        <button
                          type="button"
                          className="mono-ai-btn-tiny"
                          style={S.btnTiny}
                          onClick={() => onSetActiveProvider(p.id)}
                        >
                          Use as default
                        </button>
                      )}
                      {configured && (
                        <button
                          type="button"
                          className="mono-ai-btn-tiny danger"
                          style={S.btnTinyDanger}
                          onClick={() => onDisconnectProvider(p.id)}
                        >
                          Disconnect
                        </button>
                      )}
                      <button
                        type="button"
                        className="mono-ai-link-btn"
                        style={{ ...S.linkBtn, marginLeft: 'auto', fontSize: '10.5px' }}
                        onClick={() => setAdvancedOpenId(advancedOpenId === p.id ? null : p.id)}
                      >
                        {advancedOpenId === p.id ? 'Hide URL' : 'Advanced'}
                      </button>
                    </div>

                    {advancedOpenId === p.id && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '4px', borderTop: `1px solid ${BORDER}` }}>
                        <span style={{ fontSize: '10px', color: 'var(--ms-text-faded, #858585)' }}>Base URL</span>
                        {MsInputBox ? (
                          <MsInputBox
                            placeholder={p.baseUrl || 'https://your-endpoint/v1'}
                            value={currentBaseUrl}
                            onChange={(val: string) => {
                              setDraftBaseUrl((prev) => ({ ...prev, [p.id]: val }));
                              setConfirmUrlId(null);
                            }}
                          />
                        ) : (
                          <input
                            type="text"
                            className="mono-ai-input"
                            style={S.input}
                            placeholder={p.baseUrl || 'https://your-endpoint/v1'}
                            value={currentBaseUrl}
                            onChange={(e) => {
                              setDraftBaseUrl((prev) => ({ ...prev, [p.id]: e.target.value }));
                              setConfirmUrlId(null);
                            }}
                          />
                        )}
                        {confirmUrlId === p.id && (
                          <div className="mono-ai-inline-error" style={S.inlineError}>
                            Changing Base URL will send your stored key to a new host. Confirm to continue.
                          </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                          <button type="button" className="mono-ai-btn-tiny" style={S.btnTiny} onClick={() => handleSaveBaseUrl(p)}>
                            {confirmUrlId === p.id ? 'Confirm & Save URL' : 'Save URL'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {filteredProviders.length === 0 && (
            <div style={{ fontSize: '11px', color: 'var(--ms-text-faded, #858585)', padding: '12px 4px', textAlign: 'center' }}>
              No providers match "{query}".
            </div>
          )}
        </div>

        {/* Tavily Pool */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: '3px', fontSize: '11px', minWidth: 0, maxWidth: '100%', paddingTop: '6px', borderTop: `1px solid ${BORDER}` }}>
          <span style={{ fontWeight: 600 }}>Tavily Web Search Key Pool (one key per line)</span>
          <textarea
            className="mono-ai-input"
            style={{ ...S.input, minHeight: '56px', resize: 'vertical' }}
            placeholder={'tvly-key-1\ntvly-key-2'}
            value={keys.tavily || ''}
            onChange={(e) => onSetTavilyKeysText(e.target.value)}
          />
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          {MsButton ? (
            <MsButton variant="type2" narrow customStyle={S.msBtnCompactCustom} onClick={onClose}>Done</MsButton>
          ) : (
            <button type="button" className="mono-ai-btn primary" style={S.btnPrimary} onClick={onClose}>Done</button>
          )}
        </div>
      </div>
    </div>
  );
};

