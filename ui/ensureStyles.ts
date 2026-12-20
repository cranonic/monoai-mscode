// Shared stylesheet injector for the standalone Mono AI extension.
// Ensures `<style id="ms-ext-css-mono.ai">` exists and stays populated even if
// the host loaded an empty/stale companion CSS file before activate().

import { MONO_AI_EXT_ID } from '../manifest';

declare const __MONO_AI_CSS__: string | undefined;

export const MONO_AI_STYLE_ID = `ms-ext-css-${MONO_AI_EXT_ID}`;

let ownedStyleEl: HTMLStyleElement | null = null;

function readBundledCss(): string {
  return typeof __MONO_AI_CSS__ === 'string' ? __MONO_AI_CSS__ : '';
}

export function ensureMonoAiStyles(): void {
  if (typeof document === 'undefined' || !document.head?.appendChild) return;
  const css = readBundledCss();
  if (!css) return;

  const existing = document.getElementById(MONO_AI_STYLE_ID) as HTMLStyleElement | null;
  if (existing) {
    if (!existing.textContent || existing.textContent !== css) {
      existing.textContent = css;
    }
    if (!existing.getAttribute('data-mscode-ext')) {
      existing.setAttribute('data-mscode-ext', MONO_AI_EXT_ID);
    }
    return;
  }

  const style = document.createElement('style');
  style.id = MONO_AI_STYLE_ID;
  style.setAttribute('data-mscode-ext', MONO_AI_EXT_ID);
  style.textContent = css;
  document.head.appendChild(style);
  ownedStyleEl = style;
}

export function removeMonoAiStyles(): void {
  if (ownedStyleEl) {
    ownedStyleEl.remove();
    ownedStyleEl = null;
  }
}
