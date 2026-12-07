export {};

type CopyBtn = HTMLElement & { _copyTimer?: number };

// Direct Email Composer & Copy Email Functions
function openDirectEmail(e?: Event): void {
  if (e && e.preventDefault) e.preventDefault();
  const email = 'robertuswilliamsusanto@gmail.com';
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile) {
    window.location.href = 'mailto:' + email;
  } else {
    const gmailUrl = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(email);
    window.open(gmailUrl, '_blank', 'noopener,noreferrer');
  }
}

function copyEmailAddress(btnEl: HTMLElement): void {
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
}

let actionDelegationAttached = false;

function initMainUi(): void {
  if (!actionDelegationAttached) {
    actionDelegationAttached = true;
    document.addEventListener('click', (e) => {
      const actionEl = (e.target as Element | null)?.closest<HTMLElement>('[data-action]');
      if (!actionEl) return;
      const action = actionEl.getAttribute('data-action');
      if (action === 'copy-email') {
        copyEmailAddress(actionEl);
        return;
      }
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      if (action === 'open-email') {
        openDirectEmail(e);
      } else if (action === 'lang-switch' && actionEl instanceof HTMLAnchorElement) {
        if (window.location.hash) {
          const basePath = (actionEl.getAttribute('href') || '/').split('#')[0] || '/';
          actionEl.href = basePath + window.location.hash;
        }
      }
    });
  }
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
      if (tier === 'rich' && finePointer && !isReducedMotion() && typeof doc.startViewTransition === 'function') {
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

  // 4. Footer Single Reduced-Motion Switch + Live Status
  const switchBtn = document.getElementById('motion-reduce-switch') as HTMLButtonElement | null;
  const overrideBtn = document.getElementById('motion-override-enable') as HTMLButtonElement | null;
  const statusEl = document.getElementById('motion-status-label');

  const syncMotionSwitchUi = () => {
    const d = document.documentElement;
    const isId = (d.lang || 'id') === 'id';
    const st = window.__motion?.getState();
    const userReduced = st ? st.userPref === 'reduced' : d.getAttribute('data-motion') === 'reduced';
    const reduceAuto = st ? st.reduceAuto : d.getAttribute('data-reduce-auto') === 'true';
    const saveDataAuto = st ? st.saveDataAuto : d.getAttribute('data-save-data') === 'true';
    const govDowngraded = st ? st.govDowngraded : d.getAttribute('data-gov-downgraded') === '1';
    const activeTier = st ? st.tier : d.getAttribute('data-perf') || 'lite';
    const activeFx = st ? st.fx : d.getAttribute('data-fx') || '';
    const isUrlOverride = st ? st.isUrlOverride : false;
    const effectiveReduced = userReduced || reduceAuto || saveDataAuto;

    if (switchBtn) {
      switchBtn.setAttribute('aria-checked', effectiveReduced ? 'true' : 'false');
      switchBtn.classList.toggle('bg-secondary-container', effectiveReduced);
      switchBtn.classList.toggle('text-secondary-fixed', effectiveReduced);
      switchBtn.classList.toggle('border-secondary', effectiveReduced);
      const track = switchBtn.querySelector('.motion-switch-track');
      const thumb = switchBtn.querySelector('.motion-switch-thumb');
      track?.classList.toggle('bg-secondary', effectiveReduced);
      track?.classList.toggle('border-secondary', effectiveReduced);
      track?.classList.toggle('bg-surface-container-highest', !effectiveReduced);
      thumb?.classList.toggle('translate-x-4', effectiveReduced);
      thumb?.classList.toggle('translate-x-0.5', !effectiveReduced);
      thumb?.classList.toggle('bg-on-primary', effectiveReduced);
      thumb?.classList.toggle('bg-on-surface', !effectiveReduced);
    }

    if (overrideBtn) {
      overrideBtn.classList.toggle('hidden', !(reduceAuto || saveDataAuto));
    }

    if (statusEl) {
      if (isUrlOverride) {
        statusEl.textContent = isId
          ? `Mode pengembang: ${activeTier}${activeFx ? ` (FX ${activeFx})` : ''}`
          : `Developer override: ${activeTier}${activeFx ? ` (FX ${activeFx})` : ''}`;
      } else if (userReduced) {
        statusEl.textContent = isId ? 'Animasi dikurangi' : 'Reduced motion enabled';
      } else if (reduceAuto) {
        statusEl.textContent = isId
          ? 'Mengikuti preferensi sistem (kurangi animasi)'
          : 'Following system preference (reduced motion)';
      } else if (saveDataAuto) {
        statusEl.textContent = isId
          ? 'Mode hemat data (animasi dikurangi)'
          : 'Data Saver active (reduced motion)';
      } else if (govDowngraded) {
        statusEl.textContent = isId
          ? 'Animasi disederhanakan otomatis'
          : 'Animations simplified automatically';
      } else {
        statusEl.textContent = isId ? 'Animasi aktif (adaptif)' : 'Animations active (adaptive)';
      }
    }
  };

  syncMotionSwitchUi();
  document.addEventListener('motion:change', syncMotionSwitchUi);

  switchBtn?.addEventListener('click', () => {
    const currentlyChecked = switchBtn.getAttribute('aria-checked') === 'true';
    if (window.__motion) {
      window.__motion.setUserReduced(!currentlyChecked);
    } else if (window.__smoothScroll?.setReduced) {
      window.__smoothScroll.setReduced(!currentlyChecked);
    }
  });

  overrideBtn?.addEventListener('click', () => {
    window.__motion?.setUserReduced(false);
  });
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMainUi, { once: true });
  } else {
    initMainUi();
  }
}
