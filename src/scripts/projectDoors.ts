export type RoomId = 'web' | 'desktop' | 'ai';

export interface OpenRoomOptions {
  animate?: boolean;
  pushHistory?: boolean;
  scrollToSection?: boolean;
  instantScroll?: boolean;
  focusTab?: boolean;
}

export interface ProjectDoorsApi {
  open: (room: RoomId, opts?: OpenRoomOptions) => void;
  getActiveRoom: () => RoomId;
}

declare global {
  interface Window {
    __projectDoors?: ProjectDoorsApi;
  }
}

const ROOM_ORDER: RoomId[] = ['web', 'desktop', 'ai'];
const HASH_TO_ROOM: Record<string, RoomId> = {
  '#projects-web': 'web',
  '#projects-desktop': 'desktop',
  '#projects-ai': 'ai'
};

const EASE_STANDARD = 'cubic-bezier(0.22, 1, 0.36, 1)';
const PANEL_DURATION_MS = 280;
const CARD_DURATION_MS = 200;
const CARD_BASE_DELAY_MS = 24;
const CARD_STAGGER_MS = 30;

let initialized = false;
let activeRoom: RoomId = 'web';
let activeAnims: Animation[] = [];
let pendingAnimRaf = 0;
let transitionSeq = 0;

export function parseRoomHash(hash: string): RoomId | null {
  return Object.prototype.hasOwnProperty.call(HASH_TO_ROOM, hash) ? HASH_TO_ROOM[hash] : null;
}

function isMotionSimplified(): boolean {
  const st = window.__motion?.getState();
  if (st) {
    return st.tier === 'lite' || st.userPref === 'reduced' || st.reduceAuto || st.saveDataAuto;
  }
  const d = document.documentElement;
  return (
    d.getAttribute('data-perf') === 'lite' ||
    d.getAttribute('data-motion') === 'reduced' ||
    d.getAttribute('data-reduce-auto') === 'true' ||
    d.getAttribute('data-save-data') === 'true'
  );
}

function cancelActiveAnimations(): void {
  if (pendingAnimRaf) {
    cancelAnimationFrame(pendingAnimRaf);
    pendingAnimRaf = 0;
  }
  for (const anim of activeAnims) {
    try {
      anim.cancel();
    } catch {}
  }
  activeAnims = [];
}

function scrollToProjects(instant: boolean): void {
  const section = document.getElementById('projects');
  if (!section) return;
  if (!instant && window.__smoothScroll && !isMotionSimplified()) {
    window.__smoothScroll.scrollTo('#projects');
    return;
  }
  section.scrollIntoView({
    behavior: instant || isMotionSimplified() ? 'auto' : 'smooth',
    block: 'start'
  });
}

function announceRoom(room: RoomId, count: number): void {
  const statusEl = document.getElementById('projects-room-status');
  if (!statusEl) return;
  const tab = document.getElementById(`door-${room}`);
  const title = tab?.querySelector('[data-door-title]')?.textContent?.trim() || room;
  const isId = document.documentElement.lang !== 'en';
  statusEl.textContent = isId
    ? `Menampilkan ${title} (${count} proyek)`
    : `Showing ${title} (${count} ${count === 1 ? 'project' : 'projects'})`;
}

function syncDomState(room: RoomId): HTMLElement | null {
  document.documentElement.setAttribute('data-active-room', room);

  for (const r of ROOM_ORDER) {
    const isCurrent = r === room;
    const btn = document.getElementById(`door-${r}`) as HTMLButtonElement | null;
    if (btn) {
      btn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
      btn.setAttribute('tabindex', isCurrent ? '0' : '-1');
      btn.classList.toggle('is-active', isCurrent);
    }

    const panel = document.getElementById(`room-${r}`);
    if (panel) {
      panel.hidden = !isCurrent;
      panel.inert = !isCurrent;
    }
  }

  const activePanel = document.getElementById(`room-${room}`);
  const cardCount = activePanel ? activePanel.querySelectorAll('[data-project-card]').length : 0;
  announceRoom(room, cardCount);
  return activePanel;
}

function playRoomTransition(panel: HTMLElement, prevIdx: number, nextIdx: number): void {
  if (isMotionSimplified() || typeof panel.animate !== 'function') return;

  const seq = ++transitionSeq;
  const dir = nextIdx >= prevIdx ? 1 : -1;

  // Defer WAAPI setup to next frame so synchronous DOM/ARIA swap paints cleanly first (lower 4x INP)
  pendingAnimRaf = requestAnimationFrame(() => {
    pendingAnimRaf = 0;
    if (seq !== transitionSeq) return;

    try {
      const panelAnim = panel.animate(
        [
          {
            opacity: 0,
            transform: `perspective(1100px) rotateY(${dir * 8}deg) translate3d(0, 6px, 0)`
          },
          {
            opacity: 1,
            transform: 'perspective(1100px) rotateY(0deg) translate3d(0, 0, 0)'
          }
        ],
        {
          duration: PANEL_DURATION_MS,
          easing: EASE_STANDARD,
          fill: 'none'
        }
      );
      activeAnims.push(panelAnim);
      void panelAnim.finished
        .catch(() => {})
        .finally(() => {
          if (seq === transitionSeq) {
            activeAnims = activeAnims.filter((a) => a !== panelAnim);
          }
        });
    } catch {}

    const cards = Array.from(panel.querySelectorAll<HTMLElement>('[data-project-card]'));
    cards.forEach((card, idx) => {
      if (typeof card.animate !== 'function') return;
      try {
        const cardAnim = card.animate(
          [
            { opacity: 0, transform: 'translate3d(0, 10px, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' }
          ],
          {
            duration: CARD_DURATION_MS,
            delay: CARD_BASE_DELAY_MS + Math.min(idx, 5) * CARD_STAGGER_MS,
            easing: EASE_STANDARD,
            fill: 'none'
          }
        );
        activeAnims.push(cardAnim);
        void cardAnim.finished
          .catch(() => {})
          .finally(() => {
            if (seq === transitionSeq) {
              activeAnims = activeAnims.filter((a) => a !== cardAnim);
            }
          });
      } catch {}
    });
  });
}

export function openProjectRoom(room: RoomId, opts: OpenRoomOptions = {}): void {
  const {
    animate = true,
    pushHistory = false,
    scrollToSection = false,
    instantScroll = false,
    focusTab = false
  } = opts;

  const prevRoom = activeRoom;
  const changed = prevRoom !== room;
  const prevIdx = ROOM_ORDER.indexOf(prevRoom);
  const nextIdx = ROOM_ORDER.indexOf(room);

  cancelActiveAnimations();
  activeRoom = room;

  const activePanel = syncDomState(room);

  if (focusTab) {
    document.getElementById(`door-${room}`)?.focus();
  }

  if (pushHistory) {
    const targetHash = `#projects-${room}`;
    if (window.location.hash !== targetHash && typeof history.pushState === 'function') {
      try {
        history.pushState({ room }, '', targetHash);
      } catch {}
    }
  }

  if (animate && changed && activePanel) {
    playRoomTransition(activePanel, prevIdx, nextIdx);
  }

  if (scrollToSection) {
    requestAnimationFrame(() => scrollToProjects(instantScroll));
  }
}

export function initProjectDoors(): void {
  if (initialized) return;
  const tablist = document.getElementById('projects-doors');
  if (!tablist) return;
  initialized = true;

  const initialHashRoom = parseRoomHash(window.location.hash);
  const attrRoom = document.documentElement.getAttribute('data-active-room');
  const startRoom: RoomId =
    initialHashRoom ||
    (attrRoom === 'desktop' || attrRoom === 'ai' || attrRoom === 'web' ? attrRoom : 'web');

  activeRoom = startRoom;
  syncDomState(startRoom);

  if (initialHashRoom) {
    requestAnimationFrame(() => scrollToProjects(true));
  }

  tablist.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-door-btn]');
    if (!btn) return;
    const room = btn.getAttribute('data-door-btn');
    if (room === 'web' || room === 'desktop' || room === 'ai') {
      openProjectRoom(room, { animate: true, pushHistory: true });
    }
  });

  tablist.addEventListener('keydown', (e) => {
    const target = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-door-btn]');
    if (!target) return;
    const current = target.getAttribute('data-door-btn') as RoomId | null;
    if (!current || !ROOM_ORDER.includes(current)) return;

    const idx = ROOM_ORDER.indexOf(current);
    let nextRoom: RoomId | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextRoom = ROOM_ORDER[(idx + 1) % ROOM_ORDER.length];
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextRoom = ROOM_ORDER[(idx - 1 + ROOM_ORDER.length) % ROOM_ORDER.length];
    } else if (e.key === 'Home') {
      nextRoom = ROOM_ORDER[0];
    } else if (e.key === 'End') {
      nextRoom = ROOM_ORDER[ROOM_ORDER.length - 1];
    }

    if (nextRoom) {
      e.preventDefault();
      openProjectRoom(nextRoom, { animate: true, pushHistory: false, focusTab: true });
    }
  });

  const projectsSection = document.getElementById('projects');
  projectsSection?.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (document.querySelector('dialog[open]')) return;
    const insidePanel = (e.target as HTMLElement | null)?.closest('[data-room-panel]');
    if (insidePanel) {
      e.preventDefault();
      document.getElementById(`door-${activeRoom}`)?.focus();
    }
  });

  const syncFromLocation = () => {
    const matched = parseRoomHash(window.location.hash);
    if (matched) {
      openProjectRoom(matched, { animate: true, pushHistory: false, scrollToSection: true });
      return;
    }
    if (!window.location.hash || window.location.hash === '#projects') {
      if (activeRoom !== 'web') {
        openProjectRoom('web', { animate: true, pushHistory: false });
      }
    }
  };

  window.addEventListener('popstate', syncFromLocation);
  window.addEventListener('hashchange', syncFromLocation);

  window.__projectDoors = {
    open: (room, opts) => openProjectRoom(room, opts),
    getActiveRoom: () => activeRoom
  };
}
