export interface FxDebugState {
  tier: string;
  fx: string;
  govStep: string;
  scrollP95Ms: number;
  scrollLoafs: number;
  blurAreaPct: number;
  aliveReadyMs: number | null;
}

let hudEl: HTMLElement | null = null;

export function mountOrUpdateFxHud(state: FxDebugState): void {
  if (typeof document === 'undefined') return;
  if (!hudEl || !document.body.contains(hudEl)) {
    hudEl = document.getElementById('fx-debug-hud');
    if (!hudEl) {
      hudEl = document.createElement('aside');
      hudEl.id = 'fx-debug-hud';
      hudEl.setAttribute('aria-hidden', 'true');
      hudEl.style.cssText =
        'position:fixed;bottom:4.5rem;left:0.75rem;z-index:9990;pointer-events:none;' +
        'font:600 11px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace;' +
        'background:rgba(5,19,14,0.92);color:#d6f7e8;border:1px solid rgba(110,212,170,0.38);' +
        'border-radius:0.5rem;padding:0.4rem 0.6rem;max-width:calc(100vw - 1.5rem);' +
        'box-shadow:0 8px 24px rgba(0,0,0,0.45);';
      document.body.appendChild(hudEl);
    }
  }
  const p95Str = state.scrollP95Ms > 0 ? `${state.scrollP95Ms.toFixed(1)}ms` : '--';
  hudEl.textContent =
    `perf=${state.tier} fx=${state.fx || '-'} gov=${state.govStep} | ` +
    `p95=${p95Str} LoAF=${state.scrollLoafs} blur=${state.blurAreaPct.toFixed(1)}%/25%`;
}

export function unmountFxHud(): void {
  if (hudEl && hudEl.parentNode) {
    hudEl.parentNode.removeChild(hudEl);
  }
  hudEl = null;
}
