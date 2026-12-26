import type { RoomId } from './projectDoors';

const HASH_ROOMS = new Set(['#projects-web', '#projects-desktop', '#projects-ai']);

let attached = false;
let doorsReady = false;
let modPromise: Promise<typeof import('./projectDoors')> | null = null;

function loadDoors() {
  if (!modPromise) {
    modPromise = import('./projectDoors').then((mod) => {
      mod.initProjectDoors();
      doorsReady = true;
      return mod;
    });
  }
  return modPromise;
}

function isRoomId(val: string | null): val is RoomId {
  return val === 'web' || val === 'desktop' || val === 'ai';
}

function scheduleAfterLoad(): void {
  const start = () => {
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      window.requestIdleCallback(() => void loadDoors(), { timeout: 1200 });
    } else {
      globalThis.setTimeout(() => void loadDoors(), 250);
    }
  };
  if (document.readyState === 'complete') {
    start();
  } else {
    window.addEventListener('load', start, { once: true });
  }
}

function initProjectDoorsLoader(): void {
  if (attached) return;
  const tablist = document.getElementById('projects-doors');
  if (!tablist) return;
  attached = true;

  if (HASH_ROOMS.has(window.location.hash)) {
    void loadDoors();
  } else {
    scheduleAfterLoad();
  }

  tablist.addEventListener('click', (e) => {
    if (doorsReady) return;
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-door-btn]');
    const room = btn?.getAttribute('data-door-btn') || null;
    if (!isRoomId(room)) return;
    void loadDoors().then((mod) => {
      mod.openProjectRoom(room, { animate: true, pushHistory: true });
    });
  });

  const prefetch = () => {
    void loadDoors();
  };
  tablist.addEventListener('pointerenter', prefetch, { once: true, passive: true });
  tablist.addEventListener('focusin', prefetch, { once: true, passive: true });
  window.addEventListener(
    'hashchange',
    () => {
      if (HASH_ROOMS.has(window.location.hash)) {
        void loadDoors();
      }
    },
    { once: true }
  );
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initProjectDoorsLoader, { once: true });
  } else {
    initProjectDoorsLoader();
  }
}
