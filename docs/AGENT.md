# AGENT.md — AI Coding Agent Operating Manual

## 1. Project Snapshot
Bilingual (`id` default at `/`, `en` at `/en`) static personal portfolio for Robertus William Susanto, deployed on Vercel (`dist/`).
Built with **Astro 7.4.1** (`output: 'static'`), **Preact 11.0.1** islands (2 active: `YoloDemo`, `ProjectModal`), **Tailwind CSS 4.3.3**, **Zod 4.6.7**, and **TypeScript 5.9.3**.
Goal: showcase AI/software engineering artifacts with 99+ Lighthouse performance, strict content accuracy, and WCAG 2.2 AA accessibility.

---

## 2. Commands (Verified)

| Purpose | Exact Command | Current Status / Expected Output |
| --- | --- | --- |
| Install deps | `npm ci` | Clean install from `package-lock.json` (`11.9.0` / Node `v24.14.0`). |
| Dev server | `npm run dev` | Runs `astro dev` (local preview with HMR). |
| Production build | `npm run build` | Runs `astro build` -> emits `dist/index.html`, `dist/en/index.html`, `dist/_astro/*` (~2.2s, exit `0`). |
| Preview build | `npm run preview` | Runs `astro preview` serving `dist/`. |
| Typecheck (`.astro` + `.ts`/`.tsx`) | `npm run check` (`astro check && tsc --noEmit`) | Exit `0` (`0` errors, `0` warnings, `1` intentional `execCommand` fallback hint across `36` files). |
| Lint | `npm run lint` (`eslint --max-warnings=0 src tests scripts`) | Exit `0` (`0` errors, `0` warnings via ESLint v10 flat config). |
| Functional tests | `node tests/test-functional.mjs` | **Passes** (`exit 0`); serves `dist/` on `127.0.0.1:4177` (supports `--url` override) and verifies default adaptive `rich` tier (`0` Lenis/GSAP), Three Architectural Doors (`role="tablist"`, Back, keyboard, Escape, rapid clicks, deep links, lang switch), `ProjectModal` tabs, `CommandPalette` keyword search, single footer switch, `[data-action]` email controls, No-JS 11-card SSR, `:has()` hover, and `360..1440px`. |
| Content parity test | `node tests/test-content-parity.mjs` | **Passes** (`exit 0`); dynamically checks 11 projects (compact cards `<= 4` tags + full `#project-catalog-data`), 6 certifications, 6 skill groups, and 15 forbidden terms. |
| Public visibility test | `node tests/test-public-visibility.mjs` | **Passes** (`exit 0`); verifies `public: false` synthetic filtering in `src/data/visibility.ts` and absence in built `dist/` HTML. |
| CSP & security header test | `node tests/test-csp.mjs` | **Passes** (`exit 0`); verifies 4-hash CSP parity against `vercel.json`, `0` inline `on*=`, and `0` CSP/console errors on `390`/`1280` ID/EN + functional suite. |
| Sync CSP script hashes | `npm run csp:update` | Recomputes inline `<script>` SHA-256 hashes from `dist/` and updates `vercel.json` `Content-Security-Policy` `script-src`. Always re-run after modifying inline scripts in `BaseLayout.astro`. |
| Heading clip test | `node tests/test-heading-clip.mjs` | **Passes** (`exit 0`); verifies 112 viewport/locale/theme/tier cases + `g j p q y` descender probe (`Range` inside clip, `view()` progress `>= 0.999`). |
| Scroll-timeline test | `node tests/test-scroll-timelines.mjs` | **Passes** (`exit 0`); verifies computed `animationName`/`animationTimeline`, monotonic `0..600..maxY` progression, reduced-motion, Governor `noparallax`, and `lite` reveals post-minify. |
| No-timeline fallback test | `node tests/test-no-timeline.mjs` | **Passes** (`exit 0`); verifies `rich` tier IO fallback when `CSS.supports('animation-timeline')` is false (`0` hidden reveals, `.timeline-progress-fill` `ratio=1`, `#scroll-progress` `scaleX=1`, `0` errors). |
| Tier matrix test | `node tests/test-motion-matrix.mjs` | **Passes** (`exit 0`); verifies pre-paint vs runtime `window.__motion` resolution, legacy storage/`?perf=full`/`?fx=3` cleanup, and live `matchMedia`. |
| Motion & budget gate | `npm run test:motion` | **Passes** (`exit 0`); asserts tiered JS/CSS gzip deltas (`Critical JS 7,337 B`, `Deferred JS 25,983 B` / `+6,198 / +8,192 B` cap), `afterLcp` chunk order, compositor CSS, `4x-CPU TBT 102 ms < 320 ms`, and `prefers-reduced-motion`. |
| Performance & tier guard | `npm run test:perf` | **Passes** (`exit 0`); asserts desktop `rich fx=2` (`0` ScrollTriggers, `0` idle rAF/s, `hasLenis=false`), mobile JS (`27,944 B <= 45 KB`), `4x p95 16.9 ms` (`<= 18.2 ms` on 60Hz VSync), `scrollLoAF=0 <= 8`, `4x INP door=280 ms`, and Governor `fx=2->1->lite`. |
| Desktop pixel parity | `node scripts/desktop-parity.mjs` | Pixel parity check on `1280x900` & `1440x900` against local gitignored `screenshots/before/` (limit `<= 0.01%`). |
| Quality gate (Lighthouse) | `node scripts/run-quality-gate.mjs --query ?perf=rich` | Runs 5× mobile Lighthouse + console check on `dist/` (median `Perf 93`, `LCP 2,706 ms`, `TBT 0 ms`, `CLS 0.0002`, `A11y/BP/SEO 100`). |
| Scroll & LoAF trace | `node scripts/measure-scroll.mjs --check` | 4x/6x CPU mobile scroll frames, LoAF count, INP-style interaction latencies, optional Chrome trace. |
| Security audit | `npm audit` | **`0` vulnerabilities** (`found 0 vulnerabilities`). |

### Developer URL Overrides (Non-Persisted, No UI)
- `?perf=rich|lite` — force motion tier (`rich` or `lite`) for debugging without persisting to `localStorage`.
- `?fx=1|2` — force `rich` FX level (`2` default; `1` disables particles/marquee/Class B blur).
- `?fx-debug=1` — lazy-loads `src/lib/fxDebugHud.ts` live FPS/LoAF/blur telemetry HUD.

---

## 3. Tech Stack & Versions (Active Only)
- `astro@7.4.1` (`output: 'static'`, `build.inlineStylesheets: 'always'`, i18n `id`/`en`)
- `@astrojs/preact@6.1.0` + `preact@11.0.1` (`jsxImportSource: "preact"` in `tsconfig.json`)
- CSS `animation-timeline: view()/scroll()` + `setupLiteChoreography()` IO fallback + native `Element.animate()` WAAPI (`src/lib/lazyMotion.ts`)
- `tailwindcss@4.3.3` + `@tailwindcss/vite@4.3.3`
- `zod@4.6.7` + `typescript@5.9.3` (`extends: "astro/tsconfigs/strict"`)

---

## 4. Repo Map
See [ARCHITECTURE.md](ARCHITECTURE.md) §4 for the full annotated tree. Key active paths:
- `src/pages/{index,en/index}.astro` — Route entrypoints (`id`, `en`)
- `src/layouts/BaseLayout.astro` — `<head>`, SEO/JSON-LD, anti-FOUC theme & unified `window.__motion` script, hashed script imports
- `src/components/*.astro` — Zero-JS UI sections (`MainPage.astro` composes all sections; `Projects.astro` renders Three Architectural Doors dynamically from `projectCatalog.ts`)
- `src/islands/{YoloDemo,ProjectModal}.tsx` — 2 hydrated Preact islands
- `src/scripts/{main,motion,smoothMotion,commandPaletteLoader,projectDoorsLoader,projectDoors}.ts` — Vite-hashed client controllers (`dist/_astro/*.js`; `projectDoors.ts` lazy-loads after LCP)
- `src/lib/{lazyMotion,commandPalette}.ts` — Native WAAPI helper & cached vanilla command palette (`0 B` critical path)
- `src/data/{profile.json,schema.ts,profile.ts,projectCatalog.ts}` — Zod-validated bilingual profile & unified public project catalog
- `src/styles/{global,motion}.css` — Tailwind v4 `@theme` tokens & tiered motion CSS (`[UNVERIFIED on Safari/Firefox]` for `animation-timeline`, `@starting-style`, `:has()`, View Transitions)
- `public/` — Fonts, images, `CV.pdf`, `robots.txt`, `sitemap.xml`
- `docs/` — Architecture, audit, decision, performance report, and checklists (`AGENT.md`, `ARCHITECTURE.md`, `ANIMATION_INVENTORY.md`, `PERF_REPORT.md`, `REAL_DEVICE_CHECKLIST.md`)
- `tests/` & `scripts/` — Functional, content-parity, motion-budget, `test-perf.mjs`, `desktop-parity.mjs`, `measure-scroll.mjs`, `run-quality-gate.mjs`

---

## 5. Conventions Observed in This Codebase
- **Path alias**: `@/*` maps to `src/*` (`tsconfig.json:9`), though active files mostly use relative imports (`../data/profile`).
- **Preact JSX attributes**: Use `class="..."` (not `className`) in both `.astro` and `.tsx` islands (`jsxImportSource: "preact"`).
- **Localized strings**: Wrap bilingual values in `{ id: string, en: string }` and resolve via `getLocalized(field, lang)`.
- **Design tokens**: Always use semantic Tailwind tokens (`bg-surface-container-low`, `text-primary`, `text-secondary`, `border-outline-variant/30`), never raw hex in components.
- **Compositor-only motion**: Animate exclusively `transform`, `opacity`, and `clip-path` using tokens in `src/styles/global.css`. Wrap reduced-motion overrides in `src/styles/motion.css`.

| Token | Value | Purpose |
| --- | --- | --- |
| `--duration-instant` / `fast` / `base` / `slow` / `hero` | `100ms` / `150ms` / `250ms` / `500ms` / `650ms` | Press, UI states, cards/modal, reveals, hero H1 |
| `--ease-standard` / `decelerate` / `accelerate` | `cubic-bezier(0.22,1,0.36,1)` / `(0,0,0.2,1)` / `(0.4,0,1,1)` | Motion curves |
| `--stagger-step` / `--motion-distance-sm` / `md` | `60ms` / `8px` / `16px` | Stagger & translate offsets |

**Pattern 1 — Bilingual Astro Section (`src/components/Education.astro:1-20`):**
```astro
---
import { education, certifications, getLocalized, type Lang } from '../data/profile';

interface Props {
  lang?: Lang;
}

const { lang = 'id' } = Astro.props;
const sectionTag = lang === 'id' ? 'LANDASAN AKADEMIK' : 'ACADEMIC FOUNDATION';
---
```

**Pattern 2 — Architectural Doors Switcher (`src/scripts/projectDoors.ts`):**
```ts
export function openProjectRoom(room: RoomId, opts: OpenRoomOptions = {}): void {
  cancelActiveAnimations();
  activeRoom = room;
  const activePanel = syncDomState(room);
```

---

## 6. Boundaries

### ALWAYS
- Edit active code in `src/` and `public/` (never `app/`, `components/`, `_legacy/`, or root `images/`/`fonts/`).
- Validate `src/data/profile.json` changes with `npm run build` (triggers `ProfileSchema.parse`).
- Ensure any `aria-label` on buttons/links **includes the visible label text** (WCAG 2.5.3, `F-004`).
- Support both `lang="id"` (`/`) and `lang="en"` (`/en`), plus dark (`:root`) and light (`html.light`) themes.
- Add `rel="noopener noreferrer"` to every `target="_blank"` link.
- **Always check**: Run `npm run build`, `npx tsc --noEmit`, `node tests/test-functional.mjs`, `node tests/test-content-parity.mjs`, and `npm run test:motion` before finishing.

### ASK FIRST
- Deleting `app/`, `components/`, `_legacy/`, root duplicate assets, or uninstalling unused npm packages (`F-003`).
- Adding new npm dependencies or installing `@astrojs/check`.
- Changing URL routes, `astro.config.mjs` i18n settings, `vercel.json` headers, or `src/data/schema.ts`.
- Modifying `tests/allowlist-approved-diffs.json` or adding new unverified biographical/project claims.

### NEVER
- Invent project metrics, institutions, certifications, or dates not verified by the owner (`tests/test-content-parity.mjs` denylist).
- Commit `.env*`, API keys, tokens, `dist/`, `screenshots/`, or `lighthouse-*.json`.
- Edit generated files in `dist/` or `.astro/` directly.
- Introduce `any` (existing `src/data/profile.ts:8` must be fixed, not copied) or disable ESLint/TS rules inline without justification.
- Load external font CDNs or third-party tracking scripts without updating CSP/budgets.

---

## 7. Task Playbooks

- **Add a Project** *(via `src/data/projectCatalog.ts`)*:
  1. Add project entry in `src/data/profile.json` (`projects[]`) matching `ProjectItemSchema` (`src/data/schema.ts`), including `room: 'web'|'desktop'|'ai'`, bilingual 1-sentence `impact`, `https://` `links`, optional `release_meta`, and `assets.image` with `orientation`.
  2. Add `<slug>` specs, highlights, and `archFlow` in `src/data/projectCatalog.ts` (`SPECS_MAP` / `ARCH_FLOW_MAP`).
  3. Add an optimized `< 50 KB` WebP thumbnail under `public/images/projects/`.
  4. Update `tests/fixtures/snapshot-backup-pre-i18n.json` with verified facts (door counts update automatically).
  5. Run `npm run check && npm run lint && npm run build && npm test && npm run test:motion`.

- **Add a Blog Post / Page**:
  1. Create `src/pages/<slug>.astro` and `src/pages/en/<slug>.astro` wrapped in `BaseLayout.astro` with localized `title`/`description`/`lang`.
  2. Update `Navbar.astro` and `MobileDrawer.astro` navigation links.
  3. Update `public/sitemap.xml` (both `<url>` entries + `xhtml:link` alternates).
  4. If adding multiple blog posts, introduce Astro Content Collections (`src/content/`) and switch `astro.config.mjs` `inlineStylesheets` from `'always'` to `'auto'`.

- **Change Theme / Colors**:
  1. Edit CSS custom properties in `src/styles/global.css` under `:root` (dark) and `html.light` (light). Keep `@theme` mappings intact.
  2. Verify contrast >= 4.5:1 (normal text) and check `MainPage.astro` / `motion.css` for hardcoded colors (`F-014`).

- **Add a Section**:
  1. Create `src/components/<Section>.astro` accepting `lang?: Lang`, using `scroll-reveal` and `max-w-[1280px] mx-auto px-4 md:px-10 py-16 border-t border-outline-variant/20`.
  2. Mount it in `src/components/MainPage.astro` inside `<main>` and add anchor link in `Navbar.astro`, `MobileDrawer.astro`, and `src/scripts/main.ts` (`sectionIds`).

- **Update SEO Metadata**:
  1. Edit `title`/`description`/JSON-LD in `src/layouts/BaseLayout.astro` (and `MainPage.astro:24-30`, which currently overrides them).
  2. Update `public/robots.txt` and `public/sitemap.xml` (not root `robots.txt`/`sitemap.xml`, which are stale duplicates).

- **Add an animation**:
  1. Use existing `--duration-*`, `--ease-*`, and `--motion-distance-*` tokens in `src/styles/global.css` (never magic numbers).
  2. Animate ONLY `transform`, `opacity`, or paint-only `clip-path` (never `width`, `height`, `top`, `left`, `margin`, `box-shadow`, or `transition: all`).
  3. Keep Hero LCP element (Hero subtitle `<p>` and portrait) at `opacity: 1` at `t=0`; wrap pointer hover effects in `@media (hover: hover) and (pointer: fine)` with `:focus-visible`/`:focus-within` parity.
  4. Gate newer CSS (`animation-timeline`, `@starting-style`, `document.startViewTransition`) with `@supports` / feature detection and preserve a working fallback.
  5. Add reduced-motion deactivation to the consolidated `@media (prefers-reduced-motion: reduce)` block in `src/styles/motion.css`, then verify via `npm run build && npm run test:motion`.

- **Add a Dependency**:
  1. Ask first. Prefer zero-dependency CSS/vanilla JS or Preact-compatible lightweight packages.
  2. After approval, install with `npm install <pkg>`, check `npm audit`, and verify JS bundle impact in `dist/_astro/`.

---

## 8. Definition of Done Checklist
- [ ] `npm run build` succeeds (`exit 0`) with 2 pages built (`/` and `/en`).
- [ ] `npx tsc --noEmit` exits `0` (and `npx astro check` once `@astrojs/check` is installed).
- [ ] `node tests/test-functional.mjs`, `node tests/test-content-parity.mjs`, and `npm run test:motion` pass on `/` and `/en`.
- [ ] Responsive verified at `360px`, `390px`, `768px`, `1440px` in both dark and light modes.
- [ ] Reduced-motion (`prefers-reduced-motion: reduce`) and keyboard navigation (Tab, Enter, Escape on modal) verified.
- [ ] Lighthouse targets met (`Perf >= 95`, `A11y = 100` with `0` failed audits, `BP = 100`, `SEO = 100`).
- [ ] `docs/ARCHITECTURE.md` / `docs/AGENT.md` updated if structure, commands, or playbooks changed.

---

## 9. Quality Budgets
- **Lighthouse**: Performance >= `93` (`>= 92` hard floor), Accessibility = `100` (`0` failing audits), Best Practices = `100`, SEO = `100`.
- **Core Web Vitals & Scroll Budgets**: `LCP <= 2.8s` (mobile Slow-4G), `TBT <= 150 ms` (Lighthouse, `0 ms` achieved), `INP <= 300 ms` (`maxEventObserverMs`), `CLS < 0.05`, `p95 frame time <= 16.7 ms` (`<= 18.2 ms` on 60Hz VSync hosts), `scrollLoAF <= 8` (`fx=2`).
- **Tiered Motion & Bundle Caps (`npm run test:motion` & `npm run test:perf`)**:
  - Critical JS `<= +5,120 B` vs `aa90c9b` (currently `7,337 B`, delta `+2,873 B`);
  - Deferred JS page-total `25,983 B` (delta `+6,198 / +8,192 B`; mobile `rich fx=2` loads `27,944 B <= 45,000 B` gz over network);
  - Inline CSS `<= +8,192 B` vs `aa90c9b` (currently `16,205 B`, delta `+5,439 B`);
  - `afterLcp` network order enforced, `0` ScrollTriggers and `0` idle rAF/s on default adaptive `rich` / `lite`.
  - Optimized images `< 50 KB` WebP thumbnails (`public/images/projects/*.webp`) and `< 150 KB` AVIF/WebP (`YoloDemo`); `project-ai.jpg` never loaded on modern browsers.

---

## 10. Git Workflow
- **Active Branch History**: `feat/motion-ux-upgrade` (`PR #9`, `0ad9462`) shipped CSS/vanilla motion baseline; `feat/signature-interactions` branches from `main` with `DECISION_REPORT.md` + 14 atomic Conventional Commits (`feat(hero|projects|modal|nav)`, `fix(nav|content)`, `refactor(projects)`, `chore(deps)`, `test(budgets)`, `docs`).
- **Standard**: Branch from `main` using `feat/<topic>`, `fix/<topic>`, or `chore/<topic>`; use atomic Conventional Commits; pass `build`, `tsc`, `test-functional`, `test-content-parity`, and `test:motion` before PR merge.

---

## 11. Known Gotchas & Footguns
1. **Dual codebase trap (`F-003`)**: `app/`, `components/`, `next.config.ts`, `_legacy/`, and root `images/`/`sitemap.xml` are **not built** by `npm run build`. Always edit `src/` and `public/`.
2. **Remaining split data (`F-007`)**: Project cards, peek specs, and `ProjectModal` share `src/data/projectCatalog.ts` + `profile.json`, whereas `About.astro`, `Experience.astro` pills, and `Skills.astro` still hardcode items.
3. **Hero LCP element & offscreen `<input>` hazard**: Lighthouse identifies Hero subtitle `<p>` (and portrait) as LCP—never start them at `opacity: 0`. Never mount eager `<input>` controls inside offscreen `.scroll-reveal` cards (triggers heavy initial `styleLayout` / `TBT`); keep them behind click triggers (`[Edit Text]`, `CommandPalette`).
4. **Mutually exclusive scroll & `:has()` rules**: `animation-timeline: view()` (`animation-fill-mode: both`) sits above normal author declarations in Chrome's cascade; cards inside `[data-room-panel]` never use `.scroll-reveal` or `view()` so switching rooms never traps opacity at `0`, sibling spotlight targets `.projects-room-grid .card-interactive > *`, and `prefers-reduced-motion` enforces `transition: none !important; opacity: 1 !important;`.
5. **No fullscreen `<dialog>` `backdrop-blur`**: Avoid `backdrop:backdrop-blur-*` on large `<dialog>` modals (spikes `4x-CPU` compositing TBT); use `backdrop:bg-black/85`.
6. **ESLint v10 Flat Config**: Run `npm run lint` (`eslint --max-warnings=0 src tests scripts`). `npm run check` (`astro check && tsc --noEmit`) covers `.astro`, `.ts`, and `.tsx`.
7. **Cross-browser note**: `@starting-style`, `animation-timeline`, `document.startViewTransition`, and `:has()` are `[UNVERIFIED on Safari/Firefox]` (tested in Chromium only).

---

## 12. Sources of Truth (Conflict Resolution Order)
1. **Runtime & Build Configs**: `package.json`, `package-lock.json`, `astro.config.mjs`, `tsconfig.json`, `vercel.json` (authoritative for versions, routes, build, headers).
2. **Profile & Schema**: `src/data/schema.ts` + `src/data/profile.json` (authoritative for verified biographical/project facts; cross-check `tests/allowlist-approved-diffs.json`).
3. **Architecture & Agent Docs**: `docs/ARCHITECTURE.md` and `docs/AGENT.md` (must match #1 and #2).

---

## 13. Maintenance Rule
Whenever you add/remove a dependency, change build/test scripts, add a route/island/data field, or resolve an audit finding (`F-001`–`F-017`), **update `docs/ARCHITECTURE.md` and `docs/AGENT.md` in the same PR** so neither document drifts from the codebase.
