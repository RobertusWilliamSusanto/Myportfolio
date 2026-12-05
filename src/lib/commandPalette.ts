export interface PaletteCommand {
  id: string;
  group: string;
  label: string;
  hint: string;
  run: () => void;
}

function buildCommands(lang: 'id' | 'en'): PaletteCommand[] {
  const isId = lang === 'id';
  const navGroup = isId ? 'Navigasi' : 'Navigation';
  const projGroup = isId ? 'Proyek Teknis' : 'Projects';
  const actGroup = isId ? 'Aksi Cepat' : 'Quick Actions';

  const sections: Array<{ id: string; label: string; hint: string }> = isId
    ? [
        { id: 'about', label: 'Tentang & Profil', hint: '#about' },
        { id: 'projects', label: 'Portofolio Proyek', hint: '#projects' },
        { id: 'experience', label: 'Pengalaman & Kepemimpinan', hint: '#experience' },
        { id: 'skills', label: 'Matriks Keahlian', hint: '#skills' },
        { id: 'education', label: 'Pendidikan & Sertifikasi', hint: '#education' },
        { id: 'contact', label: 'Kontak & Email', hint: '#contact' }
      ]
    : [
        { id: 'about', label: 'About & Profile', hint: '#about' },
        { id: 'projects', label: 'Technical Projects', hint: '#projects' },
        { id: 'experience', label: 'Experience & Leadership', hint: '#experience' },
        { id: 'skills', label: 'Skills Matrix', hint: '#skills' },
        { id: 'education', label: 'Education & Certifications', hint: '#education' },
        { id: 'contact', label: 'Contact & Email', hint: '#contact' }
      ];

  const navCmds: PaletteCommand[] = sections.map((s) => ({
    id: `nav-${s.id}`,
    group: navGroup,
    label: s.label,
    hint: s.hint,
    run: () => {
      if (window.__smoothScroll) {
        window.__smoothScroll.scrollTo('#' + s.id);
      } else {
        document.getElementById(s.id)?.scrollIntoView({ behavior: 'auto' });
      }
    }
  }));

  const seenTriggers = new Set<string>();
  const projCmds: PaletteCommand[] = [];
  document.querySelectorAll<HTMLElement>('#projects-grid article').forEach((card) => {
    const titleBtn = card.querySelector<HTMLElement>('h3 button[data-project-trigger]');
    const triggerBtn = titleBtn || card.querySelector<HTMLElement>('[data-project-trigger]');
    const triggerId = triggerBtn?.getAttribute('data-project-trigger');
    const title = titleBtn?.textContent?.trim() || triggerBtn?.textContent?.trim() || '';
    if (!triggerId || !title || seenTriggers.has(triggerId)) return;
    seenTriggers.add(triggerId);
    projCmds.push({
      id: `proj-${triggerId}`,
      group: projGroup,
      label: title,
      hint: card.getAttribute('data-domain') || '',
      run: () => triggerBtn?.click()
    });
  });

  const currentlyReduced = document.documentElement.getAttribute('data-motion') === 'reduced';
  const currentPerfPref = document.documentElement.getAttribute('data-perf-pref') || 'auto';
  const currentFx = document.documentElement.getAttribute('data-fx') || '';
  const setPerfAndReload = (mode: 'auto' | 'full' | 'rich' | 'lite') => {
    try {
      localStorage.setItem('perf', mode);
      sessionStorage.removeItem('perf_gov_fx');
      sessionStorage.removeItem('perf_gov_level');
      if (mode !== 'lite') {
        localStorage.removeItem('motion');
      }
    } catch {}
    const url = new URL(window.location.href);
    url.searchParams.delete('perf');
    url.searchParams.delete('fx');
    window.location.replace(url.toString());
  };
  const setFxAndReload = (fxVal: '1' | '2' | '3') => {
    try {
      localStorage.setItem('perf', 'rich');
      localStorage.setItem('fx', fxVal);
      localStorage.removeItem('motion');
      sessionStorage.removeItem('perf_gov_fx');
      sessionStorage.removeItem('perf_gov_level');
    } catch {}
    const url = new URL(window.location.href);
    url.searchParams.delete('perf');
    url.searchParams.delete('fx');
    window.location.replace(url.toString());
  };
  const actionCmds: PaletteCommand[] = [
    {
      id: 'act-perf-auto',
      group: actGroup,
      label: isId ? 'Motion: Auto (Deteksi Perangkat & OS)' : 'Motion: Auto (Device & OS Aware)',
      hint: currentPerfPref === 'auto' ? 'active' : 'perf: auto',
      run: () => setPerfAndReload('auto')
    },
    {
      id: 'act-perf-rich',
      group: actGroup,
      label: isId ? 'Motion: Rich (Sinematik Mobile)' : 'Motion: Rich (Mobile Cinematic)',
      hint: currentPerfPref === 'rich' ? 'active' : 'perf: rich',
      run: () => setPerfAndReload('rich')
    },
    {
      id: 'act-perf-full',
      group: actGroup,
      label: isId ? 'Motion: Full (Lenis & GSAP Penuh)' : 'Motion: Full (Lenis & GSAP)',
      hint: currentPerfPref === 'full' ? 'active' : 'perf: full',
      run: () => setPerfAndReload('full')
    },
    {
      id: 'act-perf-lite',
      group: actGroup,
      label: isId ? 'Motion: Lite (Scroll Native Ringan)' : 'Motion: Lite (Native Light Scroll)',
      hint: currentPerfPref === 'lite' ? 'active' : 'perf: lite',
      run: () => setPerfAndReload('lite')
    },
    {
      id: 'act-fx-1',
      group: actGroup,
      label: isId ? 'FX Level 1: Dasar Seimbang' : 'FX Level 1: Balanced Rich',
      hint: currentFx === '1' ? 'active' : 'fx: 1',
      run: () => setFxAndReload('1')
    },
    {
      id: 'act-fx-2',
      group: actGroup,
      label: isId ? 'FX Level 2: Gerak Hidup (Default)' : 'FX Level 2: Alive Motion (Default)',
      hint: currentFx === '2' ? 'active' : 'fx: 2',
      run: () => setFxAndReload('2')
    },
    {
      id: 'act-fx-3',
      group: actGroup,
      label: isId ? 'FX Level 3: Efek Maksimal' : 'FX Level 3: Maximum Effects',
      hint: currentFx === '3' ? 'active' : 'fx: 3',
      run: () => setFxAndReload('3')
    },
    {
      id: 'act-motion',
      group: actGroup,
      label: isId
        ? (currentlyReduced ? 'Aktifkan Animasi & Smooth Scroll' : 'Kurangi Gerakan (Reduced Motion)')
        : (currentlyReduced ? 'Enable Full Motion & Smooth Scroll' : 'Reduce Motion'),
      hint: currentlyReduced ? 'motion: full' : 'motion: reduced',
      run: () => {
        const nextReduced = document.documentElement.getAttribute('data-motion') !== 'reduced';
        try {
          localStorage.setItem('motion', nextReduced ? 'reduced' : 'full');
        } catch {}
        if (window.__smoothScroll?.setReduced) {
          window.__smoothScroll.setReduced(nextReduced);
        } else if (nextReduced) {
          document.documentElement.setAttribute('data-motion', 'reduced');
        } else {
          document.documentElement.removeAttribute('data-motion');
        }
      }
    },
    {
      id: 'act-theme',
      group: actGroup,
      label: isId ? 'Ganti Tema Gelap / Terang' : 'Toggle Dark / Light Theme',
      hint: 'theme',
      run: () => {
        document.querySelector<HTMLElement>('.theme-toggle-btn')?.click();
      }
    },
    {
      id: 'act-lang',
      group: actGroup,
      label: isId ? 'Switch to English (/en)' : 'Ganti ke Bahasa Indonesia (/)',
      hint: isId ? '/en' : '/',
      run: () => {
        const hash = window.location.hash || '';
        window.location.href = (isId ? '/en' : '/') + hash;
      }
    },
    {
      id: 'act-copy',
      group: actGroup,
      label: isId ? 'Salin Alamat Email' : 'Copy Email Address',
      hint: 'clipboard',
      run: () => {
        const btn = document.querySelector<HTMLElement>('button[onclick*="copyEmailAddress"]');
        if (btn) btn.click();
      }
    },
    {
      id: 'act-cv',
      group: actGroup,
      label: isId ? 'Unduh CV (PDF)' : 'Download CV (PDF)',
      hint: 'CV.pdf',
      run: () => {
        const a = document.querySelector<HTMLAnchorElement>('a[href="/CV.pdf"]');
        if (a) a.click();
      }
    }
  ];

  return [...projCmds, ...navCmds, ...actionCmds];
}

const BTN_BASE =
  'w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left text-xs sm:text-sm min-h-[44px] cursor-pointer';
const BTN_ACTIVE = `${BTN_BASE} bg-secondary-container text-secondary-fixed font-semibold`;
const BTN_INACTIVE = `${BTN_BASE} text-on-surface hover:bg-surface-container-high`;

interface CachedEntry {
  cmd: PaletteCommand;
  searchText: string;
  btn: HTMLButtonElement;
  leftEl: HTMLSpanElement;
  rightEl: HTMLSpanElement;
}

let cachedLang: 'id' | 'en' | null = null;
let cachedDialog: HTMLDialogElement | null = null;
let cachedInput: HTMLInputElement | null = null;
let cachedList: HTMLElement | null = null;
let cachedEmpty: HTMLElement | null = null;
let cachedCloseBtn: HTMLButtonElement | null = null;
let cachedEntries: CachedEntry[] = [];
let visibleIndices: number[] = [];
let activeVisiblePos = 0;
let isFilterDirty = false;
let currentTriggerEl: HTMLElement | null = null;
let isPaletteOpen = false;
let shouldRestoreFocusOnClose = true;

function unlockScroll(): void {
  if (!isPaletteOpen) return;
  isPaletteOpen = false;
  window.__smoothScroll?.start();
}

function closePalette(restoreFocus: boolean): void {
  shouldRestoreFocusOnClose = restoreFocus;
  if (cachedDialog?.open) {
    cachedDialog.close();
  } else {
    unlockScroll();
    if (restoreFocus && currentTriggerEl && document.contains(currentTriggerEl)) {
      const el = currentTriggerEl;
      requestAnimationFrame(() => el.focus());
    }
    shouldRestoreFocusOnClose = true;
  }
}

function updateActiveVisual(prevPos: number, nextPos: number): void {
  if (prevPos >= 0 && prevPos < visibleIndices.length) {
    const prevEntry = cachedEntries[visibleIndices[prevPos]];
    if (prevEntry) {
      prevEntry.btn.className = BTN_INACTIVE;
      prevEntry.btn.setAttribute('aria-selected', 'false');
    }
  }
  if (nextPos >= 0 && nextPos < visibleIndices.length) {
    const nextEntry = cachedEntries[visibleIndices[nextPos]];
    if (nextEntry) {
      nextEntry.btn.className = BTN_ACTIVE;
      nextEntry.btn.setAttribute('aria-selected', 'true');
    }
  }
}

function applyFilter(rawQuery: string): void {
  const q = rawQuery.trim().toLowerCase();
  const prevIdx = visibleIndices[activeVisiblePos] ?? -1;
  visibleIndices = [];
  for (let i = 0; i < cachedEntries.length; i += 1) {
    const entry = cachedEntries[i];
    const match = !q || entry.searchText.includes(q);
    entry.btn.hidden = !match;
    if (match) visibleIndices.push(i);
  }
  if (prevIdx >= 0 && cachedEntries[prevIdx]) {
    cachedEntries[prevIdx].btn.className = BTN_INACTIVE;
    cachedEntries[prevIdx].btn.setAttribute('aria-selected', 'false');
  }
  activeVisiblePos = 0;
  if (cachedEmpty) {
    cachedEmpty.classList.toggle('hidden', visibleIndices.length > 0);
  }
  if (visibleIndices.length > 0) {
    updateActiveVisual(-1, 0);
  }
}

function refreshDynamicActionLabels(lang: 'id' | 'en'): void {
  const isId = lang === 'id';
  const currentlyReduced = document.documentElement.getAttribute('data-motion') === 'reduced';
  const currentPerfPref = document.documentElement.getAttribute('data-perf-pref') || 'auto';
  const currentFx = document.documentElement.getAttribute('data-fx') || '';
  for (const entry of cachedEntries) {
    const { cmd, leftEl, rightEl } = entry;
    if (cmd.id === 'act-motion') {
      cmd.label = isId
        ? (currentlyReduced ? 'Aktifkan Animasi & Smooth Scroll' : 'Kurangi Gerakan (Reduced Motion)')
        : (currentlyReduced ? 'Enable Full Motion & Smooth Scroll' : 'Reduce Motion');
      cmd.hint = currentlyReduced ? 'motion: full' : 'motion: reduced';
    } else if (cmd.id === 'act-perf-auto') {
      cmd.hint = currentPerfPref === 'auto' ? 'active' : 'perf: auto';
    } else if (cmd.id === 'act-perf-rich') {
      cmd.hint = currentPerfPref === 'rich' ? 'active' : 'perf: rich';
    } else if (cmd.id === 'act-perf-full') {
      cmd.hint = currentPerfPref === 'full' ? 'active' : 'perf: full';
    } else if (cmd.id === 'act-perf-lite') {
      cmd.hint = currentPerfPref === 'lite' ? 'active' : 'perf: lite';
    } else if (cmd.id === 'act-fx-1') {
      cmd.hint = currentFx === '1' ? 'active' : 'fx: 1';
    } else if (cmd.id === 'act-fx-2') {
      cmd.hint = currentFx === '2' ? 'active' : 'fx: 2';
    } else if (cmd.id === 'act-fx-3') {
      cmd.hint = currentFx === '3' ? 'active' : 'fx: 3';
    } else {
      continue;
    }
    const nextRight = `${cmd.group} · ${cmd.hint}`;
    if (leftEl.textContent !== cmd.label) leftEl.textContent = cmd.label;
    if (rightEl.textContent !== nextRight) rightEl.textContent = nextRight;
    entry.searchText = `${cmd.label} ${cmd.group} ${cmd.hint}`.toLowerCase();
  }
}

function ensurePaletteDom(lang: 'id' | 'en'): void {
  const isId = lang === 'id';
  if (!cachedDialog) {
    const existing = document.getElementById('cmd-palette-dialog') as HTMLDialogElement | null;
    if (existing) {
      cachedDialog = existing;
    } else {
      const dialog = document.createElement('dialog');
      dialog.id = 'cmd-palette-dialog';
      dialog.setAttribute('aria-modal', 'true');
      dialog.setAttribute('data-lenis-prevent', '');
      dialog.setAttribute('aria-label', isId ? 'Menu perintah cepat' : 'Quick command palette');
      dialog.className =
        'project-dialog backdrop:bg-black/85 bg-surface-container border border-outline-variant/40 rounded-2xl p-0 max-w-lg w-[92vw] text-on-surface shadow-2xl m-auto z-[220] focus:outline-none';
      dialog.innerHTML = `
        <div class="flex flex-col max-h-[75vh]">
          <div class="flex items-center gap-2 px-4 py-3 border-b border-outline-variant/25">
            <span class="font-mono text-xs text-secondary font-bold" aria-hidden="true">&gt;_</span>
            <label for="cmd-palette-input" class="sr-only">${isId ? 'Cari proyek, bagian, atau aksi' : 'Search projects, sections, or actions'}</label>
            <input id="cmd-palette-input" type="text" autocomplete="off" placeholder="${isId ? 'Cari proyek, bagian, atau aksi...' : 'Search projects, sections, or actions...'}" class="w-full bg-transparent text-sm text-primary placeholder:text-outline focus:outline-none" />
            <button type="button" id="cmd-palette-close" class="px-2 py-1 rounded bg-surface-container-high font-mono text-[11px] text-outline hover:text-primary min-h-[36px] cursor-pointer" aria-label="${isId ? 'Tutup menu perintah' : 'Close command palette'}">ESC</button>
          </div>
          <div id="cmd-palette-list" role="listbox" class="p-2 overflow-y-auto flex flex-col gap-1 max-h-[55vh]"></div>
          <div id="cmd-palette-empty" class="hidden px-3 py-6 text-center font-mono text-xs text-outline">${isId ? 'Tidak ada hasil yang cocok.' : 'No matching commands.'}</div>
        </div>
      `;
      document.body.appendChild(dialog);
      cachedDialog = dialog;
    }

    cachedInput = cachedDialog.querySelector<HTMLInputElement>('#cmd-palette-input')!;
    cachedList = cachedDialog.querySelector<HTMLElement>('#cmd-palette-list')!;
    cachedEmpty = cachedDialog.querySelector<HTMLElement>('#cmd-palette-empty')!;
    cachedCloseBtn = cachedDialog.querySelector<HTMLButtonElement>('#cmd-palette-close')!;

    cachedList.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-cmd-idx]');
      if (!btn) return;
      const idx = Number(btn.getAttribute('data-cmd-idx'));
      const entry = cachedEntries[idx];
      if (!entry) return;
      closePalette(false);
      entry.cmd.run();
    });

    cachedInput.addEventListener('input', () => {
      const val = cachedInput?.value || '';
      isFilterDirty = val.trim().length > 0;
      applyFilter(val);
    });

    cachedDialog.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' && visibleIndices.length > 0) {
        e.preventDefault();
        const next = (activeVisiblePos + 1) % visibleIndices.length;
        updateActiveVisual(activeVisiblePos, next);
        activeVisiblePos = next;
      } else if (e.key === 'ArrowUp' && visibleIndices.length > 0) {
        e.preventDefault();
        const next = (activeVisiblePos - 1 + visibleIndices.length) % visibleIndices.length;
        updateActiveVisual(activeVisiblePos, next);
        activeVisiblePos = next;
      } else if (e.key === 'Enter' && document.activeElement === cachedInput && visibleIndices.length > 0) {
        e.preventDefault();
        const chosen = cachedEntries[visibleIndices[activeVisiblePos]];
        if (chosen) {
          closePalette(false);
          chosen.cmd.run();
        }
      } else if (e.key === 'Tab' && cachedInput && cachedCloseBtn) {
        const visibleBtns: HTMLElement[] = [];
        for (const i of visibleIndices) {
          const b = cachedEntries[i]?.btn;
          if (b && !b.hidden) visibleBtns.push(b);
        }
        const focusables = [cachedInput, cachedCloseBtn, ...visibleBtns];
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    cachedDialog.addEventListener('close', () => {
      unlockScroll();
      const restore = shouldRestoreFocusOnClose;
      shouldRestoreFocusOnClose = true;
      if (restore && currentTriggerEl && document.contains(currentTriggerEl)) {
        const el = currentTriggerEl;
        requestAnimationFrame(() => el.focus());
      }
    });
    cachedDialog.addEventListener('click', (e: MouseEvent) => {
      if (e.target === cachedDialog) closePalette(true);
    });
    cachedCloseBtn.addEventListener('click', () => closePalette(true));
  }

  if (cachedLang !== lang && cachedList) {
    cachedLang = lang;
    const cmds = buildCommands(lang);
    const frag = document.createDocumentFragment();
    cachedEntries = cmds.map((cmd, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `cmd-opt-${cmd.id}`;
      btn.setAttribute('data-cmd-idx', String(idx));
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
      btn.className = idx === 0 ? BTN_ACTIVE : BTN_INACTIVE;
      const leftEl = document.createElement('span');
      leftEl.className = 'truncate';
      leftEl.textContent = cmd.label;
      const rightEl = document.createElement('span');
      rightEl.className = 'font-mono text-[11px] opacity-75 shrink-0';
      rightEl.textContent = `${cmd.group} · ${cmd.hint}`;
      btn.appendChild(leftEl);
      btn.appendChild(rightEl);
      frag.appendChild(btn);
      return {
        cmd,
        searchText: `${cmd.label} ${cmd.group} ${cmd.hint}`.toLowerCase(),
        btn,
        leftEl,
        rightEl
      };
    });
    cachedList.replaceChildren(frag);
  }
}

export function warmCommandPalette(lang: 'id' | 'en'): void {
  ensurePaletteDom(lang);
}

export function openCommandPalette(
  lang: 'id' | 'en',
  triggerEl: HTMLElement | null
): void {
  currentTriggerEl = triggerEl;
  requestAnimationFrame(() => {
    ensurePaletteDom(lang);
    refreshDynamicActionLabels(lang);

    if (isFilterDirty) {
      if (cachedInput) cachedInput.value = '';
      applyFilter('');
      isFilterDirty = false;
    } else if (visibleIndices.length === 0 && cachedEntries.length > 0) {
      applyFilter('');
    }

    if (cachedDialog && !cachedDialog.open) {
      isPaletteOpen = true;
      cachedDialog.showModal();
      window.__smoothScroll?.stop();
      cachedInput?.focus({ preventScroll: true });
    }
  });
}
