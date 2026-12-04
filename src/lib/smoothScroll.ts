export interface SmoothScrollApi {
  stop: () => void;
  start: () => void;
  scrollTo: (target: string | HTMLElement | number) => void;
  refresh?: () => void;
}

declare global {
  interface Window {
    __smoothScroll?: SmoothScrollApi;
  }
}

let initialized = false;

export async function initSmoothScroll(): Promise<void> {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouchOnly =
    window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches;

  const syncScrollIndicators = (scrollY: number) => {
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
  };

  if (prefersReduced) {
    syncScrollIndicators(window.scrollY || 0);
    window.addEventListener(
      'scroll',
      () => syncScrollIndicators(window.scrollY || 0),
      { passive: true }
    );
    window.__smoothScroll = {
      stop: () => {},
      start: () => {},
      scrollTo: (target) => {
        if (typeof target === 'number') {
          window.scrollTo({ top: target, behavior: 'auto' });
          return;
        }
        const el = typeof target === 'string' ? document.querySelector(target) : target;
        if (el instanceof HTMLElement) {
          el.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
      },
      refresh: () => {}
    };
    return;
  }

  const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([
    import('gsap'),
    import('gsap/ScrollTrigger')
  ]);

  gsap.registerPlugin(ScrollTrigger);
  document.documentElement.classList.add('gsap-ready');
  document.documentElement.dataset.gsapReady = '1';

  let lenisInstance: import('lenis').default | null = null;

  if (!isTouchOnly) {
    const { default: Lenis } = await import('lenis');
    lenisInstance = new Lenis({
      lerp: 0.085,
      duration: 1.25,
      easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.4,
      autoRaf: false
    });

    lenisInstance.on('scroll', ({ scroll }: { scroll: number }) => {
      ScrollTrigger.update();
      syncScrollIndicators(scroll);
    });

    gsap.ticker.add((time: number) => {
      lenisInstance?.raf(time * 1000);
    });
    gsap.ticker.lagSmoothing(0);

    const api: SmoothScrollApi = {
      stop: () => lenisInstance?.stop(),
      start: () => lenisInstance?.start(),
      scrollTo: (target) => {
        lenisInstance?.scrollTo(target, {
          offset: -64,
          duration: 1.15
        });
      },
      refresh: () => ScrollTrigger.refresh()
    };
    window.__smoothScroll = api;

    document.addEventListener('click', (e) => {
      const anchor = (e.target as HTMLElement | null)?.closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href || href === '#' || href.length < 2) return;
      const targetEl = document.querySelector<HTMLElement>(href);
      if (!targetEl) return;
      e.preventDefault();
      api.scrollTo(targetEl);
      if (window.history && window.history.pushState) {
        window.history.pushState(null, '', href);
      }
    });

    // Hero scroll-out scrubbed choreography (desktop fine pointer only)
    const heroEl = document.getElementById('hero');
    const heroText = heroEl?.querySelector<HTMLElement>('[data-hero-text]');
    const heroPortrait = heroEl?.querySelector<HTMLElement>('[data-hero-portrait]');
    if (heroEl && (heroText || heroPortrait)) {
      const heroTl = gsap.timeline({
        scrollTrigger: {
          trigger: heroEl,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.8
        }
      });
      if (heroText) {
        heroTl.to(
          heroText,
          { y: -48, scale: 0.96, opacity: 0.25, filter: 'blur(6px)', ease: 'none' },
          0
        );
      }
      if (heroPortrait) {
        heroTl.to(
          heroPortrait,
          { y: -86, scale: 0.96, opacity: 0.25, filter: 'blur(6px)', ease: 'none' },
          0
        );
      }
    }

    // Subtle scrubbed media parallax inside showcase cards
    const parallaxMedia = Array.from(document.querySelectorAll<HTMLElement>('[data-parallax-media]'));
    parallaxMedia.forEach((media) => {
      gsap.fromTo(
        media,
        { yPercent: -4 },
        {
          yPercent: 4,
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
  } else {
    window.addEventListener(
      'scroll',
      () => syncScrollIndicators(window.scrollY || 0),
      { passive: true }
    );
    window.__smoothScroll = {
      stop: () => {},
      start: () => {},
      scrollTo: (target) => {
        if (typeof target === 'number') {
          window.scrollTo({ top: target, behavior: 'smooth' });
          return;
        }
        const el = typeof target === 'string' ? document.querySelector(target) : target;
        if (el instanceof HTMLElement) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      },
      refresh: () => ScrollTrigger.refresh()
    };
  }

  // Unified blur-to-sharp scroll reveal choreography (Section & Card elements)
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
      { opacity: 0, y: 36, scale: 0.985, filter: 'blur(8px)' },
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

  // Keep ScrollTrigger positions synced when project filter toggles visible cards
  const projectsGrid = document.getElementById('projects-grid');
  if (projectsGrid && 'MutationObserver' in window) {
    let refreshTimer: number | undefined;
    const filterObserver = new MutationObserver(() => {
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

  syncScrollIndicators(window.scrollY || 0);
  ScrollTrigger.refresh();
}
