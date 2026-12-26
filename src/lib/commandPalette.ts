export type CommandCategory = 'proj' | 'nav' | 'act';

export interface PaletteCommand {
  id: string;
  category: CommandCategory;
  group: string;
  label: string;
  hint: string;
  keywords?: string;
  run: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgIcon(paths: string[], className: string, extraCircle?: [number, number, number]): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('class', className);
  if (extraCircle) {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', String(extraCircle[0]));
    circle.setAttribute('cy', String(extraCircle[1]));
    circle.setAttribute('r', String(extraCircle[2]));
    svg.appendChild(circle);
  }
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  return svg;
}

function createCategoryIcon(category: CommandCategory, className: string): SVGSVGElement {
  if (category === 'proj') {
    return createSvgIcon(['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z'], className);
  }
  if (category === 'nav') {
    return createSvgIcon(['M4 9h16', 'M4 15h16', 'M10 3L8 21', 'M16 3l-2 18'], className);
  }
  return createSvgIcon(['M13 2L4 14h7l-1 8 10-12h-7l0-8z'], className);
}

function buildCommands(lang: 'id' | 'en'): PaletteCommand[] {
  const isId = lang === 'id';
  const navGroup = isId ? 'Navigasi' : 'Navigation';
  const projGroup = isId ? 'Proyek' : 'Projects';
  const actGroup = isId ? 'Aksi' : 'Actions';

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
    category: 'nav',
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

  interface CatalogEntry {
    triggerId?: string;
    room?: 'web' | 'desktop' | 'ai';
    title?: string;
    badge?: string;
    category?: string;
    description?: string;
    techStack?: string[];
  }

  const seenTriggers = new Set<string>();
  const projCmds: PaletteCommand[] = [];
  let catalogEntries: CatalogEntry[] = [];
  const catalogEl = document.getElementById('project-catalog-data');
  if (catalogEl?.textContent) {
    try {
      const parsed = JSON.parse(catalogEl.textContent);
      if (Array.isArray(parsed)) catalogEntries = parsed as CatalogEntry[];
    } catch {}
  }

  if (catalogEntries.length > 0) {
    for (const item of catalogEntries) {
      const triggerId = item.triggerId || '';
      const title = item.title || '';
      if (!triggerId || !title || seenTriggers.has(triggerId)) continue;
      seenTriggers.add(triggerId);
      const room = item.room === 'desktop' || item.room === 'ai' ? item.room : 'web';
      const keywords = [
        item.description || '',
        item.badge || '',
        item.category || '',
        Array.isArray(item.techStack) ? item.techStack.join(' ') : ''
      ]
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      projCmds.push({
        id: `proj-${triggerId}`,
        category: 'proj',
        group: projGroup,
        label: title,
        hint: room,
        keywords,
        run: () => {
          if (window.__projectDoors) {
            window.__projectDoors.open(room, { animate: false, pushHistory: false });
          } else {
            document.getElementById(`door-${room}`)?.click();
          }
          document.querySelector<HTMLElement>(`[data-project-trigger="${triggerId}"]`)?.click();
        }
      });
    }
  } else {
    document.querySelectorAll<HTMLElement>('#projects article[data-project-card]').forEach((card) => {
      const titleBtn = card.querySelector<HTMLElement>('h3 button[data-project-trigger]');
      const triggerBtn = titleBtn || card.querySelector<HTMLElement>('[data-project-trigger]');
      const triggerId = triggerBtn?.getAttribute('data-project-trigger');
      const title = titleBtn?.textContent?.trim() || triggerBtn?.textContent?.trim() || '';
      if (!triggerId || !title || seenTriggers.has(triggerId)) return;
      seenTriggers.add(triggerId);
      const roomAttr = card.getAttribute('data-room');
      const room = roomAttr === 'desktop' || roomAttr === 'ai' ? roomAttr : 'web';
      projCmds.push({
        id: `proj-${triggerId}`,
        category: 'proj',
        group: projGroup,
        label: title,
        hint: room,
        keywords: card.textContent?.replace(/\s+/g, ' ').trim() || '',
        run: () => {
          window.__projectDoors?.open(room, { animate: false, pushHistory: false });
          triggerBtn?.click();
        }
      });
    });
  }

  const isMotionReducedNow = () => {
    const st = window.__motion?.getState();
    if (st) return st.userPref === 'reduced' || st.reduceAuto || st.saveDataAuto;
    return document.documentElement.getAttribute('data-motion') === 'reduced';
  };
  const currentlyReduced = isMotionReducedNow();
  const actionCmds: PaletteCommand[] = [
    {
      id: 'act-motion',
      category: 'act',
      group: actGroup,
      label: isId
        ? (currentlyReduced ? 'Aktifkan animasi' : 'Kurangi animasi')
        : (currentlyReduced ? 'Enable animations' : 'Reduce motion'),
      hint: currentlyReduced ? 'motion: normal' : 'motion: reduced',
      run: () => {
        const nextReduced = !isMotionReducedNow();
        if (window.__motion) {
          window.__motion.setUserReduced(nextReduced);
        } else if (window.__smoothScroll?.setReduced) {
          window.__smoothScroll.setReduced(nextReduced);
        }
      }
    },
    {
      id: 'act-theme',
      category: 'act',
      group: actGroup,
      label: isId ? 'Ganti Tema Gelap / Terang' : 'Toggle Dark / Light Theme',
      hint: 'theme',
      run: () => {
        document.querySelector<HTMLElement>('.theme-toggle-btn')?.click();
      }
    },
    {
      id: 'act-lang',
      category: 'act',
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
      category: 'act',
      group: actGroup,
      label: isId ? 'Salin Alamat Email' : 'Copy Email Address',
      hint: 'clipboard',
      run: () => {
        const btn = document.querySelector<HTMLElement>('button[data-action="copy-email"]');
        if (btn) btn.click();
      }
    },
    {
      id: 'act-cv',
      category: 'act',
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
  'w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs sm:text-sm min-h-[44px] border transition-colors duration-150 cursor-pointer';
const BTN_ACTIVE = `${BTN_BASE} bg-surface-container-high border-secondary/40 text-primary font-medium`;
const BTN_INACTIVE = `${BTN_BASE} bg-transparent border-transparent text-on-surface hover:bg-surface-container hover:text-primary`;
const ICON_ACTIVE = 'w-4 h-4 shrink-0 fill-none stroke-current text-secondary';
const ICON_INACTIVE = 'w-4 h-4 shrink-0 fill-none stroke-current text-on-surface-variant/75';

interface CachedEntry {
  cmd: PaletteCommand;
  searchText: string;
  btn: HTMLButtonElement;
  iconEl: SVGSVGElement;
  leftEl: HTMLSpanElement;
  rightEl: HTMLSpanElement;
}

interface CachedGroup {
  el: HTMLDivElement;
  indices: number[];
}

let cachedLang: 'id' | 'en' | null = null;
let cachedDialog: HTMLDialogElement | null = null;
let cachedShell: HTMLElement | null = null;
let cachedInput: HTMLInputElement | null = null;
let cachedList: HTMLElement | null = null;
let cachedEmpty: HTMLElement | null = null;
let cachedCloseBtn: HTMLButtonElement | null = null;
let cachedEntries: CachedEntry[] = [];
let cachedGroups: CachedGroup[] = [];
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

function updateActiveVisual(prevPos: number, nextPos: number, shouldScroll = false): void {
  if (prevPos >= 0 && prevPos < visibleIndices.length) {
    const prevEntry = cachedEntries[visibleIndices[prevPos]];
    if (prevEntry) {
      prevEntry.btn.className = BTN_INACTIVE;
      prevEntry.btn.setAttribute('aria-selected', 'false');
      prevEntry.iconEl.setAttribute('class', ICON_INACTIVE);
    }
  }
  if (nextPos >= 0 && nextPos < visibleIndices.length) {
    const nextEntry = cachedEntries[visibleIndices[nextPos]];
    if (nextEntry) {
      nextEntry.btn.className = BTN_ACTIVE;
      nextEntry.btn.setAttribute('aria-selected', 'true');
      nextEntry.iconEl.setAttribute('class', ICON_ACTIVE);
      cachedInput?.setAttribute('aria-activedescendant', nextEntry.btn.id);
      if (shouldScroll) {
        nextEntry.btn.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
  }
  cachedInput?.removeAttribute('aria-activedescendant');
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
  for (const group of cachedGroups) {
    group.el.hidden = !group.indices.some((idx) => !cachedEntries[idx]?.btn.hidden);
  }
  if (prevIdx >= 0 && cachedEntries[prevIdx]) {
    cachedEntries[prevIdx].btn.className = BTN_INACTIVE;
    cachedEntries[prevIdx].btn.setAttribute('aria-selected', 'false');
    cachedEntries[prevIdx].iconEl.setAttribute('class', ICON_INACTIVE);
  }
  activeVisiblePos = 0;
  if (cachedEmpty) {
    cachedEmpty.classList.toggle('hidden', visibleIndices.length > 0);
  }
  if (visibleIndices.length > 0) {
    updateActiveVisual(-1, 0, false);
  } else {
    cachedInput?.removeAttribute('aria-activedescendant');
  }
}

function refreshDynamicActionLabels(lang: 'id' | 'en'): void {
  const isId = lang === 'id';
  const st = window.__motion?.getState();
  const currentlyReduced = st
    ? st.userPref === 'reduced' || st.reduceAuto || st.saveDataAuto
    : document.documentElement.getAttribute('data-motion') === 'reduced';
  for (const entry of cachedEntries) {
    const { cmd, leftEl, rightEl } = entry;
    if (cmd.id === 'act-motion') {
      cmd.label = isId
        ? (currentlyReduced ? 'Aktifkan animasi' : 'Kurangi animasi')
        : (currentlyReduced ? 'Enable animations' : 'Reduce motion');
      cmd.hint = currentlyReduced ? 'motion: normal' : 'motion: reduced';
    } else {
      continue;
    }
    if (leftEl.textContent !== cmd.label) leftEl.textContent = cmd.label;
    if (rightEl.textContent !== cmd.hint) rightEl.textContent = cmd.hint;
    entry.searchText = `${cmd.label} ${cmd.group} ${cmd.hint}`.toLowerCase();
  }
}

function createFooterHint(keyText: string, descText: string): HTMLSpanElement {
  const wrap = document.createElement('span');
  wrap.className = 'inline-flex items-center gap-1.5';
  const kbd = document.createElement('kbd');
  kbd.className =
    'inline-flex items-center px-1.5 py-0.5 rounded bg-surface-container border border-outline/20 font-mono text-[10px] text-primary';
  kbd.textContent = keyText;
  const label = document.createElement('span');
  label.textContent = descText;
  wrap.appendChild(kbd);
  wrap.appendChild(label);
  return wrap;
}

function buildDialogStructure(dialog: HTMLDialogElement, lang: 'id' | 'en'): void {
  const isId = lang === 'id';
  const shell = document.createElement('div');
  shell.setAttribute('data-cmd-shell', '');
  shell.className = 'flex flex-col max-h-[78vh]';

  // Part 1: Detached Floating Pill Input Bar
  const pillBar = document.createElement('div');
  pillBar.className =
    'flex items-center gap-3 rounded-full px-5 py-3.5 bg-surface-container-low border border-outline/30 shadow-[var(--elevation-hero)] focus-within:border-secondary/60 focus-within:ring-1 focus-within:ring-secondary/40 transition-colors';

  const searchIcon = createSvgIcon(
    ['M20 20l-3.5-3.5'],
    'w-[18px] h-[18px] fill-none stroke-current text-secondary shrink-0',
    [11, 11, 7]
  );

  const label = document.createElement('label');
  label.htmlFor = 'cmd-palette-input';
  label.className = 'sr-only';
  label.textContent = isId ? 'Cari proyek, bagian, atau aksi' : 'Search projects, sections, or actions';

  const input = document.createElement('input');
  input.id = 'cmd-palette-input';
  input.type = 'text';
  input.autocomplete = 'off';
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'true');
  input.setAttribute('aria-controls', 'cmd-palette-list');
  input.setAttribute('aria-autocomplete', 'list');
  input.placeholder = isId ? 'Cari proyek, bagian, atau aksi...' : 'Search projects, sections, or actions...';
  input.className =
    'w-full bg-transparent border-0 outline-none text-sm sm:text-[15px] text-primary placeholder:text-on-surface-variant/60 focus:outline-none focus-visible:outline-none';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'cmd-palette-close';
  closeBtn.className =
    'shrink-0 inline-flex items-center justify-center px-2.5 py-1 rounded-full bg-surface-container border border-outline/25 font-mono text-xs tracking-wider text-on-surface-variant hover:text-primary hover:border-outline/45 transition-colors cursor-pointer';
  closeBtn.setAttribute('aria-label', isId ? 'Tutup menu perintah' : 'Close command palette');
  closeBtn.textContent = 'ESC';

  pillBar.appendChild(searchIcon);
  pillBar.appendChild(label);
  pillBar.appendChild(input);
  pillBar.appendChild(closeBtn);

  // Part 2: Detached Results Panel
  const panel = document.createElement('div');
  panel.className =
    'mt-2.5 rounded-2xl bg-surface-container-low border border-outline/25 shadow-[var(--elevation-card)] overflow-hidden flex flex-col min-h-0';

  const list = document.createElement('div');
  list.id = 'cmd-palette-list';
  list.setAttribute('role', 'listbox');
  list.className = 'cmd-palette-scroll p-2 overflow-y-auto flex flex-col gap-0.5 max-h-[52vh]';

  const empty = document.createElement('div');
  empty.id = 'cmd-palette-empty';
  empty.className = 'hidden px-4 py-8 text-center font-mono text-xs text-on-surface-variant';
  empty.textContent = isId ? 'Tidak ada hasil yang cocok.' : 'No matching commands.';

  const footer = document.createElement('div');
  footer.className =
    'border-t border-outline/15 bg-surface-container-lowest/40 px-4 py-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-on-surface-variant';
  const dot1 = document.createElement('span');
  dot1.setAttribute('aria-hidden', 'true');
  dot1.className = 'text-outline/50';
  dot1.textContent = '·';
  const dot2 = dot1.cloneNode(true) as HTMLSpanElement;
  footer.appendChild(createFooterHint('↑↓', isId ? 'Navigasi' : 'Navigate'));
  footer.appendChild(dot1);
  footer.appendChild(createFooterHint('↵', isId ? 'Pilih' : 'Select'));
  footer.appendChild(dot2);
  footer.appendChild(createFooterHint('ESC', isId ? 'Tutup' : 'Close'));

  panel.appendChild(list);
  panel.appendChild(empty);
  panel.appendChild(footer);

  shell.appendChild(pillBar);
  shell.appendChild(panel);
  dialog.replaceChildren(shell);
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
      dialog.setAttribute('aria-label', isId ? 'Menu perintah cepat' : 'Quick command palette');
      dialog.className =
        'project-dialog cmd-palette-dialog backdrop:bg-black/75 bg-transparent border-0 p-0 shadow-none max-w-[680px] w-[calc(100%-2rem)] mt-[12vh] mb-auto mx-auto text-on-surface overflow-visible z-[220] focus:outline-none';
      buildDialogStructure(dialog, lang);
      document.body.appendChild(dialog);
      cachedDialog = dialog;
    }

    cachedShell = cachedDialog.querySelector<HTMLElement>('[data-cmd-shell]');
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

    cachedList.addEventListener(
      'pointermove',
      (e) => {
        const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-cmd-idx]');
        if (!btn) return;
        const idx = Number(btn.getAttribute('data-cmd-idx'));
        const nextPos = visibleIndices.indexOf(idx);
        if (nextPos !== -1 && nextPos !== activeVisiblePos) {
          updateActiveVisual(activeVisiblePos, nextPos, false);
          activeVisiblePos = nextPos;
        }
      },
      { passive: true }
    );

    cachedInput.addEventListener('input', () => {
      const val = cachedInput?.value || '';
      isFilterDirty = val.trim().length > 0;
      applyFilter(val);
    });

    cachedDialog.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' && visibleIndices.length > 0) {
        e.preventDefault();
        const next = (activeVisiblePos + 1) % visibleIndices.length;
        updateActiveVisual(activeVisiblePos, next, true);
        activeVisiblePos = next;
      } else if (e.key === 'ArrowUp' && visibleIndices.length > 0) {
        e.preventDefault();
        const next = (activeVisiblePos - 1 + visibleIndices.length) % visibleIndices.length;
        updateActiveVisual(activeVisiblePos, next, true);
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
      if (e.target === cachedDialog || e.target === cachedShell) closePalette(true);
    });
    cachedCloseBtn.addEventListener('click', () => closePalette(true));
  }

  if (cachedLang !== lang && cachedList) {
    cachedLang = lang;
    const cmds = buildCommands(lang);
    const frag = document.createDocumentFragment();
    cachedEntries = new Array(cmds.length);
    cachedGroups = [];

    const order: CommandCategory[] = ['proj', 'nav', 'act'];
    const groupedIndices: Record<CommandCategory, number[]> = { proj: [], nav: [], act: [] };
    cmds.forEach((cmd, idx) => groupedIndices[cmd.category].push(idx));

    let isFirst = true;
    for (const cat of order) {
      const indices = groupedIndices[cat];
      if (indices.length === 0) continue;
      const groupWrap = document.createElement('div');
      groupWrap.setAttribute('role', 'group');
      const headingId = `cmd-grp-${cat}`;
      groupWrap.setAttribute('aria-labelledby', headingId);

      const heading = document.createElement('div');
      heading.id = headingId;
      heading.setAttribute('role', 'presentation');
      heading.className =
        'text-[11px] font-mono uppercase tracking-wider text-on-surface-variant/70 px-3 pt-2.5 pb-1 select-none';
      heading.textContent = cmds[indices[0]].group;
      groupWrap.appendChild(heading);

      for (const idx of indices) {
        const cmd = cmds[idx];
        const activeInit = isFirst;
        isFirst = false;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = `cmd-opt-${cmd.id}`;
        btn.setAttribute('data-cmd-idx', String(idx));
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', activeInit ? 'true' : 'false');
        btn.className = activeInit ? BTN_ACTIVE : BTN_INACTIVE;

        const leftWrap = document.createElement('span');
        leftWrap.className = 'flex items-center gap-2.5 min-w-0';
        const iconEl = createCategoryIcon(cmd.category, activeInit ? ICON_ACTIVE : ICON_INACTIVE);
        const leftEl = document.createElement('span');
        leftEl.className = 'truncate';
        leftEl.textContent = cmd.label;
        leftWrap.appendChild(iconEl);
        leftWrap.appendChild(leftEl);

        const rightEl = document.createElement('span');
        rightEl.className =
          'font-mono text-[11px] px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant/85 shrink-0';
        rightEl.textContent = cmd.hint;

        btn.appendChild(leftWrap);
        btn.appendChild(rightEl);
        groupWrap.appendChild(btn);

        cachedEntries[idx] = {
          cmd,
          searchText: `${cmd.label} ${cmd.group} ${cmd.hint}${cmd.keywords ? ` ${cmd.keywords}` : ''}`
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase(),
          btn,
          iconEl,
          leftEl,
          rightEl
        };
      }

      cachedGroups.push({ el: groupWrap, indices });
      frag.appendChild(groupWrap);
    }

    cachedList.replaceChildren(frag);
    visibleIndices = cmds.map((_, i) => i);
    activeVisiblePos = 0;
    if (cachedEntries[0]) {
      cachedInput?.setAttribute('aria-activedescendant', cachedEntries[0].btn.id);
    }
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
