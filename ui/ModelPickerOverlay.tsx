// Live searchable Model Picker overlay with Available / Try tabs:
// - `Available` appears first when at least one provider has a connected API key (or is local).
// - `Try` appears first ONLY when zero provider keys are connected (hidden once Available exists).
// - Keeps strict provider clarity without leaking unrelated providers into active chat.

import React, { useEffect, useMemo, useState } from 'react';
import type { ModelSpec } from '../types';
import { isFreeModel } from '../providers/catalog';
import { getProviderDef, isProviderLocal } from '../providers/registry';
import { AiIcon } from './icons';
import { S } from './inlineStyles';

type ModelFilter = 'available' | 'try' | 'all' | 'free' | 'tools' | 'vision' | 'reasoning';

interface ModelPickerOverlayProps {
  models: ModelSpec[];
  selectedModelId: string;
  activeProviderId: string;
  keys: Record<string, string>;
  providerStatus: Record<string, { ok?: boolean; checking?: boolean; error?: string }>;
  pinnedModelIds: string[];
  catalogLoading: boolean;
  catalogLastUpdated: number;
  uiComponents?: {
    InputBox?: React.ComponentType<any>;
  };
  onSelectModel: (model: ModelSpec) => void;
  onTogglePin: (modelId: string) => void;
  onOpenProviders: () => void;
  onRefresh: () => void;
  onClose: () => void;
}

function formatCtx(ctx: number): string {
  if (!ctx || ctx <= 0) return '';
  if (ctx >= 1_000_000) return `${(ctx / 1_000_000).toFixed(ctx % 1_000_000 === 0 ? 0 : 1)}M`;
  return `${Math.round(ctx / 1000)}k`;
}

function formatPrice(m: ModelSpec): string {
  if (isFreeModel(m)) return 'Free';
  if (m.id === 'openrouter/auto') return 'Auto routing';
  if (m.priceInPerM === 0 && m.priceOutPerM === 0) return 'Provider rate';
  return `$${m.priceInPerM}/$${m.priceOutPerM}`;
}

export const ModelPickerOverlay: React.FC<ModelPickerOverlayProps> = ({
  models,
  selectedModelId,
  activeProviderId,
  keys,
  providerStatus,
  pinnedModelIds,
  catalogLoading,
  catalogLastUpdated,
  uiComponents,
  onSelectModel,
  onTogglePin,
  onOpenProviders,
  onRefresh,
  onClose,
}) => {
  const connectedProviderIds = useMemo(() => {
    const ids = new Set<string>();
    for (const m of models) {
      const pid = String(m.provider);
      const hasKey = Boolean(keys[pid]?.trim() || (pid === 'custom' && keys['openai-compat']?.trim()));
      const verified = Boolean(providerStatus[pid]?.ok);
      if (verified || (hasKey && !providerStatus[pid]?.error) || isProviderLocal(pid)) {
        // Only treat paid cloud providers with a saved/verified key as Available (local keyless excluded unless user configured)
        if (verified || hasKey) {
          ids.add(pid);
        }
      }
    }
    return ids;
  }, [models, keys, providerStatus]);

  const hasAvailable = connectedProviderIds.size > 0;

  const tabs = useMemo<Array<{ id: ModelFilter; label: string }>>(() => {
    const lead: { id: ModelFilter; label: string } = hasAvailable
      ? { id: 'available', label: 'Available' }
      : { id: 'try', label: 'Try' };
    return [
      lead,
      { id: 'all', label: 'All' },
      { id: 'free', label: 'Free' },
      { id: 'tools', label: 'Tools' },
      { id: 'vision', label: 'Vision' },
      { id: 'reasoning', label: 'Reasoning' },
    ];
  }, [hasAvailable]);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ModelFilter>(hasAvailable ? 'available' : 'try');
  const MsInputBox = uiComponents?.InputBox;

  // Keep active tab valid when Available/Try toggles after connecting or disconnecting a key
  useEffect(() => {
    if (hasAvailable && filter === 'try') setFilter('available');
    else if (!hasAvailable && filter === 'available') setFilter('try');
  }, [hasAvailable, filter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = models.filter((m) => {
      const pid = String(m.provider);
      if (filter === 'available' && !connectedProviderIds.has(pid)) return false;
      if (filter === 'try' && !isFreeModel(m) && !m.isFree && m.id !== 'openrouter/free' && pid !== 'ollama' && pid !== 'lmstudio') {
        return false;
      }
      if (filter === 'free' && !isFreeModel(m)) return false;
      if (filter === 'tools' && !m.tools) return false;
      if (filter === 'vision' && !m.vision) return false;
      if (filter === 'reasoning' && !m.reasoning) return false;
      if (!q) return true;
      const provLabel = getProviderDef(pid)?.label || pid;
      return (
        m.label.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        pid.toLowerCase().includes(q) ||
        provLabel.toLowerCase().includes(q)
      );
    });

    return list
      .slice()
      .sort((a, b) => {
        const aPin = pinnedModelIds.includes(a.id) ? 0 : 1;
        const bPin = pinnedModelIds.includes(b.id) ? 0 : 1;
        if (aPin !== bPin) return aPin - bPin;

        const aProv = String(a.provider) === String(activeProviderId) ? 0 : 1;
        const bProv = String(b.provider) === String(activeProviderId) ? 0 : 1;
        if (aProv !== bProv) return aProv - bProv;

        const aConn = connectedProviderIds.has(String(a.provider)) ? 0 : 1;
        const bConn = connectedProviderIds.has(String(b.provider)) ? 0 : 1;
        if (aConn !== bConn) return aConn - bConn;

        const aFree = isFreeModel(a) ? 0 : 1;
        const bFree = isFreeModel(b) ? 0 : 1;
        if (aFree !== bFree) return aFree - bFree;

        return a.label.localeCompare(b.label);
      })
      .slice(0, 120);
  }, [models, query, filter, pinnedModelIds, activeProviderId, connectedProviderIds]);

  const updatedLabel = catalogLastUpdated
    ? `Updated ${new Date(catalogLastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : 'Seed catalog';

  return (
    <div className="mono-ai-overlay" style={S.overlay} role="dialog" aria-label="Select Model">
      <div className="mono-ai-header" style={S.header}>
        <div className="mono-ai-header-title" style={S.headerTitle}>
          <AiIcon.sparkle size={13} />
          <span>Select Model</span>
        </div>
        <div className="mono-ai-header-actions" style={S.headerActions}>
          <button
            type="button"
            className="mono-ai-btn-tiny"
            style={S.btnTiny}
            onClick={onOpenProviders}
            title="Manage API Keys & Providers"
          >
            Keys
          </button>
          <button
            type="button"
            className="mono-ai-btn-tiny"
            style={S.btnTiny}
            onClick={onRefresh}
            disabled={catalogLoading}
            title="Refresh model catalog"
          >
            {catalogLoading ? '…' : 'Refresh'}
          </button>
          <button type="button" className="mono-ai-icon-btn" style={S.iconBtn} onClick={onClose} aria-label="Close">
            <AiIcon.x size={13} />
          </button>
        </div>
      </div>

      <div className="mono-ai-overlay-body" style={S.overlayBody}>
        {MsInputBox ? (
          <MsInputBox
            placeholder="Search models…"
            value={query}
            onChange={setQuery}
          />
        ) : (
          <input
            type="text"
            className="mono-ai-input"
            style={S.input}
            placeholder="Search models…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}

        <div className="mono-ai-filter-bar" style={{ ...S.filterBar, overflowX: 'auto' }} role="tablist" aria-label="Filter models">
          {tabs.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`mono-ai-filter-tab ${active ? 'active' : ''}`}
                style={{ ...S.filterTab, ...(active ? S.filterTabActive : {}) }}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div style={{ fontSize: '10px', color: 'var(--ms-text-faded)' }}>
          {filtered.length} shown · {hasAvailable ? `${connectedProviderIds.size} connected` : 'No API key connected'} · {updatedLabel}
        </div>

        <div className="mono-ai-provider-list" style={S.providerList}>
          {filtered.map((m) => {
            const isSelected = m.id === selectedModelId && String(m.provider) === String(activeProviderId);
            const isPinned = pinnedModelIds.includes(m.id);
            const provDef = getProviderDef(String(m.provider));
            const metaParts = [
              provDef?.shortLabel || String(m.provider),
              formatCtx(m.contextWindow) ? `${formatCtx(m.contextWindow)} ctx` : '',
              formatPrice(m),
            ].filter(Boolean);

            return (
              <div
                key={`${m.provider}:${m.id}`}
                className={`mono-ai-model-row ${isSelected ? 'is-active' : ''}`}
                style={{ ...S.modelRow, ...(isSelected ? S.providerItemActive : {}) }}
                onClick={() => onSelectModel(m)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectModel(m);
                  }
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="mono-ai-provider-name" style={S.providerName}>
                    {isPinned ? '★ ' : ''}{m.label}
                  </div>
                  <div className="mono-ai-model-meta" style={S.modelMeta}>
                    {metaParts.join(' · ')}
                  </div>
                </div>
                <button
                  type="button"
                  className="mono-ai-btn-tiny"
                  style={S.btnTiny}
                  title={isPinned ? 'Unpin model' : 'Pin model'}
                  onClick={(e) => {
                    e.stopPropagation();
                    onTogglePin(m.id);
                  }}
                >
                  {isPinned ? 'Unpin' : 'Pin'}
                </button>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div style={{ fontSize: '11px', color: 'var(--ms-text-faded)', padding: '12px 4px', textAlign: 'center' }}>
              No models match the current filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
