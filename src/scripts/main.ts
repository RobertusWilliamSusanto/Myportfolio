export {};

declare global {
  interface Window {
    openDirectEmail?: (e?: Event) => void;
    copyEmailAddress?: (btn: HTMLElement) => void;
  }
}

type CopyBtn = HTMLElement & { _copyTimer?: number };

// Direct Email Composer & Copy Email Functions (Available immediately)
window.openDirectEmail = function (e?: Event) {
  if (e && e.preventDefault) e.preventDefault();
  const email = 'robertuswilliamsusanto@gmail.com';
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile) {
    window.location.href = 'mailto:' + email;
  } else {
    const gmailUrl = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(email);
    window.open(gmailUrl, '_blank', 'noopener,noreferrer');
  }
};

window.copyEmailAddress = function (btnEl: HTMLElement) {
  const btn = btnEl as CopyBtn;
  const email = 'robertuswilliamsusanto@gmail.com';
  const label = btn.querySelector('.copy-label') || btn;
  const iconDefault = btn.querySelector('.copy-icon-default');
  const iconDone = btn.querySelector('.copy-icon-done');
  const liveEl = document.getElementById('clipboard-live');
  const originalText = btn.getAttribute('data-original-text') || label.textContent || '';
  const originalAria = btn.getAttribute('data-original-aria') || btn.getAttribute('aria-label');
  if (originalAria && !btn.getAttribute('data-original-aria')) {
    btn.setAttribute('data-original-aria', originalAria);
  }
  btn.setAttribute('data-original-text', originalText);

  const isId = (document.documentElement.lang || 'id') === 'id';
  const defaultFeedback = isId ? 'TERSALIN KE CLIPBOARD!' : 'COPIED TO CLIPBOARD!';
  const feedbackText = btn.getAttribute('data-copied-text') || defaultFeedback;
  const liveAnnouncement = isId
    ? email + ' berhasil disalin ke clipboard.'
    : email + ' copied to clipboard.';

  function showFeedback() {
    if (btn._copyTimer) window.clearTimeout(btn._copyTimer);
    if (!btn.dataset.lockedWidth && btn.offsetWidth > 0) {
      btn.dataset.lockedWidth = String(btn.offsetWidth);
      btn.style.minWidth = btn.offsetWidth + 'px';
    }
    label.textContent = feedbackText;
    if (originalAria) {
      btn.setAttribute('aria-label', feedbackText);
    }
    if (iconDefault && iconDone) {
      iconDefault.classList.add('hidden');
      iconDone.classList.remove('hidden');
    }
    btn.classList.add('bg-secondary-container', 'text-secondary-fixed', 'is-copied');
    if (liveEl) {
      liveEl.textContent = '';
      requestAnimationFrame(() => {
        liveEl.textContent = liveAnnouncement;
      });
    }
    btn._copyTimer = window.setTimeout(() => {
      label.textContent = originalText;
      if (originalAria) {
        btn.setAttribute('aria-label', originalAria);
      }
      if (iconDefault && iconDone) {
        iconDone.classList.add('hidden');
        iconDefault.classList.remove('hidden');
      }
      btn.classList.remove('bg-secondary-container', 'text-secondary-fixed', 'is-copied');
      btn.style.minWidth = '';
      delete btn.dataset.lockedWidth;
    }, 2200);
  }

  function fallbackCopy() {
    const ta = document.createElement('textarea');
    ta.value = email;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      const copied = document.execCommand('copy');
      if (copied) {
        showFeedback();
      } else {
        window.location.href = 'mailto:' + email;
      }
    } catch {
      window.location.href = 'mailto:' + email;
    }
    if (ta.parentNode) document.body.removeChild(ta);
  }

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(email).then(showFeedback).catch(fallbackCopy);
  } else {
    fallbackCopy();
  }
};

function initMainUi(): void {
  // 1. Theme toggle listeners (progressive View Transition API crossfade)
  const themeBtns = document.querySelectorAll<HTMLElement>('.theme-toggle-btn');
  const isReducedMotion = () =>
    document.documentElement.getAttribute('data-motion') === 'reduced' ||
    document.documentElement.getAttribute('data-reduce-auto') === 'true';
  let themeSwapTimer = 0;
  let deferRestoreTimer = 0;
  let deferredSections: HTMLElement[] = [];
  const restoreDeferredSections = () => {
    if (deferRestoreTimer) {
      globalThis.clearTimeout(deferRestoreTimer);
      deferRestoreTimer = 0;
    }
    if (!deferredSections.length) return;
    for (const el of deferredSections) {
      el.classList.remove('theme-swap-defer');
      el.style.height = '';
    }
    deferredSections = [];
  };
  const applyThemeToggle = (suppressTransitions = false) => {
    const docEl = document.documentElement;
    if (suppressTransitions) {
      if (themeSwapTimer) globalThis.clearTimeout(themeSwapTimer);
      if (deferRestoreTimer) {
        globalThis.clearTimeout(deferRestoreTimer);
        deferRestoreTimer = 0;
      }
      const pendingDefer: Array<[HTMLElement, number]> = [];
      if (deferredSections.length === 0) {
        const vh = window.innerHeight;
        for (const el of document.querySelectorAll<HTMLElement>('main section, footer')) {
          const r = el.getBoundingClientRect();
          if (r.height > 0 && (r.bottom < -120 || r.top > vh + 120)) {
            pendingDefer.push([el, r.height]);
          }
        }
      }
      docEl.classList.add('theme-switching');
      if (pendingDefer.length > 0) {
        for (const [el, h] of pendingDefer) {
          el.style.height = `${h}px`;
          el.classList.add('theme-swap-defer');
          deferredSections.push(el);
        }
      }
    }
    const isDark = docEl.classList.contains('dark');
    const nextTheme = isDark ? 'light' : 'dark';
    if (!docEl.classList.replace(isDark ? 'dark' : 'light', nextTheme)) {
      docEl.classList.add(nextTheme);
    }
    globalThis.setTimeout(() => {
      try {
        localStorage.setItem('theme', nextTheme);
      } catch {}
    }, 0);
    if (suppressTransitions) {
      window.requestAnimationFrame(() => {
        deferRestoreTimer = window.setTimeout(restoreDeferredSections, 50);
      });
      themeSwapTimer = window.setTimeout(() => {
        themeSwapTimer = 0;
        restoreDeferredSections();
        docEl.classList.remove('theme-switching');
      }, 320);
    }
  };
  themeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const doc = document as Document & { startViewTransition?: (cb: () => void) => void };
      const tier = document.documentElement.getAttribute('data-perf') || 'lite';
      const finePointer = Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
      if ((tier === 'rich' || tier === 'full') && finePointer && !isReducedMotion() && typeof doc.startViewTransition === 'function') {
        doc.startViewTransition(() => applyThemeToggle(false));
      } else {
        applyThemeToggle(true);
      }
    });
  });

  // 2. Mobile drawer navigation
  const drawer = document.getElementById('mobile-drawer');
  const drawerOpenBtn = document.getElementById('mobile-drawer-open');
  const drawerCloseBtn = document.getElementById('mobile-drawer-close');
  const drawerLinks = drawer ? drawer.querySelectorAll('a') : [];

  const openDrawer = () => {
    if (drawer && drawer.classList.contains('hidden')) {
      drawer.classList.remove('hidden');
      drawer.setAttribute('aria-hidden', 'false');
      window.__smoothScroll?.stop();
      drawerCloseBtn?.focus();
    }
  };

  const closeDrawer = () => {
    if (drawer && !drawer.classList.contains('hidden')) {
      drawer.classList.add('hidden');
      drawer.setAttribute('aria-hidden', 'true');
      window.__smoothScroll?.start();
      drawerOpenBtn?.focus();
    }
  };

  drawerOpenBtn?.addEventListener('click', openDrawer);
  drawerCloseBtn?.addEventListener('click', closeDrawer);
  drawerLinks.forEach((link) => {
    link.addEventListener('click', closeDrawer);
  });

  // 3. Zero-Reflow IntersectionObserver for Active Section Highlighting + Transform Indicator
  const desktopNav = document.getElementById('desktop-nav');
  const desktopNavLinks = document.querySelectorAll<HTMLAnchorElement>('#desktop-nav a');
  const desktopIndicator = document.getElementById('desktop-nav-indicator');
  const bottomTrack = document.getElementById('bottom-nav-track');
  const bottomNavLinks = document.querySelectorAll<HTMLAnchorElement>('#bottom-nav a');
  const bottomIndicator = document.getElementById('bottom-nav-indicator');

  interface NavMetric {
    x: number;
    w: number;
  }
  const navCache: { desktop: Record<string, NavMetric>; bottom: Record<string, NavMetric> } = {
    desktop: {},
    bottom: {}
  };
  let currentActiveId: string | null = null;
  let hasMeasured = false;
  let measureScheduled = false;

  function measureNavGroup(
    container: HTMLElement | null,
    links: NodeListOf<HTMLAnchorElement>
  ): Record<string, NavMetric> {
    const map: Record<string, NavMetric> = {};
    if (!container) return map;
    const cRect = container.getBoundingClientRect();
    if (cRect.width === 0) return map;
    links.forEach((a) => {
      const href = a.getAttribute('href');
      const r = a.getBoundingClientRect();
      if (href && r.width > 0) {
        map[href] = {
          x: Math.round((r.left - cRect.left) * 10) / 10,
          w: Math.round(r.width * 10) / 10
        };
      }
    });
    return map;
  }

  function applyIndicator(indicator: HTMLElement | null, metrics?: NavMetric): void {
    if (!indicator) return;
    if (metrics && metrics.w > 0) {
      indicator.style.transform = `translate3d(${metrics.x}px, 0, 0) scaleX(${metrics.w})`;
      indicator.style.opacity = '1';
    } else {
      indicator.style.opacity = '0';
    }
  }

  function measureAllNavs(): void {
    hasMeasured = true;
    measureScheduled = false;
    const isDesktop = window.innerWidth >= 1024;
    navCache.desktop = isDesktop ? measureNavGroup(desktopNav, desktopNavLinks) : {};
    navCache.bottom = isDesktop ? {} : measureNavGroup(bottomTrack, bottomNavLinks);
    if (currentActiveId) {
      applyIndicator(desktopIndicator, navCache.desktop['#' + currentActiveId]);
      applyIndicator(bottomIndicator, navCache.bottom['#' + currentActiveId]);
    }
  }

  function scheduleMeasure(): void {
    if (measureScheduled) return;
    measureScheduled = true;
    const runMeasure = () => {
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(measureAllNavs, { timeout: 2000 });
      } else {
        globalThis.setTimeout(measureAllNavs, 400);
      }
    };
    if (document.readyState === 'complete') {
      runMeasure();
    } else {
      window.addEventListener('load', runMeasure, { once: true });
    }
  }

  function setActive(id: string): void {
    if (id === currentActiveId) return;
    currentActiveId = id;
    if (!hasMeasured) scheduleMeasure();
    desktopNavLinks.forEach((a) => {
      if (a.getAttribute('href') === '#' + id) {
        a.classList.add('text-primary', 'bg-surface-container');
        a.classList.remove('text-on-surface-variant');
        a.setAttribute('aria-current', 'page');
      } else {
        a.classList.remove('text-primary', 'bg-surface-container');
        a.classList.add('text-on-surface-variant');
        a.removeAttribute('aria-current');
      }
    });

    bottomNavLinks.forEach((a) => {
      if (a.getAttribute('href') === '#' + id) {
        a.classList.add('text-primary', 'font-medium');
        a.classList.remove('text-on-surface-variant');
        a.setAttribute('aria-current', 'page');
      } else {
        a.classList.remove('text-primary', 'font-medium');
        a.classList.add('text-on-surface-variant');
        a.removeAttribute('aria-current');
      }
    });

    if (hasMeasured) {
      applyIndicator(desktopIndicator, navCache.desktop['#' + id]);
      applyIndicator(bottomIndicator, navCache.bottom['#' + id]);
    }
  }

  if (document.fonts && document.fonts.ready) {
    void document.fonts.ready.then(() => {
      if (hasMeasured) scheduleMeasure();
    });
  }
  let resizeRaf = 0;
  window.addEventListener(
    'resize',
    () => {
      if (!hasMeasured) return;
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(measureAllNavs);
    },
    { passive: true }
  );

  const sectionIds = ['about', 'projects', 'experience', 'skills', 'education', 'contact'];
  if (typeof IntersectionObserver === 'function') {
    try {
      const navObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              setActive(entry.target.id);
            }
          });
        },
        {
          rootMargin: '-20% 0px -60% 0px'
        }
      );

      sectionIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) navObserver.observe(el);
      });
    } catch {}
  }

  // 4. Footer Motion Control (Tier & FX Level Switcher + OS Reduced-Motion Status)
  const syncMotionUi = () => {
    const d = document.documentElement;
    const pref = d.getAttribute('data-perf-pref') || 'auto';
    const activeTier = d.getAttribute('data-perf') || 'lite';
    const activeFx = d.getAttribute('data-fx') || '';
    const reduceAuto = d.getAttribute('data-reduce-auto') === 'true';
    const isId = (d.lang || 'id') === 'id';

    document.querySelectorAll<HTMLButtonElement>('[data-perf-choice]').forEach((b) => {
      const active = b.getAttribute('data-perf-choice') === pref;
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.classList.toggle('bg-secondary-container', active);
      b.classList.toggle('text-secondary-fixed', active);
      b.classList.toggle('border-secondary', active);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-fx-choice]').forEach((b) => {
      const active = activeTier === 'rich' && b.getAttribute('data-fx-choice') === activeFx;
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
      b.classList.toggle('bg-secondary-container', active);
      b.classList.toggle('text-secondary-fixed', active);
      b.classList.toggle('border-secondary', active);
    });

    const statusEl = document.getElementById('motion-status-label');
    if (statusEl) {
      if (reduceAuto) {
        statusEl.textContent = isId
          ? 'Aktif: Lite (OS prefers-reduced-motion; pilih Rich/Full untuk override)'
          : 'Active: Lite (OS prefers-reduced-motion; choose Rich/Full to override)';
      } else if (activeTier === 'rich') {
        statusEl.textContent = `${isId ? 'Aktif' : 'Active'}: ${pref === 'auto' ? 'Auto → ' : ''}Rich (FX ${activeFx || '1'})`;
      } else {
        statusEl.textContent = `${isId ? 'Aktif' : 'Active'}: ${pref === 'auto' ? 'Auto → ' : ''}${activeTier}`;
      }
    }
  };
  syncMotionUi();

  const applyMotionPrefAndReload = (nextPerf: string | null, nextFx: string | null) => {
    try {
      if (nextPerf) {
        localStorage.setItem('perf', nextPerf);
        if (nextPerf !== 'lite') localStorage.removeItem('motion');
      }
      if (nextFx) {
        localStorage.setItem('fx', nextFx);
        localStorage.removeItem('motion');
      }
      sessionStorage.removeItem('perf_gov_fx');
      sessionStorage.removeItem('perf_gov_level');
    } catch {}
    const url = new URL(window.location.href);
    url.searchParams.delete('perf');
    url.searchParams.delete('fx');
    window.location.replace(url.toString());
  };

  document.querySelectorAll<HTMLButtonElement>('[data-perf-choice]').forEach((b) => {
    b.addEventListener('click', () => {
      const choice = b.getAttribute('data-perf-choice');
      if (choice) applyMotionPrefAndReload(choice, null);
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-fx-choice]').forEach((b) => {
    b.addEventListener('click', () => {
      const fxChoice = b.getAttribute('data-fx-choice');
      if (fxChoice) applyMotionPrefAndReload('rich', fxChoice);
    });
  });
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMainUi, { once: true });
  } else {
    initMainUi();
  }
}
