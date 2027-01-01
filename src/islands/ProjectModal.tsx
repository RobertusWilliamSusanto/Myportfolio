import { useState, useEffect, useRef } from 'preact/hooks';
import type { ProjectCatalogItem } from '../data/projectCatalog';
import { lazyAnimate, prefersReducedMotion } from '../lib/lazyMotion';

type ModalTab = 'overview' | 'architecture' | 'stack';
type ModalProjectItem = Omit<ProjectCatalogItem, 'id' | 'flagship' | 'impact' | 'highlights' | 'image' | 'imageAlt' | 'imageOrientation' | 'todoUrl'>;

interface Props {
  lang?: 'id' | 'en';
  triggerIds?: string[];
  catalog?: ModalProjectItem[];
}

let cachedJsonCatalog: ModalProjectItem[] | null = null;

function readModalCatalog(propCatalog?: ModalProjectItem[]): ModalProjectItem[] {
  if (propCatalog && propCatalog.length > 0) return propCatalog;
  if (cachedJsonCatalog) return cachedJsonCatalog;
  if (typeof document !== 'undefined') {
    const el = document.getElementById('project-catalog-data');
    if (el?.textContent) {
      try {
        cachedJsonCatalog = JSON.parse(el.textContent) as ModalProjectItem[];
        return cachedJsonCatalog;
      } catch {}
    }
  }
  return [];
}

export default function ProjectModal({ lang = 'id', triggerIds, catalog }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openSeq, setOpenSeq] = useState(0);
  const [activeTab, setActiveTab] = useState<ModalTab>('overview');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const clearTimerRef = useRef<number | null>(null);
  const isOpenRef = useRef<boolean>(false);
  const scrollLockedRef = useRef<boolean>(false);

  const acquireScrollLock = () => {
    if (scrollLockedRef.current) return;
    scrollLockedRef.current = true;
    window.__smoothScroll?.stop();
  };

  const releaseScrollLock = () => {
    if (!scrollLockedRef.current) return;
    scrollLockedRef.current = false;
    window.__smoothScroll?.start();
  };

  const selectTab = (next: ModalTab, focusIdx?: number) => {
    setActiveTab(next);
    if (panelRef.current) panelRef.current.scrollTop = 0;
    if (typeof focusIdx === 'number') {
      tabRefs.current[focusIdx]?.focus();
    }
    requestAnimationFrame(() => {
      if (panelRef.current) {
        void lazyAnimate(
          panelRef.current,
          { opacity: [0.35, 1], transform: ['translateY(5px)', 'translateY(0)'] },
          { duration: 0.18 }
        );
      }
    });
  };

  const scheduleClearSelected = () => {
    if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    const reduced = prefersReducedMotion();
    const supportsDiscrete =
      typeof CSS !== 'undefined' && CSS.supports && CSS.supports('transition-behavior', 'allow-discrete');
    clearTimerRef.current = window.setTimeout(() => {
      if (!dialogRef.current?.open) setSelectedId(null);
    }, reduced || !supportsDiscrete ? 0 : 260);
  };

  const closeModal = () => {
    if (dialogRef.current && dialogRef.current.open) {
      dialogRef.current.close();
    } else {
      handleDialogClose();
    }
  };

  const handleDialogClose = () => {
    releaseScrollLock();
    if (!isOpenRef.current) return;
    isOpenRef.current = false;
    scheduleClearSelected();
    const trigger = lastTriggerRef.current;
    if (trigger && document.contains(trigger)) {
      requestAnimationFrame(() => trigger.focus());
    }
  };

  const handleDialogKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !dialogRef.current) return;
    const focusables = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  useEffect(() => {
    if (selectedId && dialogRef.current && !dialogRef.current.open) {
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
      if (panelRef.current) panelRef.current.scrollTop = 0;
      isOpenRef.current = true;
      dialogRef.current.showModal();
      acquireScrollLock();
    }
  }, [selectedId, openSeq]);

  useEffect(() => () => releaseScrollLock(), []);

  useEffect(() => {
    const warm = () => {
      readModalCatalog(catalog);
    };
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const id = window.requestIdleCallback(warm, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const tid = globalThis.setTimeout(warm, 500);
    return () => globalThis.clearTimeout(tid);
  }, [catalog]);

  useEffect(() => {
    const allowedIds = new Set(
      triggerIds && triggerIds.length > 0
        ? triggerIds
        : (catalog || []).map((c) => c.triggerId)
    );
    const handleTrigger = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-project-trigger]');
      if (target) {
        const pid = target.getAttribute('data-project-trigger');
        if (pid && (allowedIds.size === 0 || allowedIds.has(pid))) {
          e.preventDefault();
          if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
          lastTriggerRef.current = target;
          setActiveTab('overview');
          setSelectedId(pid);
          setOpenSeq((n) => n + 1);
        }
      }
    };

    document.addEventListener('click', handleTrigger);
    return () => {
      document.removeEventListener('click', handleTrigger);
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    };
  }, [triggerIds, catalog]);

  const resolvedCatalog = selectedId ? readModalCatalog(catalog) : [];
  const project = selectedId ? resolvedCatalog.find((c) => c.triggerId === selectedId) || null : null;

  const closeAria = lang === 'id' ? 'Tutup dialog modal' : 'Close dialog';
  const highlightsLabel = lang === 'id' ? 'Sorotan Arsitektur Teknis' : 'Technical Architecture Highlights';
  const techLabel = lang === 'id' ? 'Teknologi & Pustaka' : 'Technologies & Libraries';
  const escLabel = lang === 'id' ? '[Tekan ESC untuk menutup]' : '[ESC to close]';
  const isRelease = Boolean(project?.releaseUrl);
  const primaryActionUrl = project?.releaseUrl || project?.demoUrl || null;
  const liveLabel = isRelease
    ? (lang === 'id' ? 'Unduh Installer' : 'Download Installer')
    : (lang === 'id' ? 'Buka Live Demo' : 'Live App / Portal');
  const repoLabel = lang === 'id' ? 'Lihat Source Code' : 'Repository';
  const tabs: Array<{ key: ModalTab; label: string }> =
    lang === 'id'
      ? [
          { key: 'overview', label: 'Ringkasan' },
          { key: 'architecture', label: 'Arsitektur' },
          { key: 'stack', label: 'Stack' }
        ]
      : [
          { key: 'overview', label: 'Overview' },
          { key: 'architecture', label: 'Architecture' },
          { key: 'stack', label: 'Stack' }
        ];

  const handleTabKeyDown = (e: KeyboardEvent, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      selectTab(tabs[nextIdx].key, nextIdx);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      class="project-dialog backdrop:bg-black/85 bg-surface-container border border-outline-variant/20 rounded-2xl p-0 max-w-2xl w-[calc(100vw-2*var(--page-gutter))] lg:w-[92vw] max-h-[88dvh] overflow-hidden text-on-surface shadow-2xl m-auto z-[200] focus:outline-none"
      onClose={handleDialogClose}
      onKeyDown={handleDialogKeyDown}
      onClick={(e) => {
        if (e.target === dialogRef.current) closeModal();
      }}
      aria-modal="true"
      aria-labelledby={project ? 'project-dialog-title' : undefined}
    >
      {project && (
        <div class="flex flex-col max-h-[88dvh] overflow-hidden">
          {/* Header & Modal Section Tabs (Fixed) */}
          <div class="shrink-0 px-4 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pt-8 pb-4 flex flex-col gap-4 bg-surface-container">
            <div class="flex items-start justify-between gap-4 border-b border-outline-variant/20 pb-4">
              <div class="flex flex-col gap-1.5 min-w-0">
                <div class="flex flex-wrap items-center gap-1.5 lg:gap-2">
                  <span class="px-2.5 py-0.5 rounded bg-secondary-container text-secondary-fixed font-mono text-[11px] font-semibold whitespace-nowrap">
                    {project.badge}
                  </span>
                  <span class="font-mono text-[11px] text-outline uppercase tracking-wider whitespace-nowrap">
                    {project.category}
                  </span>
                </div>
                <h2 id="project-dialog-title" class="text-xl md:text-2xl font-bold text-primary">
                  {project.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeModal}
                class="w-11 h-11 min-w-[44px] min-h-[44px] lg:w-10 lg:h-10 lg:min-w-[40px] lg:min-h-[40px] rounded-lg bg-surface-container-high border border-outline-variant/30 text-on-surface-variant hover:text-primary hover:bg-surface-bright flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label={closeAria}
              >
                <svg class="w-5 h-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/>
                </svg>
              </button>
            </div>

            {/* Modal Section Tabs (WAI-ARIA APG) */}
            <div
              role="tablist"
              aria-label={lang === 'id' ? 'Detail proyek' : 'Project details'}
              class="inline-flex flex-wrap gap-1.5 p-1 rounded-lg bg-surface-container-low border border-outline-variant/30 self-start"
            >
              {tabs.map((tab, idx) => {
                const isSelected = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    ref={(el) => {
                      tabRefs.current[idx] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`modal-tab-${tab.key}`}
                    data-modal-tab={tab.key}
                    aria-selected={isSelected}
                    aria-controls="project-modal-tabpanel"
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => selectTab(tab.key)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    class={`px-2.5 sm:px-3.5 py-1.5 rounded-md font-mono text-xs transition-colors min-h-[40px] lg:min-h-[38px] cursor-pointer ${
                      isSelected
                        ? 'bg-secondary-container text-secondary-fixed font-semibold border border-secondary/35'
                        : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-high border border-transparent'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Tab Panel (Scrollable) */}
          <div
            ref={panelRef}
            id="project-modal-tabpanel"
            role="tabpanel"
            aria-labelledby={`modal-tab-${activeTab}`}
            class="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 lg:px-8 pt-1 pb-6 flex flex-col gap-5"
          >
            {activeTab === 'overview' && (
              <>
                <p class="text-sm md:text-base text-on-surface-variant leading-relaxed">
                  {project.description}
                </p>
                <div class="p-3.5 rounded-lg bg-surface-container-lowest border border-outline-variant/30 flex items-center gap-2.5 font-mono text-xs">
                  <span class="text-secondary shrink-0 font-bold">&gt;</span>
                  <span class="text-on-surface font-medium">{project.metrics}</span>
                </div>
              </>
            )}

            {activeTab === 'architecture' && (
              <div class="flex flex-col gap-3">
                {project.archFlow && project.archFlow.length > 0 && (
                  <div class="p-3 rounded-lg bg-surface-container-lowest border border-outline-variant/25 flex flex-col gap-2">
                    <span class="font-mono text-[10px] uppercase tracking-wider text-outline font-semibold">
                      {lang === 'id' ? 'Alur Arsitektur Sistem' : 'System Architecture Flow'}
                    </span>
                    <div class="flex flex-wrap items-center gap-1.5">
                      {project.archFlow.map((node, idx) => (
                        <>
                          <code class="px-2 py-0.5 rounded bg-surface-container text-[11px] font-mono text-on-surface border border-outline-variant/30 max-w-full break-words">
                            {node}
                          </code>
                          {idx < project.archFlow.length - 1 && (
                            <span class="text-secondary text-xs font-mono" aria-hidden="true">→</span>
                          )}
                        </>
                      ))}
                    </div>
                  </div>
                )}
                <h3 class="font-mono text-xs uppercase tracking-wider text-outline font-semibold">
                  {highlightsLabel}
                </h3>
                <ul class="flex flex-col gap-2 text-xs md:text-sm text-on-surface-variant list-none p-0 m-0">
                  {project.modalHighlights.map((h, i) => (
                    <li key={i} class="flex items-start gap-2">
                      <span class="text-secondary shrink-0 mt-0.5">•</span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {activeTab === 'stack' && (
              <div class="flex flex-col gap-3">
                <h3 class="font-mono text-xs uppercase tracking-wider text-outline font-semibold">
                  {techLabel}
                </h3>
                <div class="flex flex-wrap gap-1.5">
                  {project.techStack.map((tech, i) => (
                    <span key={i} class="px-2.5 py-1 rounded bg-surface-container-high text-on-surface font-mono text-[11px]">
                      {tech}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Links & Actions (Fixed Solid Footer) */}
          <div
            data-modal-footer
            class="shrink-0 relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-4 border-t border-outline-variant/20 bg-surface-container"
          >
            <div class="flex flex-wrap items-center gap-2.5 lg:gap-3">
              {primaryActionUrl && (
                <a
                  href={primaryActionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-primary text-on-primary text-xs font-semibold hover:bg-primary-container transition-colors min-h-[44px] lg:min-h-[40px]"
                >
                  <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z"/>
                  </svg>
                  <span>{liveLabel}</span>
                </a>
              )}
              {project.repoUrl && (
                <a
                  href={project.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-surface-container-high text-on-surface text-xs font-medium hover:bg-surface-bright transition-colors min-h-[44px] lg:min-h-[40px] border border-outline-variant/30"
                >
                  <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 2A10 10 0 002 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.1-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0012 2z"/>
                  </svg>
                  <span>{repoLabel}</span>
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={closeModal}
              class="text-xs text-outline hover:text-on-surface font-mono py-2 cursor-pointer"
            >
              {escLabel}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
