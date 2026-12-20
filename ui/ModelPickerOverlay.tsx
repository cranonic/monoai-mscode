// Live searchable Model Picker overlay with Free/Tools/Vision/Reasoning filters,
// pinned favorites, unboxed price/context metadata, and manual catalog refresh.

import React, { useMemo, useState } from 'react';
import type { ModelSpec } from '../types';
import { isFreeModel } from '../providers/catalog';
import { AiIcon } from './icons';
import { S } from './inlineStyles';

type ModelFilter = 'all' | 'free' | 'tools' | 'vision' | 'reasoning';

interface ModelPickerOverlayProps {
  models: ModelSpec[];
  selectedModelId: string;
  activeProviderId: string;
  pinnedModelIds: string[];
  catalogLoading: boolean;
  catalogLastUpdated: number;
  uiComponents?: {
    InputBox?: React.ComponentType<any>;
  };
  onSelectModel: (model: ModelSpec) => void;
  onTogglePin: (modelId: string) => void;
  onRefresh: () => void;
  onClose: () => void;
}

const FILTERS: Array<{ id: ModelFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'free', label: 'Free' },
  { id: 'tools', label: 'Tools' },
  { id: 'vision', label: 'Vision' },
  { id: 'reasoning', label: 'Reasoning' },
];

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
  pinnedModelIds,
  catalogLoading,
  catalogLastUpdated,
  uiComponents,
  onSelectModel,
  onTogglePin,
  onRefresh,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ModelFilter>('all');
  const MsInputBox = uiComponents?.InputBox;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = models.filter((m) => {
      if (filter === 'free' && !isFreeModel(m)) return false;
      if (filter === 'tools' && !m.tools) return false;
      if (filter === 'vision' && !m.vision) return false;
      if (filter === 'reasoning' && !m.reasoning) return false;
      if (!q) return true;
      return (
        m.label.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        String(m.provider).toLowerCase().includes(q)
      );
    });

    // Sort: pinned first, then active provider, then openrouter/auto & free, then alphabetical
    return list
      .slice()
      .sort((a, b) => {
        const aPin = pinnedModelIds.includes(a.id) ? 0 : 1;
        const bPin = pinnedModelIds.includes(b.id) ? 0 : 1;
        if (aPin !== bPin) return aPin - bPin;

        const aAuto = a.id === 'openrouter/auto' ? 0 : 1;
        const bAuto = b.id === 'openrouter/auto' ? 0 : 1;
        if (aAuto !== bAuto) return aAuto - bAuto;

        const aProv = a.provider === activeProviderId ? 0 : 1;
        const bProv = b.provider === activeProviderId ? 0 : 1;
        if (aProv !== bProv) return aProv - bProv;

        const aFree = isFreeModel(a) ? 0 : 1;
        const bFree = isFreeModel(b) ? 0 : 1;
        if (aFree !== bFree) return aFree - bFree;

        return a.label.localeCompare(b.label);
      })
      .slice(0, 120);
  }, [models, query, filter, pinnedModelIds, activeProviderId]);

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
            onClick={onRefresh}
            disabled={catalogLoading}
            title="Refresh live OpenRouter model catalog"
          >
            {catalogLoading ? 'Refreshing…' : 'Refresh'}
          </button>
          <button type="button" className="mono-ai-icon-btn" style={S.iconBtn} onClick={onClose} aria-label="Close">
            <AiIcon.x size={13} />
          </button>
        </div>
      </div>

      <div className="mono-ai-overlay-body" style={S.overlayBody}>
        {MsInputBox ? (
          <MsInputBox
            placeholder="Search models (e.g. free, claude, gpt, grok, deepseek)…"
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

        <div className="mono-ai-filter-bar" style={S.filterBar} role="tablist" aria-label="Filter models">
          {FILTERS.map((f) => {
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
          {filtered.length} shown · {updatedLabel}
        </div>

        <div className="mono-ai-provider-list" style={S.providerList}>
          {filtered.map((m) => {
            const isSelected = m.id === selectedModelId;
            const isPinned = pinnedModelIds.includes(m.id);
            const metaParts = [
              String(m.provider),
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
              No models match the current filters.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
