let attached = false;
let modPromise: Promise<typeof import('../lib/commandPalette')> | null = null;

function loadPalette() {
  if (!modPromise) {
    modPromise = import('../lib/commandPalette');
  }
  return modPromise;
}

function getLang(): 'id' | 'en' {
  return document.documentElement.lang === 'en' ? 'en' : 'id';
}

async function triggerOpen(sourceEl: HTMLElement | null): Promise<void> {
  const mod = await loadPalette();
  mod.openCommandPalette(getLang(), sourceEl);
}

function initCommandPaletteLoader(): void {
  if (attached) return;
  attached = true;

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      void triggerOpen(document.activeElement as HTMLElement | null);
    }
  });

  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-cmd-open]');
    if (!btn) return;
    e.preventDefault();
    void triggerOpen(btn);
  });

  const prefetch = () => {
    void loadPalette().then((mod) => {
      const warm = () => mod.warmCommandPalette?.(getLang());
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(warm, { timeout: 1200 });
      } else {
        globalThis.setTimeout(warm, 120);
      }
    });
  };
  window.addEventListener('scroll', prefetch, { once: true, passive: true });
  document.querySelectorAll<HTMLElement>('[data-cmd-open]').forEach((btn) => {
    btn.addEventListener('pointerenter', prefetch, { once: true, passive: true });
    btn.addEventListener('pointerdown', prefetch, { once: true, passive: true });
    btn.addEventListener('touchstart', prefetch, { once: true, passive: true });
    btn.addEventListener('focusin', prefetch, { once: true, passive: true });
  });
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCommandPaletteLoader, { once: true });
  } else {
    initCommandPaletteLoader();
  }
}
