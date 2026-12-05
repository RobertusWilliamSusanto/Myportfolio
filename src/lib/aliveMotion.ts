import type { FxDebugState } from './fxDebugHud';

export interface AliveBridge {
  getPerfTier: () => 'full' | 'rich' | 'lite';
  getPerfPref: () => string;
  isMotionReduced: () => boolean;
  onDowngradeToLite: () => void;
}

export interface AliveStateSummary {
  fx: string;
  governorLevel: number;
  govStep: string;
  filteredAreaPct: number;
  aliveReadyMs: number;
  hudLoaded: boolean;
}

declare global {
  interface Window {
    __aliveReadyMs?: number;
  }
}

const MAX_BLUR_AREA_RATIO = 0.25;
const MAX_FRAME_WINDOW = 120;

let activeBridge: AliveBridge | null = null;
let initialized = false;
let destroyed = false;
let currentGovLevel = 0; // 0=none, 1=step1 (fx3->2 or fx2->1), 2=step2 (fx->1), 3=lite
let activeFilteredAreaPx = 0;
let hudMod: typeof import('./fxDebugHud') | null = null;
let blurObserver: IntersectionObserver | null = null;
let ambientObserver: IntersectionObserver | null = null;
let govScrollHandler: (() => void) | null = null;
let govLoafObs: PerformanceObserver | null = null;
let govIdleTimer = 0;
let govRafId = 0;
let visibilityHandler: (() => void) | null = null;
let syncLenis: import('lenis').default | null = null;
let syncRafId = 0;
let syncTouching = false;
let syncTeardown: (() => void) | null = null;

const slidingFrameDeltas: number[] = [];
let totalScrollLoafs = 0;
let burstLoafs = 0;

function isDebugHudEnabled(): boolean {
  try {
    return new URLSearchParams(window.location.search).get('fx-debug') === '1';
  } catch {
    return false;
  }
}

function viewportAreaPx(): number {
  return Math.max(1, window.innerWidth * window.innerHeight);
}

function currentFx(): string {
  return document.documentElement.getAttribute('data-fx') || '1';
}

function getGovStepLabel(): string {
  const tier = document.documentElement.getAttribute('data-perf') || 'lite';
  if (tier === 'lite' && currentGovLevel >= 3) return 'lite';
  if (currentGovLevel === 0) return 'ok';
  return `fx${currentFx()}(g${currentGovLevel})`;
}

function computeRollingP95(): number {
  if (slidingFrameDeltas.length === 0) return 0;
  const sorted = [...slidingFrameDeltas].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(0.95 * sorted.length) - 1));
  return sorted[idx];
}

function emitHud(): void {
  if (!hudMod || destroyed) return;
  const state: FxDebugState = {
    tier: document.documentElement.getAttribute('data-perf') || 'lite',
    fx: currentFx(),
    govStep: getGovStepLabel(),
    scrollP95Ms: computeRollingP95(),
    scrollLoafs: totalScrollLoafs,
    blurAreaPct: (activeFilteredAreaPx / viewportAreaPx()) * 100,
    aliveReadyMs: window.__aliveReadyMs ?? null
  };
  hudMod.mountOrUpdateFxHud(state);
}

async function ensureDebugHud(): Promise<void> {
  if (!isDebugHudEnabled() || hudMod) return;
  try {
    hudMod = await import('./fxDebugHud');
    emitHud();
  } catch {}
}

export function getAliveSummary(): AliveStateSummary {
  return {
    fx: currentFx(),
    governorLevel: currentGovLevel,
    govStep: getGovStepLabel(),
    filteredAreaPct: Number(((activeFilteredAreaPx / viewportAreaPx()) * 100).toFixed(1)),
    aliveReadyMs: window.__aliveReadyMs ?? 0,
    hudLoaded: Boolean(hudMod)
  };
}

function persistGovFx(val: '2' | '1' | 'lite', numericLevel: number): void {
  try {
    sessionStorage.setItem('perf_gov_fx', val);
    sessionStorage.setItem('perf_gov_level', String(numericLevel));
  } catch {}
}

export function stepGovernorDowngrade(persist = true): void {
  const tier = document.documentElement.getAttribute('data-perf') || 'lite';
  if (tier !== 'rich') return;
  const fx = currentFx();
  if (fx === '3') {
    currentGovLevel = Math.max(currentGovLevel, 1);
    document.documentElement.setAttribute('data-fx', '2');
    if (persist) persistGovFx('2', 1);
  } else if (fx === '2') {
    currentGovLevel = Math.max(currentGovLevel, 2);
    document.documentElement.setAttribute('data-fx', '1');
    document.documentElement.setAttribute('data-rich-noblur', '1');
    if (persist) persistGovFx('1', 2);
  } else {
    currentGovLevel = 3;
    document.documentElement.setAttribute('data-perf', 'lite');
    document.documentElement.removeAttribute('data-fx');
    document.documentElement.setAttribute('data-rich-noblur', '1');
    document.documentElement.setAttribute('data-rich-noparallax', '1');
    if (persist) persistGovFx('lite', 3);
    teardownAliveMotion(false);
    activeBridge?.onDowngradeToLite();
  }
  emitHud();
}

export function applyExplicitGovernorLevel(level: 0 | 1 | 2 | 3): void {
  if (level === 0) {
    currentGovLevel = 0;
    try {
      sessionStorage.removeItem('perf_gov_fx');
      sessionStorage.removeItem('perf_gov_level');
    } catch {}
    document.documentElement.removeAttribute('data-rich-noblur');
    document.documentElement.removeAttribute('data-rich-noparallax');
    emitHud();
    return;
  }
  if (level === 1 && currentFx() === '3') {
    stepGovernorDowngrade(true);
    return;
  }
  if (level === 1 || level === 2) {
    currentGovLevel = level;
    document.documentElement.setAttribute('data-fx', '1');
    document.documentElement.setAttribute('data-rich-noblur', '1');
    if (level >= 2) document.documentElement.setAttribute('data-rich-noparallax', '1');
    persistGovFx('1', level);
    emitHud();
    return;
  }
  currentGovLevel = 3;
  document.documentElement.setAttribute('data-perf', 'lite');
  document.documentElement.removeAttribute('data-fx');
  document.documentElement.setAttribute('data-rich-noblur', '1');
  document.documentElement.setAttribute('data-rich-noparallax', '1');
  persistGovFx('lite', 3);
  teardownAliveMotion(false);
  activeBridge?.onDowngradeToLite();
  emitHud();
}

function setupChildBlurObserver(): void {
  if (typeof IntersectionObserver !== 'function') return;
  const fx = currentFx();
  if (fx !== '2' && fx !== '3') return;

  // Compact Class B child elements: kickers, badges, icons/headings — never whole sections or large elements
  const selector =
    fx === '3'
      ? '.fx-blur-target, .card-interactive'
      : '.fx-blur-target';
  const targets = Array.from(document.querySelectorAll<HTMLElement>(selector));
  const mediaEls = Array.from(document.querySelectorAll<HTMLElement>('.fx-media-reveal'));
  if (targets.length === 0 && mediaEls.length === 0) return;

  try {
    blurObserver = new IntersectionObserver(
      (entries, observer) => {
        const vpArea = viewportAreaPx();
        const maxSingleArea = currentFx() === '3' ? vpArea * 0.24 : vpArea * 0.12;
        const capArea = vpArea * MAX_BLUR_AREA_RATIO;
        const cutoff = window.innerHeight * 0.92;

        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (!entry.isIntersecting) {
            if (entry.boundingClientRect.top < cutoff) observer.unobserve(el);
            continue;
          }
          observer.unobserve(el);

          if (el.classList.contains('fx-media-reveal')) {
            el.classList.add('fx-media-in');
            continue;
          }

          const activeFx = currentFx();
          if (activeFx !== '2' && activeFx !== '3') continue;
          if (activeBridge?.isMotionReduced()) continue;
          if (el.classList.contains('card-interactive') && el.querySelector('picture, input, [data-parallax-media]')) continue;

          const rect = entry.boundingClientRect;
          const area = Math.max(0, rect.width * rect.height);
          if (area <= 0 || area > maxSingleArea) continue;
          if (activeFilteredAreaPx + area > capArea) continue;

          activeFilteredAreaPx += area;
          emitHud();

          let done = false;
          let timer = 0;
          const cleanup = () => {
            if (done) return;
            done = true;
            if (timer) globalThis.clearTimeout(timer);
            el.removeEventListener('animationend', cleanup);
            el.classList.remove('fx-blur-pop');
            el.style.removeProperty('will-change');
            activeFilteredAreaPx = Math.max(0, activeFilteredAreaPx - area);
            emitHud();
          };

          el.style.willChange = 'filter, transform';
          el.addEventListener('animationend', cleanup, { once: true });
          el.classList.add('fx-blur-pop');
          timer = window.setTimeout(cleanup, 680);
        }
      },
      { threshold: 0.1 }
    );

    targets.forEach((el) => blurObserver?.observe(el));
    mediaEls.forEach((el) => blurObserver?.observe(el));
  } catch {
    blurObserver = null;
  }
}

function setupAmbientPauser(): void {
  if (typeof IntersectionObserver === 'function') {
    try {
      const heroEl = document.getElementById('hero');
      const marqueeEl = document.querySelector<HTMLElement>('.skill-marquee');
      ambientObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            entry.target.classList.toggle('is-offscreen', !entry.isIntersecting);
          }
        },
        { threshold: 0.02 }
      );
      if (heroEl) ambientObserver.observe(heroEl);
      if (marqueeEl) ambientObserver.observe(marqueeEl);
    } catch {
      ambientObserver = null;
    }
  }

  visibilityHandler = () => {
    if (document.hidden) {
      document.documentElement.setAttribute('data-tab-hidden', '1');
    } else {
      document.documentElement.removeAttribute('data-tab-hidden');
    }
  };
  document.addEventListener('visibilitychange', visibilityHandler);
  visibilityHandler();
}

function attachScrollGovernor(): void {
  let scrollingNow = false;
  let lastTs = 0;
  let burstDeltas: number[] = [];

  const params = new URLSearchParams(window.location.search);
  const hasUrlOverride = params.has('perf') || params.has('fx');
  const autoMode = activeBridge?.getPerfPref() === 'auto' && !hasUrlOverride;

  const evaluateBurst = () => {
    if (!autoMode || currentGovLevel >= 3) return;
    if (document.documentElement.getAttribute('data-perf') !== 'rich') return;
    if (burstDeltas.length < 18 && burstLoafs < 3) return;

    const slowFrames = burstDeltas.filter((d) => d > 24).length;
    const slowRatio = burstDeltas.length > 0 ? slowFrames / burstDeltas.length : 0;
    const janky = (burstDeltas.length >= 18 && slowRatio > 0.2) || burstLoafs >= 3;

    burstDeltas = [];
    burstLoafs = 0;

    if (janky) {
      stepGovernorDowngrade(true);
    }
  };

  if (
    typeof PerformanceObserver === 'function' &&
    PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')
  ) {
    try {
      govLoafObs = new PerformanceObserver((list) => {
        if (!scrollingNow) return;
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) totalScrollLoafs += 1;
          if (entry.duration > 100) burstLoafs += 1;
        }
      });
      govLoafObs.observe({ type: 'long-animation-frame', buffered: false });
    } catch {}
  }

  const sampleTick = (now: number) => {
    if (!scrollingNow || destroyed) {
      govRafId = 0;
      return;
    }
    if (lastTs > 0) {
      const dt = now - lastTs;
      if (dt > 0 && dt < 200) {
        slidingFrameDeltas.push(dt);
        if (slidingFrameDeltas.length > MAX_FRAME_WINDOW) slidingFrameDeltas.shift();
        burstDeltas.push(dt);
      }
    }
    lastTs = now;
    if (burstDeltas.length >= 45) evaluateBurst();
    govRafId = scrollingNow ? requestAnimationFrame(sampleTick) : 0;
  };

  govScrollHandler = () => {
    if (destroyed) return;
    if (!scrollingNow) {
      scrollingNow = true;
      lastTs = 0;
      if (!govRafId) govRafId = requestAnimationFrame(sampleTick);
    }
    if (govIdleTimer) globalThis.clearTimeout(govIdleTimer);
    govIdleTimer = window.setTimeout(() => {
      scrollingNow = false;
      lastTs = 0;
      evaluateBurst();
      if (govRafId) {
        cancelAnimationFrame(govRafId);
        govRafId = 0;
      }
      emitHud();
    }, 150);
  };

  window.addEventListener('scroll', govScrollHandler, { passive: true });
}

async function setupOnDemandSyncTouch(): Promise<void> {
  try {
    const params = new URLSearchParams(window.location.search);
    if (currentFx() !== '3' || params.get('syncTouch') !== '1') return;
    const { default: Lenis } = await import('lenis');
    if (destroyed || currentFx() !== '3') return;

    const lenis = new Lenis({
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: false,
      syncTouch: true,
      touchMultiplier: 1.4,
      autoRaf: false,
      respectReducedMotion: false
    });
    syncLenis = lenis;

    const stopSyncLoop = () => {
      if (syncRafId) {
        cancelAnimationFrame(syncRafId);
        syncRafId = 0;
      }
    };

    const tick = (now: number) => {
      if (destroyed || !syncLenis) {
        stopSyncLoop();
        return;
      }
      if (document.documentElement.classList.contains('modal-scroll-locked')) {
        syncLenis.stop();
        stopSyncLoop();
        return;
      }
      syncLenis.start();
      syncLenis.raf(now);
      if (syncTouching || Math.abs(syncLenis.velocity) >= 0.05) {
        syncRafId = requestAnimationFrame(tick);
      } else {
        stopSyncLoop();
      }
    };

    const kick = () => {
      if (!syncRafId && !destroyed && syncLenis) {
        syncRafId = requestAnimationFrame(tick);
      }
    };

    const onTouchStart = () => {
      syncTouching = true;
      kick();
    };
    const onTouchMove = () => kick();
    const onTouchEnd = () => {
      syncTouching = false;
      kick();
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('wheel', kick, { passive: true });

    syncTeardown = () => {
      stopSyncLoop();
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('wheel', kick);
      syncLenis?.destroy();
      syncLenis = null;
      syncTouching = false;
    };
  } catch {}
}

export function bootAliveMotion(bridge: AliveBridge): void {
  activeBridge = bridge;
  if (initialized) return;
  initialized = true;
  destroyed = false;

  try {
    const raw = sessionStorage.getItem('perf_gov_level');
    if (raw) currentGovLevel = Math.max(0, Math.min(3, Number.parseInt(raw, 10) || 0));
  } catch {}

  setupAmbientPauser();
  setupChildBlurObserver();
  attachScrollGovernor();
  void setupOnDemandSyncTouch();

  window.__aliveReadyMs = Math.round(performance.now());
  void ensureDebugHud();
}

export function teardownAliveMotion(removeHud = true): void {
  destroyed = true;
  initialized = false;
  activeFilteredAreaPx = 0;
  syncTeardown?.();
  syncTeardown = null;
  if (blurObserver) {
    blurObserver.disconnect();
    blurObserver = null;
  }
  if (ambientObserver) {
    ambientObserver.disconnect();
    ambientObserver = null;
  }
  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler);
    visibilityHandler = null;
  }
  if (govScrollHandler) {
    window.removeEventListener('scroll', govScrollHandler);
    govScrollHandler = null;
  }
  if (govLoafObs) {
    govLoafObs.disconnect();
    govLoafObs = null;
  }
  if (govIdleTimer) {
    globalThis.clearTimeout(govIdleTimer);
    govIdleTimer = 0;
  }
  if (govRafId) {
    cancelAnimationFrame(govRafId);
    govRafId = 0;
  }
  document.querySelectorAll<HTMLElement>('.fx-blur-pop').forEach((el) => {
    el.classList.remove('fx-blur-pop');
    el.style.removeProperty('will-change');
  });
  if (removeHud && hudMod) {
    hudMod.unmountFxHud();
    hudMod = null;
  }
}
