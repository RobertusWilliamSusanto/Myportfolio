// Direct Email Composer & Copy Email Functions (Available immediately)
window.openDirectEmail = function(e) {
  if (e && e.preventDefault) e.preventDefault();
  var email = 'robertuswilliamsusanto@gmail.com';
  var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile) {
    window.location.href = 'mailto:' + email;
  } else {
    var gmailUrl = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent(email);
    window.open(gmailUrl, '_blank', 'noopener,noreferrer');
  }
};

window.copyEmailAddress = function(btn) {
  var email = 'robertuswilliamsusanto@gmail.com';
  var label = btn.querySelector('.copy-label') || btn;
  var iconDefault = btn.querySelector('.copy-icon-default');
  var iconDone = btn.querySelector('.copy-icon-done');
  var liveEl = document.getElementById('clipboard-live');
  var originalText = btn.getAttribute('data-original-text') || label.textContent;
  var originalAria = btn.getAttribute('data-original-aria') || btn.getAttribute('aria-label');
  if (originalAria && !btn.getAttribute('data-original-aria')) {
    btn.setAttribute('data-original-aria', originalAria);
  }
  btn.setAttribute('data-original-text', originalText);

  var isId = (document.documentElement.lang || 'id') === 'id';
  var defaultFeedback = isId ? 'TERSALIN KE CLIPBOARD!' : 'COPIED TO CLIPBOARD!';
  var feedbackText = btn.getAttribute('data-copied-text') || defaultFeedback;
  var liveAnnouncement = isId
    ? email + ' berhasil disalin ke clipboard.'
    : email + ' copied to clipboard.';

  function showFeedback() {
    if (btn._copyTimer) clearTimeout(btn._copyTimer);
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
      requestAnimationFrame(function() { liveEl.textContent = liveAnnouncement; });
    }
    btn._copyTimer = setTimeout(function() {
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
    var ta = document.createElement('textarea');
    ta.value = email;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      var copied = document.execCommand('copy');
      if (copied) {
        showFeedback();
      } else {
        window.location.href = 'mailto:' + email;
      }
    } catch (err) {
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

document.addEventListener('DOMContentLoaded', function() {
  // 1. Theme toggle listeners (progressive View Transition API crossfade)
  var themeBtns = document.querySelectorAll('.theme-toggle-btn');
  var isReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function applyThemeToggle() {
    var isDark = document.documentElement.classList.contains('dark');
    if (isDark) {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      try { localStorage.setItem('theme', 'light'); } catch(e) {}
    } else {
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
      try { localStorage.setItem('theme', 'dark'); } catch(e) {}
    }
  }
  themeBtns.forEach(function(btn) {
    btn.addEventListener('click', function() {
      if (!isReducedMotion && document.startViewTransition) {
        document.startViewTransition(applyThemeToggle);
      } else {
        applyThemeToggle();
      }
    });
  });

  // 2. Mobile drawer navigation
  var drawer = document.getElementById('mobile-drawer');
  var drawerOpenBtn = document.getElementById('mobile-drawer-open');
  var drawerCloseBtn = document.getElementById('mobile-drawer-close');
  var drawerLinks = drawer ? drawer.querySelectorAll('a') : [];

  function openDrawer() {
    if (drawer) {
      drawer.classList.remove('hidden');
      drawer.setAttribute('aria-hidden', 'false');
      if (window.__smoothScroll) window.__smoothScroll.stop();
      document.body.style.overflow = 'hidden';
      if (drawerCloseBtn) drawerCloseBtn.focus();
    }
  }

  function closeDrawer() {
    if (drawer) {
      drawer.classList.add('hidden');
      drawer.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (window.__smoothScroll) window.__smoothScroll.start();
      if (drawerOpenBtn) drawerOpenBtn.focus();
    }
  }

  if (drawerOpenBtn) drawerOpenBtn.addEventListener('click', openDrawer);
  if (drawerCloseBtn) drawerCloseBtn.addEventListener('click', closeDrawer);
  drawerLinks.forEach(function(link) {
    link.addEventListener('click', closeDrawer);
  });

  // 3. Zero-Reflow IntersectionObserver for Active Section Highlighting + Transform Indicator
  var desktopNav = document.getElementById('desktop-nav');
  var desktopNavLinks = document.querySelectorAll('#desktop-nav a');
  var desktopIndicator = document.getElementById('desktop-nav-indicator');
  var bottomTrack = document.getElementById('bottom-nav-track');
  var bottomNavLinks = document.querySelectorAll('#bottom-nav a');
  var bottomIndicator = document.getElementById('bottom-nav-indicator');

  var navCache = { desktop: {}, bottom: {} };
  var currentActiveId = null;
  var hasMeasured = false;
  var measureScheduled = false;

  function measureNavGroup(container, links) {
    var map = {};
    if (!container) return map;
    var cRect = container.getBoundingClientRect();
    if (cRect.width === 0) return map;
    links.forEach(function(a) {
      var href = a.getAttribute('href');
      var r = a.getBoundingClientRect();
      if (href && r.width > 0) {
        map[href] = { x: Math.round((r.left - cRect.left) * 10) / 10, w: Math.round(r.width * 10) / 10 };
      }
    });
    return map;
  }

  function applyIndicator(indicator, metrics) {
    if (!indicator) return;
    if (metrics && metrics.w > 0) {
      indicator.style.transform = 'translate3d(' + metrics.x + 'px, 0, 0) scaleX(' + metrics.w + ')';
      indicator.style.opacity = '1';
    } else {
      indicator.style.opacity = '0';
    }
  }

  function measureAllNavs() {
    hasMeasured = true;
    measureScheduled = false;
    navCache.desktop = measureNavGroup(desktopNav, desktopNavLinks);
    navCache.bottom = measureNavGroup(bottomTrack, bottomNavLinks);
    if (currentActiveId) {
      applyIndicator(desktopIndicator, navCache.desktop['#' + currentActiveId]);
      applyIndicator(bottomIndicator, navCache.bottom['#' + currentActiveId]);
    }
  }

  function setActive(id) {
    currentActiveId = id;
    if (!hasMeasured) scheduleMeasure();
    desktopNavLinks.forEach(function(a) {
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

    bottomNavLinks.forEach(function(a) {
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

  function scheduleMeasure() {
    if (measureScheduled) return;
    measureScheduled = true;
    var runMeasure = function() {
      if (window.requestIdleCallback) {
        window.requestIdleCallback(measureAllNavs, { timeout: 2000 });
      } else {
        setTimeout(measureAllNavs, 400);
      }
    };
    if (document.readyState === 'complete') {
      runMeasure();
    } else {
      window.addEventListener('load', runMeasure, { once: true });
    }
  }

  window.addEventListener('load', scheduleMeasure, { once: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function() {
      if (hasMeasured) scheduleMeasure();
    });
  }
  var resizeRaf = 0;
  window.addEventListener('resize', function() {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(measureAllNavs);
  }, { passive: true });

  var sectionIds = ['about', 'projects', 'experience', 'skills', 'education', 'contact'];
  if ('IntersectionObserver' in window) {
    var navObserver = new IntersectionObserver(function(entries) {
      entries.forEach(function(entry) {
        if (entry.isIntersecting) {
          setActive(entry.target.id);
        }
      });
    }, {
      rootMargin: '-20% 0px -60% 0px'
    });

    sectionIds.forEach(function(id) {
      var el = document.getElementById(id);
      if (el) navObserver.observe(el);
    });
  }
});
