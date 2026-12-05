type LenisInstance = import('lenis').default;
type GsapCore = (typeof import('gsap'))['default'];
type ScrollTriggerClass = (typeof import('gsap/ScrollTrigger'))['ScrollTrigger'];
type AliveMod = typeof import('../lib/aliveMotion');

export type PerfTier = 'full' | 'rich' | 'lite';
export type PerfPref = 'auto' | PerfTier;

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
  }
}

const BUTTERY_EASING = (t: number): number => Math.min(1, 1.001 - Math.pow(2, -10 * t));
const supportsCssScrollTimeline =
  typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timeline: scroll()');
const supportsCssViewTimeline =
  typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timeline: view()');

let enginePromise: Promise<{ Lenis: typeof import('lenis').default; gsap: GsapCore; ScrollTrigger: ScrollTriggerClass }> | null = null;
let alivePromise: Promise<AliveMod> | null = null;
let aliveMod: AliveMod | null = null;
let bootPromise: Promise<void> | null = null;
let activeLenis: LenisInstance | null = null;
let activeGsap: GsapCore | null = null;
let activeScrollTrigger: ScrollTriggerClass | null = null;
let activeTickerFn: ((time: number) => void) | null = null;
let filterObserver: MutationObserver | null = null;
let liteRevealObserver: IntersectionObserver | null = null;
let docResizeObserver: ResizeObserver | null = null;
let nativeScrollHandler: (() => void) | null = null;
let nativeScrollRaf = 0;
let anchorHandlerAttached = false;
let loadRefreshAttached = false;
let tierListenersAttached = false;
let liteBooted = false;
let richBooted = false;
let governorLevel = 0;
let scrollLockCount = 0;
let cachedMaxScroll = 0;
let lastScrolled: boolean | null = null;
let lastCueHidden: boolean | null = null;
let isTornDown = false;

interface NetworkInfoLike {
  saveData?: boolean;
}

function getEffectiveGovLevelFromSession(): { govLevel: number; govFx: string | null } {
  try {
    const govFx = sessionStorage.getItem('perf_gov_fx');
    const raw = Number.parseInt(sessionStorage.getItem('perf_gov_level') || '0', 10);
    if (govFx === 'lite' || raw >= 3) return { govLevel: 3, govFx: 'lite' };
    if (govFx === '1' || raw >= 2) return { govLevel: Math.max(1, raw), govFx: '1' };
    if (govFx === '2' || raw === 1) return { govLevel: 1, govFx: govFx || '2' };
  } catch {}
  return { govLevel: 0, govFx: null };
}

function isUrlPerfOverride(): PerfTier | null {
  try {
    const urlPerf = new URLSearchParams(window.location.search).get('perf');
    if (urlPerf === 'full' || urlPerf === 'rich' || urlPerf === 'lite') return urlPerf;
  } catch {}
  return null;
}

function computeEffectiveTier(): {
  tier: PerfTier;
  fx: string;
  pref: PerfPref;
  reduceAuto: boolean;
  govLevel: number;
} {
  const urlPerf = isUrlPerfOverride();
  let storedPref: PerfPref = 'auto';
  let urlFx: string | null = null;
  let storedFx = 'auto';
  try {
    urlFx = new URLSearchParams(window.location.search).get('fx');
    const s = localStorage.getItem('perf');
    if (s === 'full' || s === 'rich' || s === 'lite' || s === 'auto') storedPref = s;
    const f = localStorage.getItem('fx');
    if (f === '1' || f === '2' || f === '3') storedFx = f;
  } catch {}

  const pref: PerfPref = urlPerf || storedPref;
  const isUrlFx = urlFx === '1' || urlFx === '2' || urlFx === '3';
  const fxPref = isUrlFx ? urlFx! : storedFx;
  const osReduce = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const conn = (navigator as Navigator & { connection?: NetworkInfoLike }).connection;
  const saveData = Boolean(conn && conn.saveData);

  let tier: PerfTier = 'lite';
  let reduceAuto = false;
  if (pref === 'full' || pref === 'rich' || pref === 'lite') {
    tier = pref;
  } else if (osReduce) {
    tier = 'lite';
    reduceAuto = true;
  } else {
    const pointerFine = Boolean(
      window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches
    );
    const wideViewport = window.innerWidth >= 1024;
    const devMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const lowMem = typeof devMem === 'number' && devMem <= 2;
    tier = pointerFine && wideViewport && !saveData ? 'full' : saveData || lowMem ? 'lite' : 'rich';
  }

  let govLevel = 0;
  let fx = '';
  if (tier === 'rich') {
    const cores = navigator.hardwareConcurrency || 0;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 0;
    const autoFx = (cores >= 6 || mem >= 4) && !saveData ? '2' : '1';
    fx = fxPref === '1' || fxPref === '2' || fxPref === '3' ? fxPref : autoFx;
    if (!urlPerf && !isUrlFx && pref === 'auto' && fxPref === 'auto') {
      const gov = getEffectiveGovLevelFromSession();
      govLevel = gov.govLevel;
      if (gov.govFx === 'lite' || gov.govLevel >= 3) {
        tier = 'lite';
        fx = '';
      } else if (gov.govFx === '1' || gov.govLevel >= 2) {
        fx = '1';
      } else if (gov.govFx === '2' && fx === '3') {
        fx = '2';
      }
    }
  }

  return { tier, fx, pref: storedPref, reduceAuto, govLevel };
}

function getPerfTier(): PerfTier {
  const attr = document.documentElement.getAttribute('data-perf');
  if (attr === 'full' || attr === 'rich') return attr;
  return 'lite';
}

function isMotionReduced(): boolean {
  return document.documentElement.getAttribute('data-motion') === 'reduced';
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, 0));
}

function updateCachedMaxScroll(): void {
  cachedMaxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}

function ensureMaxScrollTracking(): void {
  updateCachedMaxScroll();
  if (!docResizeObserver && typeof ResizeObserver !== 'undefined') {
    docResizeObserver = new ResizeObserver(updateCachedMaxScroll);
    docResizeObserver.observe(document.documentElement);
  }
  window.addEventListener('resize', updateCachedMaxScroll, { passive: true });
}

function applyScrollLock(): void {
  scrollLockCount += 1;
  if (activeLenis) {
    activeLenis.stop();
  } else {
    document.documentElement.classList.add('modal-scroll-locked');
  }
}

function releaseScrollLock(): void {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.documentElement.classList.remove('modal-scroll-locked');
    activeLenis?.start();
  }
}

async function loadEngines() {
  if (!enginePromise) {
    enginePromise = (async () => {
      const lenisMod = await import('lenis');
      await nextFrame();
      const gsapMod = await import('gsap');
      await nextFrame();
      const stMod = await import('gsap/ScrollTrigger');
      await nextFrame();
      const gsap = gsapMod.default;
      const ScrollTrigger = stMod.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.config({ ignoreMobileResize: true });
      return { Lenis: lenisMod.default, gsap, ScrollTrigger };
    })();
  }
  return enginePromise;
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
      if (cachedMaxScroll <= 0) updateCachedMaxScroll();
      const ratio = cachedMaxScroll > 0 ? Math.min(1, Math.max(0, scrollY / cachedMaxScroll)) : 0;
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
  if (!supportsCssScrollTimeline) {
    ensureMaxScrollTracking();
  }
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
      getPerfPref: () => document.documentElement.getAttribute('data-perf-pref') || 'auto',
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
  if (activeTickerFn && activeGsap) {
    activeGsap.ticker.remove(activeTickerFn);
    activeTickerFn = null;
  }
  if (activeLenis) {
    activeLenis.destroy();
    activeLenis = null;
  }
  if (filterObserver) {
    filterObserver.disconnect();
    filterObserver = null;
  }
  if (activeScrollTrigger) {
    activeScrollTrigger.getAll().forEach((trigger) => trigger.kill());
  }
  if (activeGsap) {
    const targets = [
      ...Array.from(document.querySelectorAll<HTMLElement>('.scroll-reveal')),
      ...Array.from(document.querySelectorAll<HTMLElement>('[data-hero-text], [data-hero-portrait], [data-parallax-media], .timeline-progress-fill'))
    ];
    if (targets.length > 0) {
      activeGsap.killTweensOf(targets);
      activeGsap.set(targets, { clearProps: 'all' });
    }
  }

  teardownLiteObserver();
  document.documentElement.classList.remove('gsap-ready', 'lenis', 'lenis-smooth', 'lenis-stopped');
  delete document.documentElement.dataset.gsapReady;
}

function setupScrollChoreography(gsap: GsapCore, ScrollTrigger: ScrollTriggerClass): void {
  const isDesktopPointer =
    window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Desktop Hero Scroll-Out Scrubbed Transition + Differential Parallax
  if (isDesktopPointer) {
    const heroEl = document.getElementById('hero');
    const heroText = heroEl?.querySelector<HTMLElement>('[data-hero-text]');
    const heroPortrait = heroEl?.querySelector<HTMLElement>('[data-hero-portrait]');
    if (heroEl && (heroText || heroPortrait)) {
      const heroTl = gsap.timeline({
        scrollTrigger: {
          trigger: heroEl,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.35
        }
      });
      if (heroText) {
        heroTl.to(
          heroText,
          { y: -52, scale: 0.96, opacity: 0.22, ease: 'none' },
          0
        );
      }
      if (heroPortrait) {
        heroTl.to(
          heroPortrait,
          { y: -92, scale: 0.96, opacity: 0.22, ease: 'none' },
          0
        );
      }
    }

    const parallaxMedia = Array.from(document.querySelectorAll<HTMLElement>('[data-parallax-media]'));
    parallaxMedia.forEach((media) => {
      gsap.fromTo(
        media,
        { yPercent: -5 },
        {
          yPercent: 5,
          ease: 'none',
          scrollTrigger: {
            trigger: media,
            start: 'top bottom',
            end: 'bottom top',
            scrub: true
          }
        }
      );
    });
  }

  // Blur-to-sharp GSAP ScrollTrigger choreography on sections and cards (batched reads + batch triggers)
  const revealEls = Array.from(document.querySelectorAll<HTMLElement>('.scroll-reveal'));
  const viewportCutoff = window.innerHeight * 0.92;
  const revealTops = revealEls.map((el) => el.getBoundingClientRect().top);

  const aboveFoldEls: HTMLElement[] = [];
  const batchGroupEls: HTMLElement[] = [];
  const standaloneSections: HTMLElement[] = [];

  revealEls.forEach((el, i) => {
    if (revealTops[i] < viewportCutoff) {
      aboveFoldEls.push(el);
    } else if (el.closest('.stagger-group') && el.tagName !== 'SECTION') {
      batchGroupEls.push(el);
    } else {
      standaloneSections.push(el);
    }
  });

  if (aboveFoldEls.length > 0) {
    gsap.set(aboveFoldEls, { opacity: 1, y: 0, scale: 1, clearProps: 'transform,opacity,filter,willChange' });
    aboveFoldEls.forEach((el) => el.classList.add('revealed'));
  }

  if (standaloneSections.length > 0) {
    gsap.set(standaloneSections, { opacity: 0, y: 22, scale: 0.985 });
    standaloneSections.forEach((el) => {
      const canBlur =
        el.tagName !== 'SECTION' &&
        el.getAttribute('data-domain') !== 'ai' &&
        !el.querySelector('picture');
      if (canBlur) gsap.set(el, { filter: 'blur(6px)' });
      ScrollTrigger.create({
        trigger: el,
        start: 'top 90%',
        once: true,
        onEnter: (self) => {
          self.kill();
          if (el.classList.contains('revealed')) return;
          gsap.to(el, {
            opacity: 1,
            y: 0,
            scale: 1,
            ...(canBlur ? { filter: 'blur(0px)' } : {}),
            willChange: canBlur ? 'transform, opacity, filter' : 'transform, opacity',
            duration: 0.56,
            ease: 'power3.out',
            overwrite: 'auto',
            clearProps: 'transform,opacity,filter,willChange',
            onComplete: () => {
              el.classList.add('revealed');
            }
          });
        }
      });
    });
  }

  if (batchGroupEls.length > 0) {
    const blurTargets = batchGroupEls.filter(
      (el) => el.tagName !== 'SECTION' && el.getAttribute('data-domain') !== 'ai' && !el.querySelector('picture')
    );
    gsap.set(batchGroupEls, { opacity: 0, y: 22, scale: 0.985 });
    if (blurTargets.length > 0) gsap.set(blurTargets, { filter: 'blur(6px)' });
    ScrollTrigger.batch(batchGroupEls, {
      interval: 0.05,
      start: 'top 90%',
      once: true,
      onEnter: (batch, triggers) => {
        triggers.forEach((t) => t.kill());
        const targets = (batch as HTMLElement[]).filter((item) => !item.classList.contains('revealed'));
        if (targets.length === 0) return;
        const cappedStagger = targets.length > 6 ? 0.275 / Math.max(targets.length - 1, 1) : 0.055;
        gsap.to(targets, {
          opacity: 1,
          y: 0,
          scale: 1,
          filter: 'blur(0px)',
          willChange: 'transform, opacity',
          duration: 0.56,
          stagger: { each: cappedStagger, from: 'start' },
          ease: 'power3.out',
          overwrite: 'auto',
          clearProps: 'transform,opacity,filter,willChange',
          onComplete: () => {
            targets.forEach((item) => item.classList.add('revealed'));
          }
        });
      }
    });
  }

  // Experience timeline vertical progress fill scrubbed along scroll
  const timelineFill = document.querySelector<HTMLElement>('.timeline-progress-fill');
  const timelineTrackGroup = document.querySelector<HTMLElement>('#experience .stagger-group');
  if (timelineFill && timelineTrackGroup) {
    gsap.fromTo(
      timelineFill,
      { scaleY: 0 },
      {
        scaleY: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: timelineTrackGroup,
          start: 'top 76%',
          end: 'bottom 68%',
          scrub: 0.35
        }
      }
    );
  }

  // Keep ScrollTrigger geometry aligned when project filter switches active cards
  const projectsGrid = document.getElementById('projects-grid');
  if (projectsGrid && 'MutationObserver' in window) {
    let refreshTimer: number | undefined;
    filterObserver = new MutationObserver(() => {
      const visibleCards = Array.from(projectsGrid.querySelectorAll<HTMLElement>('[data-domain]:not([hidden])'));
      visibleCards.forEach((card) => {
        gsap.killTweensOf(card);
        gsap.set(card, { opacity: 1, y: 0, scale: 1, clearProps: 'transform,opacity,filter,willChange' });
        card.classList.add('revealed');
      });
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        updateCachedMaxScroll();
        ScrollTrigger.refresh();
      }, 80);
    });
    filterObserver.observe(projectsGrid, {
      attributes: true,
      attributeFilter: ['data-active-filter']
    });
  }
}

async function bootMotion(): Promise<void> {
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

  if (tier === 'rich') {
    if (!richBooted) {
      richBooted = true;
      governorLevel = computeEffectiveTier().govLevel;
      attachNativeScrollSync();
      bootRichAliveLayer();
    }
    return;
  }

  if (bootPromise) return bootPromise;

  bootPromise = (async () => {
    isTornDown = false;
    const { Lenis, gsap, ScrollTrigger } = await loadEngines();
    activeGsap = gsap;
    activeScrollTrigger = ScrollTrigger;

    if (isMotionReduced() || isTornDown || getPerfTier() !== 'full') {
      teardownMotion();
      attachNativeScrollSync();
      return;
    }

    detachNativeScrollSync();
    ensureMaxScrollTracking();
    ScrollTrigger.addEventListener('refresh', updateCachedMaxScroll);

    const lenis = new Lenis({
      duration: 1.35,
      easing: BUTTERY_EASING,
      orientation: 'vertical',
      gestureOrientation: 'vertical',
      smoothWheel: true,
      wheelMultiplier: 0.9,
      touchMultiplier: 1.4,
      respectReducedMotion: false,
      autoRaf: false
    });
    activeLenis = lenis;

    // Preserve any modal lock acquired before Lenis finished booting
    if (scrollLockCount > 0) {
      document.documentElement.classList.remove('modal-scroll-locked');
      lenis.stop();
    }

    lenis.on('scroll', ({ scroll }: { scroll: number }) => {
      ScrollTrigger.update();
      syncScrollIndicators(scroll);
    });

    const tickerFn = (time: number) => {
      lenis.raf(time * 1000);
    };
    activeTickerFn = tickerFn;
    gsap.ticker.add(tickerFn);
    gsap.ticker.lagSmoothing(0);

    document.documentElement.classList.add('gsap-ready');
    document.documentElement.dataset.gsapReady = '1';

    window.__smoothScroll = {
      stop: applyScrollLock,
      start: releaseScrollLock,
      scrollTo: (target) => {
        scrollLockCount = 0;
        document.documentElement.classList.remove('modal-scroll-locked');
        lenis.start();
        lenis.scrollTo(target, {
          offset: -64,
          duration: 1.35,
          easing: BUTTERY_EASING
        });
      },
      refresh: () => {
        updateCachedMaxScroll();
        ScrollTrigger.refresh();
      },
      setReduced,
      getDebugInfo,
      applyGovernorLevel,
      stepGovernorDowngrade
    };

    // Yield one frame so Lenis mount and ScrollTrigger setup never form a single blocking task
    await nextFrame();
    if (isMotionReduced() || isTornDown) {
      teardownMotion();
      attachNativeScrollSync();
      return;
    }

    setupScrollChoreography(gsap, ScrollTrigger);
    syncScrollIndicators(window.scrollY || 0);
    updateCachedMaxScroll();
    ScrollTrigger.refresh();
  })();

  return bootPromise;
}

function getDebugInfo() {
  const summary = aliveMod?.getAliveSummary();
  return {
    tier: getPerfTier(),
    fx: summary ? summary.fx : (document.documentElement.getAttribute('data-fx') || ''),
    hasLenis: Boolean(activeLenis),
    scrollTriggers: activeScrollTrigger ? activeScrollTrigger.getAll().length : 0,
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
      if (isMotionReduced()) {
        scrollTarget(target, false);
        return;
      }
      if (getPerfTier() !== 'full') {
        scrollTarget(target, true);
        return;
      }
      if (activeLenis) {
        scrollLockCount = 0;
        document.documentElement.classList.remove('modal-scroll-locked');
        activeLenis.start();
        activeLenis.scrollTo(target, {
          offset: -64,
          duration: 1.35,
          easing: BUTTERY_EASING
        });
      } else {
        void bootMotion().then(() => {
          window.__smoothScroll?.scrollTo(target);
        });
      }
    },
    refresh: () => {
      updateCachedMaxScroll();
      activeScrollTrigger?.refresh();
    },
    setReduced,
    getDebugInfo,
    applyGovernorLevel,
    stepGovernorDowngrade
  };
}

function reconcileTierAndMotion(): void {
  const prevTier = getPerfTier();
  const { tier, fx, reduceAuto, govLevel } = computeEffectiveTier();
  governorLevel = govLevel;
  document.documentElement.setAttribute('data-perf', tier);
  if (tier === 'rich' && fx) {
    document.documentElement.setAttribute('data-fx', fx);
  } else {
    document.documentElement.removeAttribute('data-fx');
  }
  if (reduceAuto) {
    document.documentElement.setAttribute('data-reduce-auto', 'true');
  } else {
    document.documentElement.removeAttribute('data-reduce-auto');
  }

  document.querySelectorAll<HTMLElement>('.status-dot-pulse, #hero-scroll-cue').forEach((el) => {
    if (isMotionReduced() || reduceAuto) {
      el.classList.add('is-paused');
    } else {
      el.classList.remove('is-paused');
    }
  });

  if (tier === 'lite') {
    if (prevTier !== 'lite' || activeLenis || (activeScrollTrigger && activeScrollTrigger.getAll().length > 0)) {
      bootPromise = null;
      teardownMotion();
      attachNativeScrollSync();
      window.__smoothScroll = buildNativeSmoothScrollApi();
      if (scrollLockCount > 0) {
        document.documentElement.classList.add('modal-scroll-locked');
      }
    }
    return;
  }

  if (tier === 'rich') {
    if (prevTier === 'full' || activeLenis || (activeScrollTrigger && activeScrollTrigger.getAll().length > 0)) {
      bootPromise = null;
      teardownMotion();
      attachNativeScrollSync();
      window.__smoothScroll = buildNativeSmoothScrollApi();
      if (scrollLockCount > 0) {
        document.documentElement.classList.add('modal-scroll-locked');
      }
    }
    if (!isMotionReduced() && !richBooted) {
      isTornDown = false;
      void bootMotion();
    }
    return;
  }

  if (tier === 'full' && !isMotionReduced() && !activeLenis) {
    bootPromise = null;
    liteBooted = false;
    richBooted = false;
    isTornDown = false;
    aliveMod?.teardownAliveMotion(true);
    teardownLiteObserver();
    void bootMotion();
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
    } else if (activeScrollTrigger) {
      activeScrollTrigger.refresh();
    }
  });
}

function setReduced(reduced: boolean): void {
  bootPromise = null;
  if (reduced) {
    document.documentElement.setAttribute('data-motion', 'reduced');
    teardownMotion();
    attachNativeScrollSync();
    window.__smoothScroll = {
      stop: applyScrollLock,
      start: releaseScrollLock,
      scrollTo: (target) => scrollTarget(target, false),
      refresh: updateCachedMaxScroll,
      setReduced,
      getDebugInfo,
      applyGovernorLevel,
      stepGovernorDowngrade
    };
  } else {
    document.documentElement.removeAttribute('data-motion');
    isTornDown = false;
    void bootMotion();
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

    if (getPerfTier() !== 'full') {
      scrollTarget(targetEl, true);
      return;
    }

    if (activeLenis) {
      window.__smoothScroll?.scrollTo(targetEl);
    } else {
      void bootMotion().then(() => {
        window.__smoothScroll?.scrollTo(targetEl);
      });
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
    void bootMotion();
  };
  ['wheel', 'touchstart', 'pointerdown', 'keydown', 'scroll'].forEach((evt) => {
    window.addEventListener(evt, onFirstInteraction, { passive: true, once: true });
  });

  // Boot automatically right after load (zero pre-LCP impact, aliveMotion ready < 500ms at 4x CPU)
  const schedulePostLoadBoot = () => {
    if (getPerfTier() === 'rich') {
      globalThis.setTimeout(() => void bootMotion(), 50);
      return;
    }
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(() => void bootMotion(), { timeout: 800 });
    } else {
      globalThis.setTimeout(() => void bootMotion(), 50);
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
