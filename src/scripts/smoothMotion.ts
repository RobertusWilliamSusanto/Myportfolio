type AliveMod = typeof import('../lib/aliveMotion');

export type PerfTier = 'rich' | 'lite';
export type UserMotionPref = 'auto' | 'normal' | 'reduced';

export interface MotionState {
  tier: PerfTier;
  fx: string;
  userPref: UserMotionPref;
  osReduce: boolean;
  saveData: boolean;
  finePointer: boolean;
  reduceAuto: boolean;
  saveDataAuto: boolean;
  noblur: boolean;
  noparallax: boolean;
  govActive: boolean;
  govLevel: number;
  govDowngraded: boolean;
  reason: string;
  isUrlOverride: boolean;
}

export interface MotionController {
  getState: () => MotionState;
  reconcile: () => MotionState;
  setUserReduced: (reduced: boolean) => MotionState;
  setGovernor: (govFx: '2' | '1' | 'lite' | null, level: number, forceDom?: boolean) => MotionState;
}

export interface SmoothScrollApi {
  stop: () => void;
  start: () => void;
  scrollTo: (target: string | HTMLElement | number) => void;
  refresh: () => void;
  setReduced: (reduced: boolean) => void;
  getDebugInfo?: () => {
    tier: string;
    fx: string;
    hasLenis: boolean;
    scrollTriggers: number;
    scrollLockCount: number;
    governorLevel: number;
    govStep: string;
    filteredAreaPct: number;
    aliveReadyMs: number | null;
    hudLoaded: boolean;
  };
  applyGovernorLevel?: (level: 0 | 1 | 2 | 3) => void;
  stepGovernorDowngrade?: () => void;
}

declare global {
  interface Window {
    __smoothScroll?: SmoothScrollApi;
    __aliveReadyMs?: number;
    __motion?: MotionController;
  }
}

const supportsCssScrollTimeline =
  typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timeline: scroll()');
const supportsCssViewTimeline =
  typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timeline: view()');

let alivePromise: Promise<AliveMod> | null = null;
let aliveMod: AliveMod | null = null;
let liteRevealObserver: IntersectionObserver | null = null;
let nativeScrollHandler: (() => void) | null = null;
let nativeScrollRaf = 0;
let anchorHandlerAttached = false;
let loadRefreshAttached = false;
let tierListenersAttached = false;
let liteBooted = false;
let richBooted = false;
let governorLevel = 0;
let scrollLockCount = 0;
let lastScrolled: boolean | null = null;
let lastCueHidden: boolean | null = null;
let isTornDown = false;
let isSyncingMotion = false;

function getMotionState(): MotionState {
  if (window.__motion) return window.__motion.getState();
  const attr = document.documentElement.getAttribute('data-perf');
  const tier: PerfTier = attr === 'rich' ? 'rich' : 'lite';
  return {
    tier,
    fx: document.documentElement.getAttribute('data-fx') || '',
    userPref: document.documentElement.getAttribute('data-motion') === 'reduced' ? 'reduced' : 'auto',
    osReduce: false,
    saveData: false,
    finePointer: false,
    reduceAuto: document.documentElement.getAttribute('data-reduce-auto') === 'true',
    saveDataAuto: document.documentElement.getAttribute('data-save-data') === 'true',
    noblur: document.documentElement.getAttribute('data-rich-noblur') === '1',
    noparallax: document.documentElement.getAttribute('data-rich-noparallax') === '1',
    govActive: false,
    govLevel: 0,
    govDowngraded: document.documentElement.getAttribute('data-gov-downgraded') === '1',
    reason: 'fallback',
    isUrlOverride: false
  };
}

function getPerfTier(): PerfTier {
  return getMotionState().tier;
}

function isMotionReduced(): boolean {
  return document.documentElement.getAttribute('data-motion') === 'reduced';
}

function applyScrollLock(): void {
  scrollLockCount += 1;
  document.documentElement.classList.add('modal-scroll-locked');
}

function releaseScrollLock(): void {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.documentElement.classList.remove('modal-scroll-locked');
  }
}

function syncScrollIndicators(scrollY: number): void {
  const isScrolled = scrollY > 40;
  if (isScrolled !== lastScrolled) {
    lastScrolled = isScrolled;
    document.getElementById('site-header')?.classList.toggle('is-scrolled', isScrolled);
  }
  const isCueHidden = scrollY > 36;
  if (isCueHidden !== lastCueHidden) {
    lastCueHidden = isCueHidden;
    document.getElementById('hero-scroll-cue')?.classList.toggle('is-hidden', isCueHidden);
  }
  if (!supportsCssScrollTimeline) {
    const progressEl = document.getElementById('scroll-progress');
    if (progressEl) {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;
      progressEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }
  }
}

function detachNativeScrollSync(): void {
  if (nativeScrollHandler) {
    window.removeEventListener('scroll', nativeScrollHandler);
    nativeScrollHandler = null;
  }
  if (nativeScrollRaf) {
    cancelAnimationFrame(nativeScrollRaf);
    nativeScrollRaf = 0;
  }
}

function attachNativeScrollSync(): void {
  detachNativeScrollSync();
  nativeScrollHandler = () => {
    if (nativeScrollRaf) return;
    nativeScrollRaf = requestAnimationFrame(() => {
      nativeScrollRaf = 0;
      syncScrollIndicators(window.scrollY || 0);
    });
  };
  window.addEventListener('scroll', nativeScrollHandler, { passive: true });
  if (window.location.hash && window.location.hash.length > 1) {
    requestAnimationFrame(() => syncScrollIndicators(window.scrollY || 0));
  }
}

function scrollTarget(target: string | HTMLElement | number, smooth: boolean): void {
  const behavior: ScrollBehavior = smooth ? 'smooth' : 'auto';
  if (typeof target === 'number') {
    window.scrollTo({ top: target, behavior });
    return;
  }
  const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (el instanceof HTMLElement) {
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 64);
    window.scrollTo({ top, behavior });
  }
}

function teardownLiteObserver(): void {
  if (liteRevealObserver) {
    liteRevealObserver.disconnect();
    liteRevealObserver = null;
  }
  document.querySelectorAll<HTMLElement>('.scroll-reveal').forEach((el) => {
    el.classList.remove('lite-pending');
    el.classList.add('revealed');
    el.style.removeProperty('will-change');
    el.style.removeProperty('--lite-delay');
  });
  const timelineFill = document.querySelector<HTMLElement>('.timeline-progress-fill');
  if (timelineFill) {
    timelineFill.classList.add('revealed');
  }
}

function setupLiteChoreography(): void {
  if (isMotionReduced()) {
    teardownLiteObserver();
    return;
  }

  const revealEls = Array.from(document.querySelectorAll<HTMLElement>('.scroll-reveal'));
  const timelineFill = document.querySelector<HTMLElement>('.timeline-progress-fill');

  if (typeof IntersectionObserver !== 'function') {
    teardownLiteObserver();
    return;
  }

  const initializedEls = new WeakSet<HTMLElement>();

  const revealElement = (el: HTMLElement) => {
    el.style.willChange = 'transform, opacity';
    requestAnimationFrame(() => {
      el.classList.remove('lite-pending');
      el.classList.add('revealed');
    });
    const cleanup = () => {
      el.style.removeProperty('will-change');
    };
    el.addEventListener('transitionend', cleanup, { once: true });
    globalThis.setTimeout(cleanup, 520);
  };

  try {
    liteRevealObserver = new IntersectionObserver(
      (entries, observer) => {
        const viewportCutoff = window.innerHeight * 0.92;
        for (const entry of entries) {
          const target = entry.target as HTMLElement;
          if (!initializedEls.has(target)) {
            initializedEls.add(target);
            if (entry.isIntersecting || entry.boundingClientRect.top < viewportCutoff) {
              observer.unobserve(target);
              target.classList.add('revealed');
            } else if (!target.classList.contains('timeline-progress-fill')) {
              const group = target.closest('.stagger-group');
              if (group && target.tagName !== 'SECTION') {
                const groupItems = Array.from(group.querySelectorAll<HTMLElement>('.scroll-reveal'));
                const idx = groupItems.indexOf(target);
                if (idx > 0) {
                  target.style.setProperty('--lite-delay', `${Math.min(idx, 3) * 45}ms`);
                }
              }
              target.classList.add('lite-pending');
            }
            continue;
          }

          if (!entry.isIntersecting) continue;
          observer.unobserve(target);
          if (target.classList.contains('timeline-progress-fill')) {
            target.classList.add('revealed');
          } else {
            revealElement(target);
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -6% 0px' }
    );

    revealEls.forEach((el) => liteRevealObserver?.observe(el));
    if (timelineFill) liteRevealObserver.observe(timelineFill);
  } catch {
    teardownLiteObserver();
  }
}

async function loadAliveEngine(): Promise<AliveMod> {
  if (!alivePromise) {
    alivePromise = import('../lib/aliveMotion').then((m) => {
      aliveMod = m;
      return m;
    });
  }
  return alivePromise;
}

function bootRichAliveLayer(): void {
  if (isMotionReduced() || isTornDown || getPerfTier() !== 'rich') return;
  void loadAliveEngine().then((mod) => {
    if (isMotionReduced() || isTornDown || getPerfTier() !== 'rich') return;
    mod.bootAliveMotion({
      getPerfTier,
      isGovActive: () => getMotionState().govActive,
      isMotionReduced,
      onDowngradeToLite: () => {
        richBooted = false;
        if (!supportsCssViewTimeline && !liteBooted) {
          liteBooted = true;
          setupLiteChoreography();
        }
      }
    });
  });
}

function applyGovernorLevel(level: 0 | 1 | 2 | 3): void {
  governorLevel = level;
  if (aliveMod) {
    aliveMod.applyExplicitGovernorLevel(level);
  } else {
    void loadAliveEngine().then((m) => m.applyExplicitGovernorLevel(level));
  }
}

function stepGovernorDowngrade(): void {
  if (aliveMod) {
    aliveMod.stepGovernorDowngrade(true);
  } else {
    void loadAliveEngine().then((m) => m.stepGovernorDowngrade(true));
  }
}

function teardownMotion(): void {
  isTornDown = true;
  liteBooted = false;
  richBooted = false;
  aliveMod?.teardownAliveMotion(true);
  teardownLiteObserver();
}

function bootMotion(): void {
  if (isMotionReduced()) {
    teardownMotion();
    attachNativeScrollSync();
    return;
  }

  const tier = getPerfTier();
  if (tier === 'lite') {
    if (!liteBooted) {
      liteBooted = true;
      if (!supportsCssViewTimeline) {
        setupLiteChoreography();
      }
      attachNativeScrollSync();
    }
    return;
  }

  if (!richBooted) {
    richBooted = true;
    governorLevel = getMotionState().govLevel;
    if (!supportsCssViewTimeline && !liteBooted) {
      liteBooted = true;
      setupLiteChoreography();
    }
    attachNativeScrollSync();
    bootRichAliveLayer();
  }
}

function getDebugInfo() {
  const summary = aliveMod?.getAliveSummary();
  return {
    tier: getPerfTier(),
    fx: summary ? summary.fx : (document.documentElement.getAttribute('data-fx') || ''),
    hasLenis: false,
    scrollTriggers: 0,
    scrollLockCount,
    governorLevel: summary ? summary.governorLevel : governorLevel,
    govStep: summary ? summary.govStep : 'ok',
    filteredAreaPct: summary ? summary.filteredAreaPct : 0,
    aliveReadyMs: window.__aliveReadyMs ?? null,
    hudLoaded: summary ? summary.hudLoaded : false
  };
}

function buildNativeSmoothScrollApi(): SmoothScrollApi {
  return {
    stop: applyScrollLock,
    start: releaseScrollLock,
    scrollTo: (target) => {
      scrollLockCount = 0;
      document.documentElement.classList.remove('modal-scroll-locked');
      scrollTarget(target, !isMotionReduced());
    },
    refresh: () => {
      syncScrollIndicators(window.scrollY || 0);
    },
    setReduced,
    getDebugInfo,
    applyGovernorLevel,
    stepGovernorDowngrade
  };
}

function syncRuntimeForState(state: MotionState): void {
  const { tier, reduceAuto, govLevel } = state;
  governorLevel = govLevel;

  document.querySelectorAll<HTMLElement>('.status-dot-pulse, #hero-scroll-cue').forEach((el) => {
    if (isMotionReduced() || reduceAuto) {
      el.classList.add('is-paused');
    } else {
      el.classList.remove('is-paused');
    }
  });

  if (tier === 'lite' || isMotionReduced()) {
    if (richBooted || isMotionReduced()) {
      teardownMotion();
      attachNativeScrollSync();
      window.__smoothScroll = buildNativeSmoothScrollApi();
      if (scrollLockCount > 0) {
        document.documentElement.classList.add('modal-scroll-locked');
      }
    }
    if (!isMotionReduced() && !liteBooted) {
      isTornDown = false;
      bootMotion();
    }
    return;
  }

  if (!richBooted) {
    isTornDown = false;
    bootMotion();
  }
}

function reconcileTierAndMotion(): void {
  if (isSyncingMotion) return;
  isSyncingMotion = true;
  try {
    const state = window.__motion ? window.__motion.reconcile() : getMotionState();
    syncRuntimeForState(state);
  } finally {
    isSyncingMotion = false;
  }
}

function attachTierAndLifecycleListeners(): void {
  if (tierListenersAttached) return;
  tierListenersAttached = true;

  let tierRaf = 0;
  const scheduleReconcile = () => {
    if (tierRaf) cancelAnimationFrame(tierRaf);
    tierRaf = requestAnimationFrame(() => {
      tierRaf = 0;
      reconcileTierAndMotion();
    });
  };

  document.addEventListener('motion:change', (e) => {
    if (isSyncingMotion) return;
    isSyncingMotion = true;
    try {
      const detail = (e as CustomEvent<MotionState>).detail || getMotionState();
      syncRuntimeForState(detail);
    } finally {
      isSyncingMotion = false;
    }
  });

  if (typeof window.matchMedia === 'function') {
    ['(min-width: 1024px)', '(hover: hover) and (pointer: fine)', '(prefers-reduced-motion: reduce)'].forEach(
      (query) => {
        const mq = window.matchMedia(query);
        if (typeof mq.addEventListener === 'function') {
          mq.addEventListener('change', scheduleReconcile);
        }
      }
    );
  }
  window.addEventListener('orientationchange', scheduleReconcile, { passive: true });
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    const hasOpenDialog = Boolean(document.querySelector('dialog[open]'));
    const drawer = document.getElementById('mobile-drawer');
    const isDrawerOpen = Boolean(drawer && !drawer.classList.contains('hidden'));
    if (!hasOpenDialog && !isDrawerOpen) {
      scrollLockCount = 0;
      document.documentElement.classList.remove('modal-scroll-locked');
    }
    reconcileTierAndMotion();
    const activeTier = getPerfTier();
    if (activeTier === 'lite' && !supportsCssViewTimeline) {
      teardownLiteObserver();
    }
  });
}

function setReduced(reduced: boolean): void {
  if (window.__motion) {
    window.__motion.setUserReduced(reduced);
    return;
  }
  if (reduced) {
    document.documentElement.setAttribute('data-motion', 'reduced');
    teardownMotion();
    attachNativeScrollSync();
  } else {
    document.documentElement.removeAttribute('data-motion');
    isTornDown = false;
    bootMotion();
  }
}

function attachAnchorDelegation(): void {
  if (anchorHandlerAttached) return;
  anchorHandlerAttached = true;

  document.addEventListener('click', (e) => {
    const anchor = (e.target as HTMLElement | null)?.closest('a[href^="#"]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (!href || href === '#' || href.length < 2) return;
    const targetEl = document.querySelector<HTMLElement>(href);
    if (!targetEl) return;

    e.preventDefault();
    if (window.history && window.history.pushState) {
      window.history.pushState(null, '', href);
    }

    if (isMotionReduced()) {
      scrollTarget(targetEl, false);
      return;
    }

    if (window.__smoothScroll) {
      window.__smoothScroll.scrollTo(targetEl);
    } else {
      scrollTarget(targetEl, true);
    }
  });
}

function initEntry(): void {
  attachAnchorDelegation();
  attachNativeScrollSync();
  attachTierAndLifecycleListeners();

  window.__smoothScroll = buildNativeSmoothScrollApi();

  if (isMotionReduced()) {
    teardownMotion();
    return;
  }

  // Trigger immediately on first user scroll/pointer/key interaction
  const onFirstInteraction = () => {
    ['wheel', 'touchstart', 'pointerdown', 'keydown', 'scroll'].forEach((evt) => {
      window.removeEventListener(evt, onFirstInteraction);
    });
    bootMotion();
  };
  ['wheel', 'touchstart', 'pointerdown', 'keydown', 'scroll'].forEach((evt) => {
    window.addEventListener(evt, onFirstInteraction, { passive: true, once: true });
  });

  // Boot automatically right after load (zero pre-LCP impact, aliveMotion ready < 500ms at 4x CPU)
  const schedulePostLoadBoot = () => {
    if (getPerfTier() === 'rich') {
      globalThis.setTimeout(() => bootMotion(), 50);
      return;
    }
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(() => bootMotion(), { timeout: 800 });
    } else {
      globalThis.setTimeout(() => bootMotion(), 50);
    }
  };

  if (!loadRefreshAttached) {
    loadRefreshAttached = true;
    if (document.readyState === 'complete') {
      schedulePostLoadBoot();
    } else {
      window.addEventListener('load', schedulePostLoadBoot, { once: true });
    }
  }
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEntry, { once: true });
  } else {
    initEntry();
  }
}
