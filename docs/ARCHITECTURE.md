# System Architecture — `robertus-portfolio`

## 1. Purpose & Scope

This repository hosts the active **Astro + Preact + Tailwind CSS v4** static portfolio site, its bilingual (`id`/`en`) data pipeline (`src/data/projectCatalog.ts`), 2 selectively hydrated Preact islands (`YoloDemo`, `ProjectModal`), vanilla TS Three Architectural Doors room switcher (`src/scripts/projectDoors.ts` + lazy `projectDoorsLoader.ts`), unified adaptive motion (`window.__motion` in `BaseLayout.astro`: default `rich` `fx=2` with native scroll + CSS `animation-timeline: view()`/`scroll()` + IO reveal fallback + capability-gated pointer effects + scroll Governor, automatic `lite` on `prefers-reduced-motion` / `Save-Data`), and static deployment on Vercel.

---

## 2. System Overview

`robertus-portfolio` is a static, bilingual (Indonesian default `/`, English `/en`) personal portfolio website for Robertus William Susanto. At build time (`astro build`), Astro compiles `.astro` components and validates `src/data/profile.json` against a Zod schema (`src/data/schema.ts`), unifying public project specs via `src/data/projectCatalog.ts` to emit two self-contained static HTML pages (`dist/index.html` and `dist/en/index.html`) with inlined CSS (`inlineStylesheets: 'always'`). Client-side behavior is split between Vite-hashed scripts under `src/scripts/` (`main.ts`, `motion.ts`, `smoothMotion.ts`, `commandPaletteLoader.ts`, `projectDoorsLoader.ts`), lazy modules (`src/lib/{lazyMotion,commandPalette}.ts`, `src/scripts/projectDoors.ts`), and two selectively hydrated Preact islands (`YoloDemo`, `ProjectModal`).

### Active Tech Stack (Verified Against `package-lock.json`)

| Layer | Technology | Declared (`package.json`) | Locked (`package-lock.json`) | Role |
| --- | --- | --- | --- | --- |
| Static Framework | Astro | `^7.4.1` | `7.4.1` | Static HTML compilation & i18n routing (`src/pages/`) |
| Interactive Islands | Preact + `@astrojs/preact` | `^11.0.1` / `^6.1.0` | `11.0.1` / `6.1.0` | Selective hydration (`client:visible`, `client:idle`) |
| Motion & Scroll | CSS `view()`/`scroll()` + Native WAAPI + IO Fallback | — | — | Adaptive `rich`/`lite` motion (`aliveMotion.ts`, `smoothMotion.ts`, `src/lib/lazyMotion.ts` `Element.animate()`) |
| Styling | Tailwind CSS + `@tailwindcss/vite` | `4.3.3` / `4.3.3` | `4.3.3` / `4.3.3` | Design tokens (`@theme`) & utility CSS |
| Schema Validation | Zod | `^4.6.7` | `4.6.7` | Build-time validation of `src/data/profile.json` |
| Type Checking | TypeScript | `^5` | `5.9.3` | Strict TS config (`astro/tsconfigs/strict`) |
| Runtime / Pkg Mgr | Node.js / npm | `—` | `v24.14.0` / `11.9.0` | Local build & script execution |
| Hosting / CDN | Vercel | `—` | `—` | Static hosting (`dist/`) & HTTP headers (`vercel.json`) |
| Audit & QA Tools | Puppeteer Core, Lighthouse | `^25.14.0`, `^13.5.0` | `25.14.0`, `13.5.0` | Headless Chrome functional, parity & perf gates |

> All unused legacy Next.js/React dependencies (`next`, `react`, `react-dom`, `framer-motion`, `lucide-react`, `react-simple-typewriter`, `eslint-config-next`, etc.) have been uninstalled (`F-003` resolved).

---

## 3. High-Level Diagram

```mermaid
flowchart LR
  subgraph BuildTime["Build Time (astro build)"]
    JSON["src/data/profile.json"] -->|"Zod parse"| Data["src/data/profile.ts"]
    Schema["src/data/schema.ts"] --> Data
    Data --> AstroPages["src/pages/{index,en/index}.astro"]
    MainPage["src/components/MainPage.astro"] --> AstroPages
    CSS["src/styles/{global,motion}.css"] -->|"Tailwind v4 Vite"| InlineCSS["Inlined CSS (~83.6 KB raw / ~15.7 KB gz)"]
    InlineCSS --> DistHTML["dist/index.html & dist/en/index.html"]
    Islands["src/islands/{ProjectFilter,ProjectModal,YoloDemo}.tsx"] -->|"Preact JS chunks"| DistAstro["dist/_astro/*.js"]
    Public["public/{fonts,images,CV.pdf,robots.txt,sitemap.xml}"] -->|"Copied verbatim"| DistStatic["dist/{fonts,images,...}"]
  end

  subgraph Browser["Client Browser"]
    DistHTML -->|"Inline script"| Theme["Theme + window.__motion ('rich'|'lite'|'full')"]
    DistHTML -->|"Vite module"| HashedJS["/_astro/*.js (main, motion, smoothMotion, cmdLoader)"]
    DistAstro -->|"client:visible / client:idle"| Hydration["Preact Island Hydration"]
    Hydration -->|"data-active-filter / data-project-trigger"| DOM["Static Project Cards & <dialog>"]
  end

  subgraph Deploy["Hosting & External"]
    DistHTML --> Vercel["Vercel Static CDN (vercel.json)"]
    DistAstro --> Vercel
    DistStatic --> Vercel
    Browser -->|"target=_blank / mailto"| Ext["GitHub / Live Demos / Gmail"]
  end
```

---

## 4. Annotated Directory Tree

| Path | Purpose | Consumers / Status |
| --- | --- | --- |
| `src/pages/` | File-based routes: `index.astro` (`lang="id"`), `en/index.astro` (`lang="en"`) | Entrypoints for `astro build` |
| `src/layouts/BaseLayout.astro` | HTML shell, SEO/OG/Twitter/JSON-LD, font preload, inline anti-FOUC theme script, skip link, deferred scripts | Imported by `MainPage.astro` |
| `src/components/` | 14 zero-JS `.astro` sections/partials + `MainPage.astro` + `ChatbotMount.astro` (`ProjectPeek.astro` and `ArchitectureStrip.astro` removed in Three Architectural Doors redesign) | Imported by `MainPage.astro`, `Navbar.astro`, `Projects.astro` |
| `src/islands/` | 2 Preact `.tsx` interactive islands (`YoloDemo`, `ProjectModal`; `HeroFocusConsole`, `ProjectFilter`, `CipherPreview` removed) | Hydrated in `Projects.astro` and `MainPage.astro` |
| `src/scripts/` | Vite-hashed client controllers (`main.ts`, `motion.ts`, `smoothMotion.ts`, `commandPaletteLoader.ts`, `projectDoorsLoader.ts`, lazy `projectDoors.ts`) | Bundled into `dist/_astro/*.js` with immutable hashes |
| `src/lib/` | Cached utilities (`lazyMotion.ts`, `commandPalette.ts`, `aliveMotion.ts`, `fxDebugHud.ts`) | Native WAAPI micro-animations, cached command palette, adaptive FX runtime & dev HUD |
| `src/data/` | `profile.json`, `schema.ts` (Zod), `profile.ts` (`ProfileSchema.parse`, `getLocalized`), `projectCatalog.ts` (`getPublicProjectCatalog`) | Imported by `BaseLayout`, `Hero`, `Projects`, `Experience`, `Skills`, `Education`, `MainPage` |
| `src/styles/` | `global.css` (Tailwind v4 + `@font-face` + `@theme` tokens), `motion.css` (animations + filter rules) | `global.css` imported by `BaseLayout.astro` |
| `public/` | Static assets copied directly to `dist/`: `fonts/`, `images/`, `CV.pdf`, `robots.txt`, `sitemap.xml`, `favicon.ico`, plus fallback photos (`profile.png`, `project-ai.jpg`, `Kriptografi.jpg`, `project-todo.jpg`) | Served from `/` by Astro & Vercel |
| `api/` | `api/README.md` reserving future Vercel serverless functions (e.g., AI chatbot) | Reserved; no active `.ts`/`.js` endpoints |
| `docs/` | Technical documentation (`AGENT.md`, `ARCHITECTURE.md`, `AUDIT_REPORT.md`, `DECISION_REPORT.md`, `ANIMATION_INVENTORY.md`, `PERF_REPORT.md`, `REAL_DEVICE_CHECKLIST.md`) | Human & AI onboarding/audit docs; zero runtime coupling |
| `tests/` | `test-functional.mjs`, `test-content-parity.mjs`, `test-motion-budgets.mjs` (`npm run test:motion`), `test-heading-clip.mjs`, `test-motion-matrix.mjs`, fixtures & allowlist | Executed via `npm test`, `npm run test:motion`, and node runners |
| `scripts/` | QA & perf scripts (`run-quality-gate.mjs`, `measure-scroll.mjs`, `test-perf.mjs`, `desktop-parity.mjs`, `run-gate.mjs`, `verify-final.mjs`) | Wired via `npm run test:perf` + CLI gates |
| `dist/`, `.astro/`, `screenshots/` | Generated build outputs, Astro cache, and local screenshots (gitignored) | Generated locally |

---

## 5. Rendering & Routing Model

- **Static Generation (`output: 'static'`)**: `astro.config.mjs:7` builds all pages at compile time into `dist/`. No SSR server or middleware runs in production.
- **i18n Routing**: `astro.config.mjs:11-17` sets `defaultLocale: 'id'`, `locales: ['id', 'en']`, `prefixDefaultLocale: false`.
  - `/` -> `src/pages/index.astro` -> `<MainPage lang="id" />` -> `dist/index.html` (`<html lang="id">`).
  - `/en` -> `src/pages/en/index.astro` -> `<MainPage lang="en" />` -> `dist/en/index.html` (`<html lang="en">`).
- **Vercel URL Handling**: `vercel.json:6-7` configures `"cleanUrls": true` and `"trailingSlash": false`, matching canonical/hreflang URLs (`/` and `/en`).
- **In-Page Navigation**: Header, mobile drawer, and bottom nav link to section anchors (`#about`, `#projects`, `#experience`, `#skills`, `#education`, `#contact`). Language switcher links preserve `window.location.hash` (including `#projects-web`, `#projects-desktop`, `#projects-ai`) via delegated `data-action="lang-switch"` in `src/scripts/main.ts`.

---

## 6. Component Architecture

- **Layout Shell**: `MainPage.astro` wraps all sections in `BaseLayout.astro`, passing `lang`, `pageTitle`, and `pageDesc`.
- **Static `.astro` Sections (Zero Client JS)**: `Navbar` (with `#cmd-palette-open` fallback link), `ThemeToggle`, `MobileDrawer`, `Hero`, `About`, `Projects` (renders Three Architectural Doors `role="tablist"` + 3 `role="tabpanel"` rooms with 11 compact HRD cards, optimized 16:9 WebP thumbnails under `public/images/projects/`, desktop release meta strip + download link only when `releaseUrl` exists, and 1-column AI Flagship showcase for YOLO), `Experience`, `Skills`, `Education`, `Contact`, `Footer`, `BottomNav`, `ChatbotMount` (empty `hidden` mount point).
- **Hydrated Preact Islands (`src/islands/`)**:
  - `YoloDemo.tsx` (`client:visible` inside `#room-ai`): Interactive drag/keyboard (`ArrowLeft`/`ArrowRight`) comparison slider using `clipPath: inset(0 0 0 ${sliderPos}%)` over two responsive `<picture>` layers (`480w`/`800w`/`1200w` AVIF/WebP; `project-ai.jpg` only as non-modern fallback). Wrapped in `[data-parallax-media]`.
  - `ProjectModal.tsx` (`client:idle` in `MainPage.astro`, receives slim `triggerIds` prop only and reads `#project-catalog-data` JSON lazily): Attaches a global `document` click listener for `[data-project-trigger]` attributes (all 11 projects), opens `<dialog>` (`backdrop:bg-black/85`, no fullscreen backdrop blur) via `showModal()`, renders WAI-ARIA APG `Overview`/`Architecture` (including `archFlow` node strip)/`Stack` tabs with `lazyAnimate`, traps `Tab`/`Shift+Tab`, restores trigger focus on close, guards `isOpenRef`/`openSeq` against rapid re-open/double close, and animates via `@starting-style` + `transition-behavior: allow-discrete` (`[UNVERIFIED on Safari/Firefox]`).
- **Hashed Client Controllers (`src/scripts/`):**
  - `main.ts`: Delegates `[data-action]` clicks (`open-email`, `copy-email`, `lang-switch` preserving `window.location.hash`); binds `.theme-toggle-btn` (running `document.startViewTransition` on fine-pointer non-reduced `rich` and instant class swap with `.theme-swap-defer` on touch/reduced/lite), wires Footer `#motion-reduce-switch` (`role="switch"`) + `#motion-override-enable` via `window.__motion` & `motion:change`, guards mobile drawer open/close state, and runs `IntersectionObserver` active-nav highlighting with `translate3d`/`scaleX` indicators (`#desktop-nav-indicator`, `#bottom-nav-indicator`).
  - `projectDoorsLoader.ts` & lazy `projectDoors.ts`: Strict WAI-ARIA `role="tablist"`/`role="tab"` (no `aria-expanded`)/`role="tabpanel"` room switcher for `web` (7), `desktop` (3), and `ai` (1). Validates `window.location.hash` against allowlist `['#projects-web', '#projects-desktop', '#projects-ai']`, auto-scrolls to `#projects` on deep link / `hashchange`, supports `popstate` browser Back, `ArrowLeft`/`ArrowRight`/`Home`/`End`, and `Escape` focus return, runs interruptible compositor-only WAAPI transitions (`<= 435 ms`, `0 ms` instant in `lite`/reduced-motion), and loads lazily after `load` (or immediately on deep link / interaction) to preserve `afterLcp`.
  - `motion.ts`: Capability-gated (`tier !== 'lite' && (hover: hover) && (pointer: fine) && !reduced`) desktop cursor spotlight (`--mouse-x`/`--mouse-y`), 3D card tilt, magnetic CTAs, `#yolo-precision-counter` (`0%` -> `90%`), and offscreen `.status-dot-pulse` / `#hero-scroll-cue` pause.
  - `smoothMotion.ts`: Owns `window.__smoothScroll` (`stop`/`start`/`scrollTo`/`refresh`/`setReduced`/`getDebugInfo` incl. `scrollLockCount` + `hasLenis: false` + `scrollTriggers: 0`), delegates tier resolution/reconciliation to `window.__motion`, runs CSS `animation-timeline: view()` / `scroll()` (with `setupLiteChoreography()` `IntersectionObserver` fallback when `animation-timeline: view()` is unsupported and rAF-throttled `#scroll-progress` fallback when `scroll()` is unsupported) + native smooth anchor scroll, and reconciles tier transitions on `motion:change`/`matchMedia`/`orientationchange`/`pageshow`.
  - `commandPaletteLoader.ts`: Lightweight vanilla loader listening for `Ctrl/Cmd+K`, `[data-cmd-open]` clicks, and pointer/focus/touch prefetch to open `src/lib/commandPalette.ts` (cached `<dialog>` + prebuilt command list + single `act-motion` reduce-motion toggle).

---

## 7. Data & Content Flow

1. **Canonical Structured Data (`src/data/profile.json`)**: Stores bilingual `{ id, en }` strings, `public: boolean` flags, identity, summary, 1 education entry, **11 projects** (each assigned to 1 room via `room: 'web' | 'desktop' | 'ai'`, plus 1-sentence `impact`, `https://` validated `links`, and optional `release_meta` for desktop installers), 4 experiences, 6 skill categories, 6 certifications (including Google Cloud Computing Foundations Certificate), and 5 links.
2. **Validation, Visibility & Unified Project Catalog (`src/data/schema.ts`, `src/data/visibility.ts`, `src/data/profile.ts`, `src/data/projectCatalog.ts`)**: `ProfileSchema.parse(profileJson)` validates JSON at Astro build time (including `ProjectRoomSchema`, `ReleaseMetaSchema`, and `https://` URL checks), `filterPublicProfile` strips `public: false` fields before exporting view models, and `getPublicProjectCatalog(lang)` merges `profile.json` project entries with technical specs, `archFlow`, image orientation, and release metadata so `Projects.astro`, `CommandPalette`, and `ProjectModal` share a single source.
3. **Remaining Component Consumption (`F-007` follow-up)**:
   - **Reads from `profile.ts` / `projectCatalog.ts`**: `BaseLayout`, `Hero`, `Education`, `Experience`, `Skills`, `Projects` (all 11 cards via `projectCatalog`), `ProjectModal` (`#project-catalog-data`), and `CommandPalette` (`#project-catalog-data`).
   - **Still hardcoded in components**: `About.astro` (all text), `CommandPalette` section list (`commandPalette.ts`), and email/social URLs.

---

## 8. State Management

No global state library (Redux/Zustand/Nano Stores) is used. State is localized to:
- **Theme Preference**: Persisted in `localStorage.getItem('theme')` (`'light'` | `'dark'`) and mirrored onto `document.documentElement.classList` (`BaseLayout.astro:91-106`, `src/scripts/main.ts:131-189`).
- **Motion Preference (`window.__motion`)**: Single source of truth in `BaseLayout.astro:119-280`. Persists only the single user switch (`localStorage.motion`: `'reduced'` | `'normal'`; migrates legacy `localStorage.perf='lite'` -> `'reduced'` and removes `localStorage.perf`/`fx`), and persists scroll Governor downgrades in `sessionStorage.{perf_gov_fx,perf_gov_level}`.
- **UI State**: `projectDoors.ts` (`activeRoom: 'web' | 'desktop' | 'ai'`, pre-paint `data-active-room` in `BaseLayout.astro` to prevent CLS while keeping all 3 rooms visible without JS), `ProjectModal` (`selectedId: string | null` + scroll lock), `YoloDemo` (`sliderPos: number`, `isDragging: boolean`).
- **DOM Attribute Bridge**: `BaseLayout.astro` and `projectDoors.ts` toggle `html[data-active-room]` plus `hidden`/`inert` on `[data-room-panel]`; Astro triggers and `CommandPalette` communicate with `ProjectModal` via `[data-project-trigger]` DOM attributes and `#project-catalog-data` JSON.

---

## 9. Styling & Design System

- **Tailwind CSS v4**: Loaded via `@tailwindcss/vite` (`astro.config.mjs:20`) and `@import "tailwindcss";` (`src/styles/global.css:1`). `build.inlineStylesheets: 'always'` embeds `~83.6 KB` raw (`15,672 B` gz) of compiled CSS into `<style>` tags inside each HTML file.
- **Design Tokens (`src/styles/global.css:22-184`)**:
  - **Dark Theme (`:root`, default)**: `--surface: #05130E`, `--surface-container-lowest: #030D09`, `--surface-container-low: #0B2A20`, `--surface-container: #0E3B2E`, `--surface-container-high: #144433`, `--primary: #ECFDF5`, `--on-surface: #D6F7E8`, `--on-surface-variant: #A7D7C2`, `--outline: #7AB89D`, `--secondary: #6ED4AA`, `--accent: #FF806A`, `--dot-color: rgba(214, 247, 232, 0.085)`.
  - **Light Theme (`html.light`)**: `--surface: #F4FAF7`, `--surface-container-low: #E8F3EE`, `--primary: #071D16`, `--on-surface: #0B261D`, `--secondary: #174D38`, `--accent: #B32F2D`, `--dot-color: rgba(7, 29, 22, 0.075)`.
  - **Motion Tokens (`:root`)**: `--duration-instant: 100ms`, `--duration-fast: 150ms`, `--duration-base: 250ms`, `--duration-slow: 500ms`, `--duration-hero: 650ms`, `--ease-standard: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-decelerate: cubic-bezier(0, 0, 0.2, 1)`, `--ease-accelerate: cubic-bezier(0.4, 0, 1, 1)`, `--stagger-step: 60ms`, `--motion-distance-sm: 8px`, `--motion-distance-md: 16px`.
  - **Typography**: `'Geist'` (`--font-sans`, `/fonts/geist-latin.woff2`) and `'JetBrains Mono'` (`--font-mono`, `/fonts/jetbrains-mono-latin.woff2`).
- **Responsive Breakpoints**: Standard Tailwind breakpoints (`sm` 640px, `md` 768px, `lg` 1024px) inside `max-w-[1280px]` containers; mobile uses `BottomNav` + `MobileDrawer` below `lg`, desktop uses top `#desktop-nav` at `lg+`.
- **Motion System (`src/styles/motion.css`)**: Implements E1 hero word slide, E2 pulsing availability dot (paused offscreen/hover/focus), E3 mono typing via compositor `clip-path`, E4 mutually exclusive `animation-timeline: view()` / IO scroll reveals (`[UNVERIFIED on Safari/Firefox]`), E5 scroll progress bar (`scroll()` + rAF fallback), `.btn-interactive` & `.skill-chip` states, `.nav-indicator` `translate3d`/`scaleX`, `<dialog>` `@starting-style` (`[UNVERIFIED on Safari/Firefox]`), View Transition theme crossfade (`[UNVERIFIED on Safari/Firefox]`), and consolidated `prefers-reduced-motion: reduce` overrides.

---

## 10. Build, Environments & Deployment

- **Environment Variables**: None required or referenced in `src/` or `vercel.json`. `.env*` is gitignored (`.gitignore:22-23`).
- **Build Pipeline (`npm run build` -> `astro build`)**:
  1. Generates `.astro/types.d.ts` (`742ms` in verification run).
  2. Compiles Astro pages and bundles Preact islands via Vite (`dist/_astro/*.js`).
  3. Compiles and inlines Tailwind + `motion.css` into HTML.
  4. Copies `public/` verbatim to `dist/`.
  5. Emits `dist/index.html` and `dist/en/index.html` (`2.23s` total).
- **Deployment (`vercel.json`)**: Configured with `"framework": null`, `"buildCommand": "npm run build"`, `"outputDirectory": "dist"`, `"cleanUrls": true`, `"trailingSlash": false`, immutable cache headers (`max-age=31536000, immutable`) for `/_astro/*`, `/fonts/*`, `/images/*`, `public, max-age=0, must-revalidate` for `/js/*` and `/css/*`, and 1-day cache + inline disposition for `/CV.pdf`.
- **CI/CD**: None configured in repository.

---

## 11. External Integrations & Failure Behavior

| Integration | Usage | Failure Behavior |
| --- | --- | --- |
| Google Fonts / Font Files | Self-hosted in `public/fonts/*.woff2` (no external Google Fonts requests) | Falls back to system sans/monospace stack via `font-display: swap`. |
| Email Composition (`src/scripts/main.ts:13-23`) | Desktop opens `https://mail.google.com/mail/?view=cm&fs=1&to=...` in new tab; mobile navigates to `mailto:` | Pop-up blockers may block `window.open`; `href` still points to Gmail URL. |
| Clipboard API (`src/scripts/main.ts:25-108`) | `navigator.clipboard.writeText` on email copy buttons | Falls back to hidden `<textarea>` + `document.execCommand('copy')`, then `mailto:`. |
| External Portfolio Links | Outbound links to GitHub, LinkedIn, Vercel project demos (`sibarista`, `kriptografi`, `oplan`, `expense-tracker`, `partsbin`) | Pure static `<a target="_blank" rel="noopener noreferrer">`; external downtime does not affect portfolio rendering. |
| Future `/api` Chatbot (`ChatbotMount.astro`, `api/README.md`) | Placeholder `#chatbot-mount` and reserved `api/` directory | Inert (`class="hidden"`); zero runtime impact until implemented. |

---

## 12. Performance Strategy

- **Zero-JS by Default & Unified Adaptive Motion**: Static sections ship pure HTML; 5 islands hydrate selectively (`client:idle` or `client:visible`). All visitors default to `rich` `fx=2` (unless `prefers-reduced-motion` or `Save-Data` selects `lite`), using native scroll, CSS `animation-timeline: view()` / `scroll()` with `setupLiteChoreography()` IO fallback, native WAAPI (`src/lib/lazyMotion.ts`), and post-load `aliveMotion.ts` (`0` external smooth-scroll dependencies, `0` ScrollTriggers, `0` idle rAF/s), while `commandPalette.ts` loads only on demand. Desktop fine-pointer capabilities (spotlight, tilt, magnetic CTAs, View Transition) are capability-gated.
- **Asset Strategy**: Hero avatar uses `<picture>` with AVIF/WebP (`/images/profile-352.avif` ~11.6 KB, `.webp` ~12.5 KB) and `fetchpriority="high"`; `YoloDemo` uses responsive `480w`/`800w`/`1200w` AVIF/WebP with `loading="lazy"` (`~24–86 KB`). Legacy `/project-ai.jpg` (`1.45 MB`) never loads on modern browsers.
- **Font Loading**: Self-hosted Latin subset `.woff2` (`geist-latin.woff2` 29.4 KB preloaded, `jetbrains-mono-latin.woff2` 31.4 KB).
- **Observed Tiered Budgets (`npm run test:motion`, `test:perf` & `run-quality-gate.mjs` post-Doors redesign)**: Critical JS `7,337 B` (`+2,873 / +5,120 B`), Deferred JS page-total `25,983 B` (`+6,198 / +8,192 B` vs `aa90c9b`), Inline CSS `16,205 B` (`+5,439 / +8,192 B`), `afterLcp` enforced (`9 eager >= LCP 756 ms`), `4x-CPU TBT 102 ms` (`< 320 ms`), `npm run test:perf` (`disk=33,320 B`, `mobile-loaded=27,944 B`, `4x p50/p95 = 16.7/16.9 ms`, `scrollLoAF=0`, `4x INP door=280 ms / modal=72 ms / cmd=56 ms / theme=0 ms`), 5-run Mobile Lighthouse (`/?perf=rich` median `Perf 93`, `LCP 2,706 ms`, `TBT 0 ms`, `CLS 0.0002`, `A11y/BP/SEO 100`). `#projects` height at `1440×900` dropped from `4,241 px` (4.71 screens) to `1,793 px` (1.99 screens, Web default with 7 cards), `883 px` (Desktop), `717 px` (AI).

---

## 13. SEO & Accessibility Implementation

- **SEO (`BaseLayout.astro:58-82,110`)**: Localized `<title>` and `<meta name="description">`, `<link rel="canonical">`, `<link rel="alternate" hreflang="id|en|x-default">`, `og:type`, `og:locale`, `og:locale:alternate`, `og:url`, `og:title`, `og:description`, `og:image`, Twitter `summary_large_image`, and `<script type="application/ld+json">` `Person` schema. Static `public/robots.txt` and `public/sitemap.xml` (with `xhtml:link` alternates).
- **Accessibility**: Semantic landmarks (`<header>`, `<nav>`, `<main id="main-content">`, `<footer role="contentinfo">`), focus-visible skip link (`BaseLayout.astro:117`), `aria-current="page"` managed by `IntersectionObserver`, native `<dialog>` modal with `aria-modal="true"` + Tab cycle trap + trigger focus restore, `inert` + `aria-hidden` on filtered-out project cards, WCAG 2.5.3 aligned `aria-label`s (including dynamic copy-button states), polite `aria-live` regions (`ProjectFilter`, `#clipboard-live`), keyboard slider (`role="slider"`), and `prefers-reduced-motion` safeguards. Remaining gaps tracked in `AUDIT_REPORT.md` (`F-013`).

---

## 14. Security Posture

- **Secrets**: None stored in repository; `.env*` ignored via `.gitignore:22-23`.
- **XSS / Injection**: Astro escapes template expressions; zero inline `on*=` attributes in `dist/**/*.html` (all interactive triggers delegated via `[data-action]` in `src/scripts/main.ts`); no `dangerouslySetInnerHTML` in `src/`; `BaseLayout.astro` injects `JSON.stringify(personSchema)` into JSON-LD; `src/data/profile.ts` + `src/data/visibility.ts` strip `public: false` fields before returning view models; external links include `rel="noopener noreferrer"`.
- **HTTP Headers (`vercel.json`)**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`, and HTTP `Content-Security-Policy` (`default-src 'self'`, `script-src 'self'` + 4 build-computed SHA-256 hashes synced via `npm run csp:update`, `script-src-attr 'none'`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data:`, `font-src 'self'`, `connect-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'self'`, `form-action 'self'`). Deprecated `X-XSS-Protection` removed; HSTS stays managed by Vercel Edge (`max-age=63072000; includeSubDomains; preload` verified on production).
- **Dependencies**: `npm audit` reports **`0` vulnerabilities**.

---

## 15. Testing Strategy

| Suite / Script | Tooling | Scope | Current Status |
| --- | --- | --- | --- |
| `tests/test-functional.mjs` | Puppeteer + Chrome | Verifies switcher, filter buttons, `ProjectModal` open, and copy email on `dist/{index,en/index}.html` | **Passing** (exit `0`) |
| `tests/test-content-parity.mjs` | Puppeteer + fixture | Verifies 15 forbidden terms and exact ID/EN text parity for 6 projects, 4 experiences, education, 6 certifications | **Passing** (exit `0`) |
| `tests/test-motion-budgets.mjs` (`npm run test:motion`) | Node + Puppeteer | Asserts JS/CSS gzip deltas vs Phase 0 baseline, zero `transition: all` / non-compositor keyframes, and `prefers-reduced-motion` runtime behavior | **Passing** (exit `0`) |
| `tests/test-heading-clip.mjs` | Puppeteer + Chrome | Verifies 112 viewport/locale/theme/tier cases + `g j p q y` descender probe (`Range` inside clip, `view()` progress `>= 0.999`, `line-height >= 1.15`) | **Passing** (exit `0`) |
| `tests/test-scroll-timelines.mjs` | Puppeteer + Chrome | Verifies all `animation-timeline: view()/scroll()` rules remain active post-minify across `rich fx=1/2`, `lite`, reduced-motion, and Governor `noparallax` | **Passing** (exit `0`) |
| `tests/test-no-timeline.mjs` | Puppeteer + Chrome | Verifies `rich` fallback without CSS `animation-timeline` (`0` hidden reveals, `.timeline-progress-fill` `ratio=1`, `#scroll-progress` `scaleX=1`, `0` errors) | **Passing** (exit `0`) |
| `tests/test-motion-matrix.mjs` | Puppeteer + Chrome | Verifies pre-paint vs runtime `window.__motion` resolution, legacy storage/`?perf=full`/`?fx=3` cleanup, Governor, and zero tier flash | **Passing** (exit `0`) |
| `tests/test-public-visibility.mjs` | Node 24 | Verifies synthetic `public: false` stripping in `src/data/visibility.ts` and absence in built `dist/` HTML | **Passing** (exit `0`) |
| `tests/test-csp.mjs` | Puppeteer + Chrome + local header server | Verifies HTTP CSP/security headers, 4 SHA-256 script-hash parity, zero `on*=`, and 0 CSP/console errors across `390`/`1280` `/` & `/en` + full functional flows | **Passing** (exit `0`) |
| `scripts/run-quality-gate.mjs` | Puppeteer + Lighthouse | 5-run mobile Lighthouse (`--query ?perf=rich`) + console error gate on `localhost:4175` | **Passing** (exit `0`, median `94`, `TBT 9 ms`) |
| `scripts/desktop-parity.mjs` | Puppeteer + zlib | Pixel parity check on `1280` & `1440` (`fold`+`full`, deterministic infinite-animation freezer, `<= 0.01%`) | **Passing** (exit `0`, `0%`) |
| `npm run check` (`astro check && tsc --noEmit`) | `@astrojs/check` + TypeScript | Checks `.astro`, `.ts`, and `.tsx` diagnostics across `36` files | **Passing** (exit `0`, `0` errors, `0` warnings, `1` legacy hint) |
| `npm run lint` (`eslint --max-warnings=0 src tests scripts`) | ESLint v10 Flat Config | Lints `src`, `tests`, and `scripts` (`.ts`, `.tsx`, `.astro`, `.mjs`, `.js`) | **Passing** (exit `0`, `0` errors, `0` warnings) |
| `.github/workflows/ci.yml` | GitHub Actions (`ubuntu-latest`, Node 24) | Runs `check`, `lint`, `build`, `npm test`, `heading-clip`, `no-timeline`, `motion-matrix`, `public-visibility`, `csp`, and conditional `scroll-timelines` using `CHROME_PATH` | **Configured** *(cloud run unverified until push)* |

---

## 16. Architecture Decision Records (ADRs)

1. **ADR-001: Migrate from Next.js / Static HTML to Astro 7 Static + Preact Islands** `[INFERRED]`
   - *Context*: Early portfolio (`app/`, `components/`) used Next.js 16 + React 19 + Framer Motion; an intermediate phase (`_legacy/`) used hand-built static HTML to achieve 99+ Lighthouse mobile performance.
   - *Decision*: Adopt Astro 7 (`output: 'static'`) with Preact islands (`@astrojs/preact`) and CSS/vanilla motion (`src/styles/motion.css`, `public/js/motion.js`).
   - *Why*: Eliminates React runtime hydration overhead on static content while preserving component composition and selective interactivity.
   - *Alternatives*: Stay on Next.js static export (`output: 'export'`); pure vanilla HTML (`_legacy/`).
   - *Consequences*: Near-instant FCP/LCP and 99+ Mobile Lighthouse, at the cost of leftover uncleaned Next.js files (`F-003`) until removed.

2. **ADR-002: Subpath i18n Routing (`/` = `id`, `/en` = `en`) with `prefixDefaultLocale: false`**
   - *Context*: Bilingual audience (Indonesian default, English international).
   - *Decision*: Configure Astro i18n with `defaultLocale: 'id'`, `prefixDefaultLocale: false`, and shared `<MainPage lang={lang} />` (`astro.config.mjs:11-17`).
   - *Why*: Preserves existing root `/` URL equity in Indonesian while offering clean `/en` URLs with mutual `hreflang` alternates.
   - *Alternatives*: Prefix both `/id` and `/en`; client-side language toggle without separate URLs (hurts SEO).
   - *Consequences*: Clean SEO indexing for both languages; requires maintaining bilingual parity across `profile.json` and component templates.

3. **ADR-003: Inline Compiled CSS (`build.inlineStylesheets: 'always'`)**
   - *Context*: Render-blocking `<link rel="stylesheet">` penalized mobile FCP/LCP (`scripts/build-html.js:13`).
   - *Decision*: Set `build.inlineStylesheets: 'always'` in `astro.config.mjs:8-10`.
   - *Why*: Eliminates extra CSS network round-trip on first load, improving Mobile FCP/LCP.
   - *Alternatives*: External hashed `/_astro/*.css` cached via `vercel.json`.
   - *Consequences*: ~48.8 KB CSS duplicated in both `/index.html` and `/en/index.html` (~132 KB HTML each); if more routes/blog posts are added, switching to `'auto'` reduces repeated bandwidth.

4. **ADR-004: Build-Time Zod Schema Validation (`src/data/schema.ts`)** `[INFERRED]`
   - *Context*: Bilingual JSON content (`profile.json`) can easily break components if keys or locales are omitted.
   - *Decision*: Validate `profile.json` via `ProfileSchema.parse(profileJson)` in `src/data/profile.ts:4`.
   - *Why*: Fails the Astro build immediately on malformed content rather than silently rendering `undefined`.
   - *Alternatives*: Plain TypeScript interfaces without runtime checks; headless CMS.
   - *Consequences*: Strong data integrity where `profile.ts` is used, though several components currently bypass `profile.ts` (`F-007`).

5. **ADR-005: Stay on Astro 7 + Preact 11 & Lazy-Load `motion/mini` (`DECISION_REPORT.md`) — [Superseded by ADR-006]**
   - *Context*: After shipping CSS/vanilla motion (`feat/motion-ux-upgrade`), interactive depth lagged behind Next.js/React benchmarks while Mobile Perf stood at 98.
   - *Decision*: Keep Astro 7 + Preact 11 and add `motion@14.12.0` (`motion/mini`, `4,373 B` gz, MIT, lazy-imported only on interaction via `src/lib/lazyMotion.ts`); reject `gsap@3.15.1` (`49,016 B` gz) and `lenis@1.3.28` (`6,099 B` gz).
   - *Consequences*: Superseded when `feat/editorial-polish-v3` (PR #17) introduced GSAP+Lenis and PR #18 + `perf/followup-polish` replaced `motion/mini` with native WAAPI while gating GSAP+Lenis to desktop `full` tier.

6. **ADR-006: Adaptive Tiered Motion Runtime & Native Engine Consolidation (Supersedes `ADR-005`)**
   - *Context*: Unconditional GSAP+Lenis execution + layout reads (`scrollHeight` per Lenis tick, boot layout flushes) and unhashed `/js/*` `immutable` headers caused mobile scroll jank, high 4x CPU TBT (`217 ms`), and cache staleness.
   - *Decision*:
     - Assign `data-perf="full"|"lite"` pre-paint in `BaseLayout.astro` using `localStorage.perf` (`"auto"` default | `"full"` | `"lite"`), `?perf=full|lite` URL override, OS `prefers-reduced-motion: reduce` (`data-reduce-auto="true"` -> `lite`), and `(hover: hover) and (pointer: fine)` && `width >= 1024` && `!saveData`.
     - Gate GSAP `ScrollTrigger` (`once: true`, `ScrollTrigger.batch`, `ignoreMobileResize: true`), Lenis (`cachedMaxScroll`), pointer spotlight, and View Transitions strictly to `full`; use native scroll + CSS `animation-timeline: view()` / `scroll()` (with `IntersectionObserver` `try/catch` fallback) in `lite`.
     - Replace `CommandPalette.tsx` island with `commandPaletteLoader.ts` + cached vanilla `commandPalette.ts`, shrink `ProjectModal` props to `triggerIds` + shared `#project-catalog-data` JSON, migrate `public/js/` into Vite-hashed `src/scripts/`, replace `motion/mini` with native `Element.animate()` WAAPI in `src/lib/lazyMotion.ts`, and `npm uninstall motion`.
   - *Consequences*: Desktop `full` visuals remain pixel-identical (`<= 0.003%` diff in `scripts/desktop-parity.mjs`), mobile ships `0` ScrollTriggers / `0` idle rAF/s with ~27.7 KB JS gz loaded, Mobile Lighthouse recovers to `96` (`TBT 5 ms`), and dynamic resize/orientation/bfcache transitions remain leak-free (`scrollLockCount === 0`).

7. **ADR-007: Cost-Class Motion Budgeting, FX Levels (`1|2|3`), and Lazy Alive Motion Runtime**
   - *Context*: After `perf/followup-polish`, mobile felt flat compared to the Sibarista reference while conservative bans on child blur, particles, marquee, and spring curves hid behind OS reduced-motion defaults on some owner devices.
   - *Decision*:
     - Introduce a `rich` tier (`auto` on capable mobile devices) with `data-fx="1|2|3"` (`2` default when `hardwareConcurrency >= 6 || deviceMemory >= 4` without `Save-Data`), Cost Class A–D budgeting, plus Footer Motion Control (`#footer-motion-control`) & Command Palette `Motion` & `FX` actions.
   - *Consequences*: Preserves desktop `full` fold and `<main>` parity (`<= 0.0034%`), delivers mobile `Perf 94` (`TBT 6–13 ms`), and `0 idle rAF/s`. *(UI selector and tier split superseded by ADR-008.)*

8. **ADR-008: Unified Adaptive Motion Mode, Heading Clip-Path Reveal & Single Accessibility Switch**
   - *Context*: (1) `overflow: hidden` on `.fx-heading-mask` hijacked CSS `animation-timeline: view()` into a non-scrollable element box, locking progress at `h/150px` (`0.21–0.43`) while spring overshoot + Geist glyph height (`39px > 36px` line-height) clipped heading descenders (`g/j/p/q/y`) on `rich fx=2|3`. (2) Fragmented tier calculation across `BaseLayout.astro`, `smoothMotion.ts`, `main.ts`, and `commandPalette.ts` caused runtime drift, while exposing 7 tier/FX buttons in the footer burdened visitors with engineering jargon.
   - *Decision*:
     - Replace `.fx-heading-mask` `overflow: hidden` with `overflow: visible` and animate `.fx-heading-inner` via `clip-path: inset(...)` (`-0.22em -0.06em -0.35em -0.06em` end inset) using non-overshooting `--ease-decelerate` on `view()` (`entry 0% cover 18%`), plus `.hero-word` `overflow: clip` with `0.22em`/`0.28em` vertical compensation.
     - Consolidate all tier resolution, vendor-prefixed `Save-Data` detection, legacy `localStorage.{perf,fx}` migration, and `sessionStorage` Governor application into a single pre-paint `window.__motion` controller (`BaseLayout.astro`), removing duplicates from `smoothMotion.ts`/`main.ts`/`aliveMotion.ts` (`Critical JS` `8,780 -> 8,692 B`).
     - Unify default behavior for all visitors (desktop & mobile) to adaptive `rich` `fx=2` (native scroll + CSS `view()` + scroll Governor, or `lite` when `prefers-reduced-motion` / `Save-Data`), while gating desktop pointer effects (spotlight, 3D tilt, magnetic CTAs) and `document.startViewTransition` by capability (`tier !== 'lite' && finePointer && !reduced`). Keep `?perf=full|rich|lite`, `?fx=1|2|3`, `?syncTouch=1`, `?fx-debug=1` strictly as non-persisted developer URL overrides (retaining Lenis/GSAP/`full`/`fx=3` until owner PR-3 decision).
     - Replace the 7 footer buttons and Command Palette tier/FX entries with a single accessible `role="switch"` (`#motion-reduce-switch`, `"Kurangi animasi"`), conditional `"Aktifkan animasi"` override for OS reduce / Save-Data, and `aria-live="polite"` status label (including `"Animasi disederhanakan otomatis"` on Governor downgrade).
   - *Consequences*: 168/168 heading clip matrix cases + `g j p q y` descender probe pass, `?perf=full` desktop parity stays `<= 0.0027%`, Critical JS drops `-88 B`, desktop 4x `toggleTheme` View Transition measures `72–104 ms` (`<= 300 ms`), and 5-run Mobile Lighthouse scores `Perf 93` (`TBT 0 ms`, `CLS 0.0002`, `A11y/BP/SEO 100`). *(Full tier, `fx=3`, and GSAP/Lenis removed in `ADR-009`.)*
9. **ADR-009: Remove GSAP, Lenis, `full` Tier & `fx=3` + Fix `rich` Non-Timeline Fallback (`PR-3`)**
   - *Context*: After `ADR-008` unified default desktop and mobile visitors onto adaptive `rich` `fx=2`, `gsap`, `lenis`, `data-perf="full"`, `fx=3`, and `?syncTouch=1` remained dead weight in the bundle (`77,562 B` deferred JS gz on disk). Meanwhile, `bootMotion()` did not attach `setupLiteChoreography()` in `rich` when `CSS.supports('animation-timeline: view()')` returned false, and Tailwind v4's `scale-y-0` (`--tw-scale-y: 0%`) overrode `.timeline-progress-fill.revealed`'s `transform: scaleY(1)`.
   - *Decision*:
     - In `src/scripts/smoothMotion.ts` & `src/styles/motion.css`, attach `setupLiteChoreography()` when `!supportsCssViewTimeline` in `rich` and set `--tw-scale-y: 100%; transform: scaleY(1);` on `.timeline-progress-fill.revealed` (verified RED -> GREEN by `tests/test-no-timeline.mjs`).
     - Remove `fx=3`, `?syncTouch`, `setupOnDemandSyncTouch()`, `import('lenis')` from `aliveMotion.ts`, `full` tier, Lenis, GSAP, `ScrollTrigger`, `cachedMaxScroll`, `.lenis*`, and `data-lenis-prevent` while preserving the `window.__smoothScroll` API contract (`stop`/`start`/`scrollTo` native/`refresh`/`setReduced`/`getDebugInfo` returning `hasLenis: false, scrollTriggers: 0`), Governor level numbering (`0..3`), and IO fallback.
     - Run `npm uninstall gsap lenis`, restrict URL overrides to `?perf=rich|lite`, `?fx=1|2`, `?fx-debug=1`, keep legacy `localStorage.{perf,fx}` / `motion="full"` cleanup plus `sessionStorage.perf_gov_fx === '3' -> '2'` clamping, and tighten `tests/test-motion-budgets.mjs` (`MAX_NEW_DEFERRED_JS_GZ` from `77,824 B` to `8,192 B`).
   - *Consequences*: Deferred JS page-total drops from `77,562 B` to `26,027 B` (`-51,535 B` gz), Critical JS drops `8,692 -> 6,970 B`, disk JS drops `86,254 -> 32,997 B`, desktop parity remains `0%`, `scrollBehavior` stays `auto`, and 5-run Mobile Lighthouse on `/?perf=rich` holds `Perf 94` (`LCP 2,633 ms`, `TBT 11 ms`, `CLS 0.0002`). Audit note: a pre-existing LightningCSS shorthand-folding bug on `main` drops `animation: <name> linear both; animation-timeline: ...;` rules (`rich-hero-text-out`, `rich-hero-portrait-out`, `#scroll-progress` CSS rule, `#projects [data-parallax-media]`, `#experience .timeline-progress-fill`, and `lite` `view()`) in Chrome CSSOM; deferred to a follow-up PR so PR-3 remains a strict visual no-op.
10. **ADR-010: Fix LightningCSS `animation-timeline` Shorthand Folding & `view()` Ancestor Clipping (`PR-4A`)**
    - *Context*: Aligning `tailwindcss` and `@tailwindcss/vite` to `4.3.3` confirmed `lightningcss@1.33.0` still folded `animation: <name> linear both; animation-timeline: ...;` into invalid CSS shorthand (7 rules dropped in Chrome CSSOM across `rich` & `lite` since `cc8a6c4`). In addition, `lightningcss@1.33.0` minified `animation-range: entry 0% exit 100%` to `entry exit` (parsed by Chrome as ending at `exit 0%`), Flagship Card 1 `<article>` / `.fx-media-reveal` used `overflow-hidden` (creating scroll containers that trapped `[data-parallax-media]`'s `view()` at 100%), and Tailwind v4's `scale-y-0` (`scale: 1 0`) collapsed `.timeline-progress-fill` when `animation: none` / `data-rich-noparallax="1"` applied.
    - *Decision*:
      - Pin `tailwindcss` and `@tailwindcss/vite` to `4.3.3` (`package.json`).
      - Rewrite all `@supports (animation-timeline: view()/scroll())` rules in `src/styles/motion.css` to explicit longhands (`animation-name`, `animation-timing-function`, `animation-fill-mode`, `animation-timeline`, `animation-range`), replace `entry 0% exit 100%` with `cover`, set `--tw-scale-y: 100%` on active/reduced/noparallax `.timeline-progress-fill` states, and switch `src/components/Projects.astro:58,95` `overflow-hidden` to `overflow-clip`.
      - Add `tests/test-scroll-timelines.mjs` asserting active computed `animationName`/`animationTimeline`, monotonic scroll progression at `0..600..maxY`, reduced-motion/Governor `noparallax` behavior, and `lite` reveal visibility.
    - *Consequences*: Inline CSS stays within budget (`15,478 B`, `+4,712 / +8,192 B` vs `aa90c9b`), Mobile Lighthouse `/?perf=rich` holds `Perf 94` (`LCP 2,632 ms`, `TBT 12 ms`, `CLS 0.0002`, `100/100/100`), and `test:perf` passes (`4x p50/p95 = 6.1/6.2..12.0 ms`, `scrollLoAF = 5 <= 8`). Note on desktop parity: Hero geometry shifts `0.00px` at `scrollY=0`, while GPU layer promotion on `#hero [data-hero-text]` / `[data-hero-portrait]` causes `1.1494%` (`1280-fold`) / `1.0215%` (`1440-fold`) subpixel AA differences at `dpr=1` (`desktop-parity` threshold `<= 0.01%` kept unrelaxed; owner decision needed to approve updated baseline vs hero layer promotion).
11. **ADR-011: Hash-Pinned HTTP CSP, `public` Visibility Enforcement & Quality/CI Gates (`PR-4B`)**
    - *Context*: `11` inline `onclick=` attributes across `Navbar.astro`, `MobileDrawer.astro`, `Hero.astro`, `Contact.astro`, and `Footer.astro` blocked strict Content Security Policy enforcement; `vercel.json` lacked `Content-Security-Policy` / `Permissions-Policy` and retained deprecated `X-XSS-Protection` (`F-010`); `src/data/profile.ts` selectors did not filter `public: false` flags at runtime (`F-007`); and `.astro` typechecking, ESLint, and automated CI were absent (`F-006`, `F-012`).
    - *Decision*:
      - Replace all `11` inline `onclick=` handlers and global `window.{openDirectEmail,copyEmailAddress}` helpers with delegated `[data-action]` handling in `src/scripts/main.ts`, updating `src/lib/commandPalette.ts` and `tests/test-functional.mjs` (`0` inline `on*=` in built `dist/`).
      - Add erasable-TypeScript visibility helper `src/data/visibility.ts` (`filterPublicProfile`), apply it in `src/data/profile.ts`, and guard both synthetic `public: false` records and built `dist/` HTML via `tests/test-public-visibility.mjs`.
      - Deliver `Content-Security-Policy` + `Permissions-Policy` via HTTP headers in `vercel.json` (chosen over Astro 7 `security.csp` `<meta>` because `<meta>` cannot enforce `frame-ancestors 'self'`), remove `X-XSS-Protection`, and omit a duplicate HSTS override so Vercel Edge's live `max-age=63072000; includeSubDomains; preload` header stays intact. Compute the `4` inline `<script>` SHA-256 hashes deterministically with `scripts/update-csp.mjs` (`npm run csp:update`) and enforce hash parity + `0` runtime CSP violations via `scripts/serve-dist-with-headers.mjs` + `tests/test-csp.mjs`. Retain `style-src 'self' 'unsafe-inline'` due to Astro `inlineStylesheets: 'always'` (~83 KB `<style>`) plus dynamic Preact `style={}` (`YoloDemo`, `ProjectFilter`) and `main.ts` inline style assignments, compensated by hash-pinned `script-src`, `script-src-attr 'none'`, `object-src 'none'`, and `base-uri 'self'`.
      - Install pinned devDependencies (`@astrojs/check@0.9.12`, `eslint@10.16.0`, `@eslint/js@10.0.1`, `eslint-plugin-astro@1.7.0`, `typescript-eslint@8.74.0`), add `eslint.config.mjs`, `npm run check`, `npm run lint`, `.github/workflows/ci.yml` (`actions/checkout@v7`, `actions/setup-node@v7`, Node `24`), and cross-platform `resolveChromePath()` across `tests/*.mjs` without refactoring existing source files (`47` pre-existing lint warnings preserved for targeted cleanup).
    - *Consequences*: Critical JS increases `+175 B` (`6,970 -> 7,145 B`, within `+300 B` cap), desktop visual parity stays `0%` across `1280`/`1440`, mobile `390x844` parity holds `0.0036%` fold / `0%` full, 5-run Mobile Lighthouse scores `Perf 94 / A11y 100 / BP 100 / SEO 100`, and `test-csp.mjs` passes with `0` violations across `390`/`1280` ID/EN. GitHub Actions remote execution stays unverified until pushed.

---

## 17. Known Tech Debt & Risks

| Risk / Debt | Audit Finding IDs | Summary |
| --- | --- | --- |
| CI pipeline & zero-warning lint enforcement | `F-006` (resolved), `F-012` (mitigated) | `npm run check` (`0` errors, `0` warnings) and `npm run lint` (`eslint --max-warnings=0`, `0` errors, `0` warnings) enforced with `.github/workflows/ci.yml` (`F-012` full verification awaits cloud push). |
| Unused legacy files & inline section copy | `F-003`, `F-007` (mitigated) | `public` flag filtering enforced (`src/data/visibility.ts`), but some sections still inline copy and legacy root files remain. |
| `style-src 'unsafe-inline'` CSP trade-off | `F-010` (mitigated) | HTTP CSP (`script-src` hashes, `script-src-attr 'none'`, `Permissions-Policy`) enforced in `vercel.json`; `style-src 'unsafe-inline'` kept for Astro `inlineStylesheets: 'always'` + Preact `style={}` until styles are extracted or nonce-wired. |

---

## 18. Extension Guide

- **Add a Project**: Add entry in `src/data/profile.json` (`projects[]`, including `room: 'web'|'desktop'|'ai'`, bilingual 1-sentence `impact`, `https://` `links`, optional `release_meta`, and `assets.image` with `orientation`), add specs & `archFlow` in `src/data/projectCatalog.ts`, add an optimized `< 50 KB` WebP thumbnail under `public/images/projects/`, and update `tests/fixtures/snapshot-backup-pre-i18n.json`. `Projects.astro` dynamically groups cards and door counts from `getPublicProjectCatalog(lang)`.
- **Add a New Page (e.g., `/blog` or `/projects/[slug]`)**: Create `src/pages/<route>.astro` and `src/pages/en/<route>.astro` wrapping `<BaseLayout lang={lang}>`, add routes to `public/sitemap.xml` (or adopt `@astrojs/sitemap`), and link from `Navbar.astro`/`MobileDrawer.astro`.
- **Add a Blog Post (Recommended Pattern)**: Use Astro Content Collections (`src/content/blog/{id,en}/*.md` or `.mdx`) with a Zod `content.config.ts` schema, dynamic routes `src/pages/blog/[slug].astro` & `src/pages/en/blog/[slug].astro`, and `hreflang` mapping.
- **Add a Language**: Add locale code to `astro.config.mjs` `locales`, extend `LocalizedStringSchema` in `src/data/schema.ts` and `Lang` in `src/data/profile.ts`, add `src/pages/<locale>/index.astro`, update `BaseLayout.astro` (`hreflang`, `og:locale`, JSON-LD), `Navbar.astro`/`MobileDrawer.astro` switchers, and `public/sitemap.xml`.

---

## 19. Glossary

- **Island**: A Preact `.tsx` component in `src/islands/` selectively hydrated in the browser via Astro directives (`client:visible`, `client:idle`), while surrounding `.astro` markup ships zero JS.
- **E1–E5 / I2 Motion System**: Naming convention in `src/styles/motion.css` and `src/js/motion.js` for compositor-only animations (`E1` hero word reveal, `E2` status dot pulse, `E3` mono typing, `E4` scroll reveal, `E5` scroll progress/timeline/spotlight, `I2` project domain filter).
- **Content Parity Audit**: Automated Puppeteer check (`tests/test-content-parity.mjs`) ensuring bilingual ID/EN pages match verified profile facts and exclude forbidden unverified terms (`tests/fixtures/snapshot-backup-pre-i18n.json` + `tests/allowlist-approved-diffs.json`).
- **Flagship Project**: Highlighted project entries (`rgraph` in `#room-web` with AI badge, and `yolo-object-detection` as full-width 1-column showcase in `#room-ai`).
