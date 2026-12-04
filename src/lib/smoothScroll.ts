export interface SmoothScrollApi {
  stop: () => void;
  start: () => void;
  scrollTo: (target: string | HTMLElement | number) => void;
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

  if (prefersReduced || isTouchOnly) {
    window.__smoothScroll = {
      stop: () => {},
      start: () => {},
      scrollTo: (target) => {
        if (typeof target === 'number') {
          window.scrollTo({ top: target, behavior: prefersReduced ? 'auto' : 'smooth' });
          return;
        }
        const el = typeof target === 'string' ? document.querySelector(target) : target;
        if (el instanceof HTMLElement) {
          el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
        }
      }
    };
    return;
  }

  const { default: Lenis } = await import('lenis');
  const lenis = new Lenis({
    lerp: 0.085,
    duration: 1.15,
    smoothWheel: true,
    wheelMultiplier: 0.95,
    touchMultiplier: 1.5,
    autoRaf: true
  });

  lenis.on('scroll', ({ scroll }: { scroll: number }) => {
    syncScrollIndicators(scroll);
  });

  const api: SmoothScrollApi = {
    stop: () => lenis.stop(),
    start: () => lenis.start(),
    scrollTo: (target) => {
      lenis.scrollTo(target, {
        offset: -64,
        duration: 1.05
      });
    }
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
}
