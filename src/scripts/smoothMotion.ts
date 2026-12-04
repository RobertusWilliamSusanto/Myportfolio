type LenisInstance = import('lenis').default;
type GsapCore = (typeof import('gsap'))['default'];
type ScrollTriggerClass = (typeof import('gsap/ScrollTrigger'))['ScrollTrigger'];

export interface SmoothScrollApi {
  stop: () => void;
  start: () => void;
  scrollTo: (target: string | HTMLElement | number) => void;
  refresh: () => void;
  setReduced: (reduced: boolean) => void;
}

declare global {
  interface Window {
    __smoothScroll?: SmoothScrollApi;
  }
}

const BUTTERY_EASING = (t: number): number => Math.min(1, 1.001 - Math.pow(2, -10 * t));

let enginePromise: Promise<{ Lenis: typeof import('lenis').default; gsap: GsapCore; ScrollTrigger: ScrollTriggerClass }> | null = null;
let bootPromise: Promise<void> | null = null;
let activeLenis: LenisInstance | null = null;
let activeGsap: GsapCore | null = null;
let activeScrollTrigger: ScrollTriggerClass | null = null;
let activeTickerFn: ((time: number) => void) | null = null;
let filterObserver: MutationObserver | null = null;
let nativeScrollHandler: (() => void) | null = null;
let anchorHandlerAttached = false;
let loadRefreshAttached = false;
let isTornDown = false;

function isMotionReduced(): boolean {
  return document.documentElement.getAttribute('data-motion') === 'reduced';
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, 0));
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
      return { Lenis: lenisMod.default, gsap, ScrollTrigger };
    })();
  }
  return enginePromise;
}

function syncScrollIndicators(scrollY: number): void {
  const header = document.getElementById('site-header');
  if (header) {
    header.classList.toggle('is-scrolled', scrollY > 40);
  }
  const cue = document.getElementById('hero-scroll-cue');
  if (cue) {
    cue.classList.toggle('is-hidden', scrollY > 36);
  }
  const progressEl = document.getElementById('scroll-progress');
  if (progressEl) {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    progressEl.style.transform = `scaleX(${ratio.toFixed(4)})`;
  }
}

function detachNativeScrollSync(): void {
  if (nativeScrollHandler) {
    window.removeEventListener('scroll', nativeScrollHandler);
    nativeScrollHandler = null;
  }
}

function attachNativeScrollSync(): void {
  detachNativeScrollSync();
  nativeScrollHandler = () => {
    syncScrollIndicators(window.scrollY || 0);
  };
  window.addEventListener('scroll', nativeScrollHandler, { passive: true });
  syncScrollIndicators(window.scrollY || 0);
}

function scrollTargetInstant(target: string | HTMLElement | number): void {
  if (typeof target === 'number') {
    window.scrollTo({ top: target, behavior: 'auto' });
    return;
  }
  const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
  if (el instanceof HTMLElement) {
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 64);
    window.scrollTo({ top, behavior: 'auto' });
  }
}

function teardownMotion(): void {
  isTornDown = true;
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

  document.querySelectorAll<HTMLElement>('.scroll-reveal').forEach((el) => {
    el.classList.add('revealed');
  });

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
          scrub: 0.85
        }
      });
      if (heroText) {
        heroTl.to(
          heroText,
          { y: -52, scale: 0.96, opacity: 0.22, filter: 'blur(6px)', ease: 'none' },
          0
        );
      }
      if (heroPortrait) {
        heroTl.to(
          heroPortrait,
          { y: -92, scale: 0.96, opacity: 0.22, filter: 'blur(6px)', ease: 'none' },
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

  // Blur-to-sharp GSAP ScrollTrigger choreography on sections and cards
  const revealEls = Array.from(document.querySelectorAll<HTMLElement>('.scroll-reveal'));
  const viewportCutoff = window.innerHeight * 0.92;

  revealEls.forEach((el) => {
    const group = el.closest('.stagger-group');
    let staggerDelay = 0;
    if (group && el.tagName !== 'SECTION') {
      const groupItems = Array.from(group.querySelectorAll<HTMLElement>('.scroll-reveal'));
      const idx = groupItems.indexOf(el);
      staggerDelay = idx > 0 ? Math.min(idx, 5) * 0.085 : 0;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < viewportCutoff) {
      gsap.set(el, { opacity: 1, y: 0, scale: 1, clearProps: 'transform,filter' });
      el.classList.add('revealed');
      return;
    }

    gsap.fromTo(
      el,
      { opacity: 0, y: 40, scale: 0.98, filter: 'blur(10px)' },
      {
        opacity: 1,
        y: 0,
        scale: 1,
        filter: 'blur(0px)',
        duration: 0.85,
        delay: staggerDelay,
        ease: 'power3.out',
        clearProps: 'transform,filter',
        onComplete: () => {
          el.classList.add('revealed');
        },
        scrollTrigger: {
          trigger: el,
          start: 'top 90%',
          once: true
        }
      }
    );
  });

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
          scrub: 0.5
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
        gsap.set(card, { opacity: 1, y: 0, scale: 1, clearProps: 'transform,filter' });
        card.classList.add('revealed');
      });
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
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

  if (bootPromise) return bootPromise;

  bootPromise = (async () => {
    isTornDown = false;
    const { Lenis, gsap, ScrollTrigger } = await loadEngines();
    activeGsap = gsap;
    activeScrollTrigger = ScrollTrigger;

    if (isMotionReduced() || isTornDown) {
      teardownMotion();
      attachNativeScrollSync();
      return;
    }

    detachNativeScrollSync();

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
      stop: () => lenis.stop(),
      start: () => lenis.start(),
      scrollTo: (target) => {
        lenis.start();
        lenis.scrollTo(target, {
          offset: -64,
          duration: 1.35,
          easing: BUTTERY_EASING
        });
      },
      refresh: () => ScrollTrigger.refresh(),
      setReduced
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
    ScrollTrigger.refresh();
  })();

  return bootPromise;
}

function setReduced(reduced: boolean): void {
  bootPromise = null;
  if (reduced) {
    document.documentElement.setAttribute('data-motion', 'reduced');
    teardownMotion();
    attachNativeScrollSync();
    window.__smoothScroll = {
      stop: () => {},
      start: () => {},
      scrollTo: scrollTargetInstant,
      refresh: () => {},
      setReduced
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
      scrollTargetInstant(targetEl);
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

  window.__smoothScroll = {
    stop: () => activeLenis?.stop(),
    start: () => activeLenis?.start(),
    scrollTo: (target) => {
      if (isMotionReduced()) {
        scrollTargetInstant(target);
        return;
      }
      if (activeLenis) {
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
    refresh: () => activeScrollTrigger?.refresh(),
    setReduced
  };

  if (isMotionReduced()) {
    teardownMotion();
    return;
  }

  // Trigger immediately on first user scroll/pointer/key interaction
  const onFirstInteraction = () => {
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((evt) => {
      window.removeEventListener(evt, onFirstInteraction);
    });
    void bootMotion();
  };
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((evt) => {
    window.addEventListener(evt, onFirstInteraction, { passive: true, once: true });
  });

  // Also boot automatically once page load settles without blocking LCP or hydration
  const schedulePostLoadBoot = () => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(() => void bootMotion(), { timeout: 1000 });
    } else {
      globalThis.setTimeout(() => void bootMotion(), 220);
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
