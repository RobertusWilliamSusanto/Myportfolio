# CONTEXT.md - Robertus Portfolio

## 1. Project Identity & Active State
Static bilingual (`id`/`en`) engineering portfolio for Robertus William Susanto (Computer Engineering, Universitas Diponegoro) deployed on Vercel. Astro 7 SSG renders all sections at build time and hydrates selective Preact 11 islands alongside a Lenis+GSAP scroll runtime.

- **Production URL:** https://myportfolio-zeta-peach-42.vercel.app (`/` = ID, `/en` = EN)
- **Active Branch:** `feat/alive-motion` (built on `feat/rich-mobile-motion` `e9227da`).

## 2. Verified Tech Stack (`package.json`)
- **Framework & Output:** `astro ^7.4.1` (`output: 'static'`, `build.inlineStylesheets: 'always'`, `i18n.prefixDefaultLocale: false`)
- **UI Islands:** `preact ^11.0.1`, `@astrojs/preact ^6.1.0`
- **Styling:** `tailwindcss ^4`, `@tailwindcss/vite ^4.3.3` (design tokens in `src/styles/global.css`)
- **Motion & Scroll:** `gsap ^3.15.1` (ScrollTrigger) + `lenis ^1.3.30` (gated to `data-perf="full"`), CSS `animation-timeline: view()` / `scroll()` + IO choreography (`rich` & `lite`), and native WAAPI (`src/lib/lazyMotion.ts`). Unused `motion` package uninstalled.
- **Validation & Types:** `zod ^4.6.7`, `typescript ^5` (`astro/tsconfigs/strict`, `@/*` -> `src/*`)
- **Verification Tooling:** `puppeteer-core ^25.14.0`, `lighthouse ^13.5.0`, `@types/node ^20`

## 3. Directory & Module Map
| Path | Role |
|---|---|
| `src/pages/` | Entrypoints (`index.astro` -> `id`, `en/index.astro` -> `en`) wrapping `MainPage.astro` |
| `src/layouts/BaseLayout.astro` | HTML shell, SEO/hreflang/JSON-LD, anti-FOUC inline script (`theme`, `data-perf`, `data-perf-pref`, `data-fx`, `data-fx-pref`, `data-reduce-auto`, `perf_gov_fx`), hashed script imports |
| `src/components/` | 16 Astro sections (`MainPage`, `Navbar`, `Hero`, `About`, `Projects`, `Experience`, `Skills`, `Education`, `Contact`, `Footer` with `#footer-motion-control`, `BottomNav`, `MobileDrawer`, `ThemeToggle`, `ProjectPeek`, `ArchitectureStrip`, `ChatbotMount`) |
| `src/islands/` | 5 Preact islands: `HeroFocusConsole`, `ProjectModal` (`client:idle`, receives `triggerIds` only), `ProjectFilter`, `YoloDemo`, `CipherPreview` (`client:visible`) |
| `src/scripts/` | Vite-hashed client modules: `main.ts`, `motion.ts`, `smoothMotion.ts`, `commandPaletteLoader.ts` |
| `src/lib/` | `commandPalette.ts` (cached vanilla `<dialog>` with Motion & FX entries), `lazyMotion.ts` (native WAAPI helper), `aliveMotion.ts` (post-load `rich` choreography & governor), `fxDebugHud.ts` (lazy `?fx-debug=1` HUD) |
| `src/data/` | `profile.json` (canonical content), `schema.ts` (Zod), `profile.ts` (parser + `getLocalized`), `projectCatalog.ts` (extra project specs/domains) |
| `src/styles/` | `global.css` (design tokens, fonts, surfaces) and `motion.css` (keyframes, Lenis rules, `<dialog>`, tiered/reduced-motion rules) |
| `public/` | Static assets (`CV.pdf`, fonts, AVIF/WebP images, `robots.txt`, `sitemap.xml`) |
| `tests/` & `scripts/` | Functional, content-parity, motion-budget tests + `measure-scroll.mjs`, `test-perf.mjs`, `desktop-parity.mjs`, `run-quality-gate.mjs` |

## 4. Architecture Contracts & Invariants
- **i18n Routing:** Default locale `id` serves at `/`; English serves at `/en`. `vercel.json` enforces `cleanUrls: true` and `trailingSlash: false`. Canonical URLs, `hreflang`, and `public/sitemap.xml` must align to `/en` without trailing slash.
- **Data Flow:** `profile.json` validates through `ProfileSchema` (`schema.ts`) at build time. Public project catalog merges `profile.ts` with `SPECS_MAP`/`DOMAIN_MAP` in `projectCatalog.ts`. `MainPage.astro` emits `<script id="project-catalog-data" type="application/json">` once; `ProjectModal` reads it lazily instead of duplicating catalog JSON in island props.
- **Tiered Motion & Scroll Ownership:** Anti-FOUC script sets `data-perf="full"|"rich"|"lite"`, `data-perf-pref`, `data-fx="1|2|3"` (`2` default on capable mobile), `data-fx-pref`, `data-reduce-auto`, and restores `sessionStorage.perf_gov_fx`. `smoothMotion.ts` owns `window.__smoothScroll` (`stop`/`start`/`scrollTo`/`refresh`/`setReduced`/`getDebugInfo`/`stepGovernorDowngrade`/`applyGovernorLevel`), reference-counts `scrollLockCount`, dynamically reconciles tier transitions across `full <-> rich <-> lite`, lazy-boots `src/lib/aliveMotion.ts` post-load on `rich` (plus `src/lib/fxDebugHud.ts` only when `?fx-debug=1`), runs the monotonic `3 -> 2 -> 1 -> lite` scroll-only Quality Governor (`0 idle rAF/s`), and loads Lenis+GSAP strictly in `full` non-reduced mode (or optional `?fx=3&syncTouch=1`). Non-VT `toggleTheme` temporarily applies `.theme-swap-defer` to offscreen sections so recalculation stays fast (`0 CLS`).
- **Technical Prohibitions:**
  - Do not add `transition: all` or animate layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`, `box-shadow`) in `src/styles/`.
  - Do not assign `Cache-Control: immutable` to unhashed files under `public/`.
  - Do not introduce unverified CV claims (enforced by `tests/test-content-parity.mjs` denylist).
  - Do not serialize unused fields or duplicate catalog JSON into `<astro-island>` props.

## 5. Security Posture Summary
- **Trust Boundaries:** Static SSG (`output: 'static'`), no active `/api/*` handlers (`api/` holds `README.md`), no auth/cookies/user persistence, zero `postMessage`/Service Worker sinks.
- **Verified Controls:** `npm audit` reports `0 vulnerabilities`. Client JS moves to Vite-hashed `/_astro/*.js`; `vercel.json` enforces `public, max-age=0, must-revalidate` on legacy `/js/*` & `/css/*`. External links enforce `noopener noreferrer`.
- **In-Repo Gaps:** Inline `onclick` attributes and missing CSP in `vercel.json`; no CI workflow enforcing tests.
- **`needs_validation` (Outside Repo):** Live Vercel Edge headers, Vercel build command and branch promotion policy, GitHub branch protection/Dependabot status.

## 6. Commands & Verification Gates
- `npm run dev` / `npm run preview` - Local Astro dev server / dist preview
- `npm run build` - Static build to `dist/` (required before test scripts)
- `npm run typecheck` - `tsc --noEmit` (strict TypeScript check; exit 0)
- `npm test` - Runs `tests/test-functional.mjs` and `tests/test-content-parity.mjs` against `dist/`
- `npm run test:motion` - Enforces gzip bundle budgets, compositor CSS rules, and 4x CPU TBT cap (`< 320 ms`)
- `npm run test:perf` - Runs `scripts/test-perf.mjs` verifying desktop `full` tier (`Lenis` + `ScrollTriggers`), `3 -> 2 -> 1 -> lite` governor + persistence, `fx=2` & `fx=3` (`0` ScrollTriggers, `0` idle rAF/s, mobile JS gz `<= 45 KB`, `aliveAfterLoadMs <= 500 ms`, `!hudLoaded`), `4x p95 <= 16.7 ms` / `6x p95 <= 28 ms` / `scrollLoAF <= 8|10`, and all 4 interaction `EventTiming <= 300 ms`
- `node scripts/desktop-parity.mjs` - Pixel diff check at `1280x900` & `1440x900` (fold + full `<main>`) against `screenshots/before/` (`<= 0.01%`)
- `node scripts/run-quality-gate.mjs` - 5-run mobile Lighthouse gate (Perf `>= 85`, target `>= 95`, A11y/BP/SEO `= 100`, CLS `< 0.05`, TBT `< 300 ms`, 0 console errors)
- `node scripts/measure-scroll.mjs --check` - 4x/6x CPU mobile scroll frames, LoAFs, INP-style latency, and optional trace capture
- *Note:* Puppeteer/Lighthouse scripts use `CHROME_PATH` env var (defaulting to Windows `C:\Program Files\Google\Chrome\Application\chrome.exe`).

## 7. Remaining Follow-ups
1. **Unconsumed `profile.ts` Sections:** `About`, `Experience`, `Skills` still duplicate copy/tags outside `profile.json` (`F-007`).
2. **Legacy Folders / CSP:** Remove unused legacy directories/inline `onclick` handlers and configure strict CSP when desired (`F-003`/`F-010`).
