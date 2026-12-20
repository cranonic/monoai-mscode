// Explorer / MonoEditor-style suggestion list for `/` slash commands and `@` file mentions.
// Uses MS Code's native `mscode.ui.components.SuggestPalette` when available, with a matching inline fallback.

import React, { useMemo } from 'react';
import { AiIcon } from './icons';
import type { ComposerSuggestion } from './suggestHelpers';
export {
  SLASH_COMMANDS,
  matchFuzzy,
  getSlashSuggestions,
  getMentionToken,
  getMentionSuggestions,
  type ComposerSuggestion,
} from './suggestHelpers';

function renderIcon(kind: ComposerSuggestion['icon']) {
  switch (kind) {
    case 'sparkle': return <AiIcon.sparkle size={12} />;
    case 'key': return <AiIcon.key size={12} />;
    case 'history': return <AiIcon.history size={12} />;
    case 'settings': return <AiIcon.settings size={12} />;
    case 'globe': return <AiIcon.globe size={12} />;
    case 'tool': return <AiIcon.tool size={12} />;
    case 'file':
    case 'folder':
      return <AiIcon.file size={12} />;
    default:
      return <AiIcon.terminal size={12} />;
  }
}

function renderHighlighted(label: string, indices: number[]) {
  if (!indices || indices.length === 0) return label;
  const set = new Set(indices);
  return (
    <>
      {Array.from(label).map((ch, idx) =>
        set.has(idx) ? (
          <span key={idx} className="mono-ai-suggest-match">{ch}</span>
        ) : (
          <React.Fragment key={idx}>{ch}</React.Fragment>
        ),
      )}
    </>
  );
}

export const SlashSuggestPopup: React.FC<{
  open: boolean;
  items: ComposerSuggestion[];
  selectedIndex: number;
  anchorRef: React.RefObject<HTMLElement | null>;
  uiComponents?: { SuggestPalette?: React.ComponentType<any> };
  footerHint?: string;
  onSelectIndex: (idx: number) => void;
  onAccept: (item: ComposerSuggestion) => void;
}> = ({ open, items, selectedIndex, anchorRef, uiComponents, footerHint = 'Tab to insert · Enter to run', onSelectIndex, onAccept }) => {
  const MsSuggestPalette = uiComponents?.SuggestPalette;

  const paletteItems = useMemo(
    () =>
      items.map((it) => ({
        id: it.id,
        label: it.label,
        description: it.description,
        detail: it.detail,
        icon: renderIcon(it.icon),
        matchIndices: it.matchIndices,
        insertText: it.insertText,
      })),
    [items],
  );

  if (!open || items.length === 0) return null;

  if (MsSuggestPalette) {
    return (
      <MsSuggestPalette
        open={open}
        items={paletteItems}
        selectedIndex={selectedIndex}
        anchorRef={anchorRef}
        placement="top"
        footerHint={footerHint}
        ariaLabel="Mono AI suggestions"
        onSelectIndex={onSelectIndex}
        onAccept={(_pItem: any, idx: number) => {
          const item = items[idx];
          if (item) onAccept(item);
        }}
      />
    );
  }

  const safeIdx = Math.max(0, Math.min(selectedIndex, items.length - 1));
  return (
    <div className="mono-ai-suggest-widget" role="listbox" aria-label="Mono AI suggestions">
      <div className="mono-ai-suggest-list">
        {items.map((item, idx) => {
          const active = idx === safeIdx;
          return (
            <div
              key={item.id}
              role="option"
              aria-selected={active}
              className={`mono-ai-suggest-row${active ? ' is-focused' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onPointerDown={(e) => e.preventDefault()}
              onMouseEnter={() => onSelectIndex(idx)}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onAccept(item);
              }}
            >
              <span className="mono-ai-suggest-icon">{renderIcon(item.icon)}</span>
              <span className="mono-ai-suggest-main">
                <span className="mono-ai-suggest-label">{renderHighlighted(item.label, item.matchIndices)}</span>
                <span className="mono-ai-suggest-desc">{item.description}</span>
              </span>
              <span className="mono-ai-suggest-detail">{item.detail}</span>
            </div>
          );
        })}
      </div>
      <div className="mono-ai-suggest-footer">
        <span>
          <AiIcon.sparkle size={11} />
          <span>{footerHint}</span>
        </span>
        <span className="mono-ai-suggest-count">{safeIdx + 1}/{items.length}</span>
      </div>
    </div>
  );
};
