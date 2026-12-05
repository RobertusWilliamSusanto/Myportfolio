# CONTEXT.md - Robertus Portfolio

## 1. Project Identity & Active State
Static bilingual (`id`/`en`) engineering portfolio for Robertus William Susanto (Computer Engineering, Universitas Diponegoro) deployed on Vercel. Astro 7 SSG renders all sections at build time and hydrates selective Preact 11 islands alongside a Lenis+GSAP scroll runtime.

- **Production URL:** https://myportfolio-zeta-peach-42.vercel.app (`/` = ID, `/en` = EN)
- **Active Branch:** `feat/editorial-polish-v3` at `108d9d9` (clean worktree, synced with `origin/feat/editorial-polish-v3`)
- **Sync vs `main`:** 7 commits ahead (`ddd2977`..`108d9d9`, GSAP/v3 polish), 1 commit behind (`d09a00c`, PR #16 merge). Production `main` lacks these 7 commits.

## 2. Verified Tech Stack (`package.json`)
- **Framework & Output:** `astro ^7.4.1` (`output: 'static'`, `build.inlineStylesheets: 'always'`, `i18n.prefixDefaultLocale: false`)
- **UI Islands:** `preact ^11.0.1`, `@astrojs/preact ^6.1.0`
- **Styling:** `tailwindcss ^4`, `@tailwindcss/vite ^4.3.3` (design tokens in `src/styles/global.css`)
- **Motion & Scroll:** `gsap ^3.15.1` (ScrollTrigger), `lenis ^1.3.30`, `motion 14.12.0` (`motion/mini`)
- **Validation & Types:** `zod ^4.6.7`, `typescript ^5` (`astro/tsconfigs/strict`, `@/*` -> `src/*`)
- **Verification Tooling:** `puppeteer-core ^25.14.0`, `lighthouse ^13.5.0`, `@types/node ^20`

## 3. Directory & Module Map
| Path | Role |
|---|---|
| `src/pages/` | Entrypoints (`index.astro` -> `id`, `en/index.astro` -> `en`) wrapping `MainPage.astro` |
| `src/layouts/BaseLayout.astro` | HTML shell, SEO/hreflang/JSON-LD, anti-FOUC inline script, `smoothMotion` import, `/js/*.js` defer tags |
| `src/components/` | 16 Astro sections (`MainPage`, `Navbar`, `Hero`, `About`, `Projects`, `Experience`, `Skills`, `Education`, `Contact`, `Footer`, `BottomNav`, `MobileDrawer`, `ThemeToggle`, `ProjectPeek`, `ArchitectureStrip`, `ChatbotMount`) |
| `src/islands/` | 5 Preact islands: `ProjectModal` (`client:idle`), `CommandPalette` (`client:idle`, returns `null`), `ProjectFilter`, `YoloDemo`, `CipherPreview` (`client:visible`) |
| `src/scripts/smoothMotion.ts` | Lazy Lenis + GSAP ScrollTrigger choreography, scroll indicators, anchor glide, `window.__smoothScroll` API |
| `src/lib/` | `commandPalette.ts` (vanilla `<dialog>` builder) and `lazyMotion.ts` (lazy `motion/mini` wrapper) |
| `src/data/` | `profile.json` (canonical content), `schema.ts` (Zod), `profile.ts` (parser + `getLocalized`), `projectCatalog.ts` (extra project specs/domains) |
| `src/styles/` | `global.css` (design tokens, fonts, surfaces) and `motion.css` (keyframes, Lenis rules, `<dialog>`, reduced-motion) |
| `public/` | Static assets (`CV.pdf`, fonts, AVIF/WebP images, `robots.txt`, `sitemap.xml`) + unbundled `js/main.js`, `js/motion.js` |
| `tests/` & `scripts/` | Functional, content-parity, motion-budget tests + `run-quality-gate.mjs` (5-run Lighthouse gate) |

## 4. Architecture Contracts & Invariants
- **i18n Routing:** Default locale `id` serves at `/`; English serves at `/en`. `vercel.json` enforces `cleanUrls: true` and `trailingSlash: false`. Canonical URLs, `hreflang`, and `public/sitemap.xml` must align to `/en` without trailing slash.
- **Data Flow:** `profile.json` validates through `ProfileSchema` (`schema.ts`) at build time. Public project catalog merges `profile.ts` with `SPECS_MAP`/`DOMAIN_MAP` in `projectCatalog.ts`.
- **Scroll & Modal Ownership:** `smoothMotion.ts` owns `window.__smoothScroll` (`stop`/`start`/`scrollTo`/`refresh`/`setReduced`). Every `<dialog>` sets `data-lenis-prevent` and calls `stop()` on open, `start()` on close.
- **Reduced Motion Model (Current):** Code checks opt-in `<html data-motion="reduced">` (`localStorage.motion`) and sets Lenis `respectReducedMotion: false`; OS `prefers-reduced-motion` is bypassed in v3 tests.
- **Technical Prohibitions:**
  - Do not add `transition: all` or animate layout properties (`width`, `height`, `top`, `left`, `margin`, `padding`, `box-shadow`) in `src/styles/`.
  - Do not assign `Cache-Control: immutable` to unhashed files under `public/`.
  - Do not introduce unverified CV claims (enforced by `tests/test-content-parity.mjs` denylist).
  - Do not serialize unused fields into `<astro-island>` props (`ProjectModal` island tag currently adds 9.8 KB HTML).

## 5. Security Posture Summary
- **Trust Boundaries:** Static SSG (`output: 'static'`), no active `/api/*` handlers (`api/` holds `README.md`), no auth/cookies/user persistence, zero `postMessage`/Service Worker sinks.
- **Verified Controls:** `npm audit` reports `0 vulnerabilities`. All 20 external links (`target="_blank"` / `window.open`) enforce `noopener noreferrer`. JSON-LD `set:html` and `commandPalette.ts` `innerHTML` consume static build/code strings.
- **In-Repo Security Gaps:** (1) Unhashed `/js/{main,motion}.js` pinned for 1 year via `immutable` in `vercel.json`; (2) 11 inline `onclick` attributes + deprecated `X-XSS-Protection: 1; mode=block` + missing CSP in `vercel.json`; (3) no CI workflow enforcing `npm ci`/`audit`/tests.
- **`needs_validation` (Outside Repo):** Live Vercel Edge headers (HSTS, HTTPS redirect, header merge), Vercel build command (`npm ci` vs `npm install`) and branch promotion policy, GitHub branch protection/Dependabot status, and active ownership of 5 external Vercel demo domains.

## 6. Commands & Verification Gates
- `npm run dev` / `npm run preview` - Local Astro dev server / dist preview
- `npm run build` - Static build to `dist/` (required before test scripts)
- `npm run typecheck` - `tsc --noEmit` (strict TypeScript check; exit 0)
- `npm test` - Runs `tests/test-functional.mjs` and `tests/test-content-parity.mjs` against `dist/`
- `npm run test:motion` - Enforces gzip bundle budgets, compositor CSS rules, and 4x CPU TBT cap (`<= 320 ms`)
- `node scripts/run-quality-gate.mjs` - 5-run mobile Lighthouse gate (Perf `>= 85`, A11y/BP/SEO `= 100`, CLS `< 0.05`, TBT `< 300 ms`, 0 console errors)
- *Note:* Puppeteer/Lighthouse scripts hardcode Windows `CHROME_PATH` (`C:\Program Files\Google\Chrome\Application\chrome.exe`).

## 7. Open Architecture Debt (Top 5)
1. **Fragmented JS & Triple Animation Stack:** Client logic splits across `public/js/{main,motion}.js` (unhashed `immutable`), `src/scripts/smoothMotion.ts`, and 5 islands pulling GSAP + Lenis + `motion/mini` (56.3 KB gz of 81.1 KB gz `_astro` JS).
2. **Broken Single Source of Truth:** `About`, `Projects`, `Experience`, `Skills`, and `Education` hardcode copy, tags, URLs, or positional indices instead of reading `profile.json`; project metadata splits across 3 files.
3. **Scroll Frame Layout Thrashing & Modal Race:** `smoothMotion.ts` reads `scrollHeight` on every Lenis scroll tick after `ScrollTrigger.update()`; opening `<dialog>` before lazy Lenis boots drops the `stop()` lock.
4. **Over-Engineered Islands & Prop Bloat:** `CommandPalette.tsx` hydrates Preact to return `null`; `ProjectModal` serializes 9.8 KB of redundant props per page and fires `handleDialogClose` twice on ESC (`onCancel` + `onClose`).
5. **CSS Conflicts, Dead Assets & CSP Blockers:** `.btn-interactive` overrides `[data-magnetic]`, `CommandPalette` double-animates blur, `filter: blur()` runs on scroll despite compositor-only comments, and 11 inline `onclick` attributes block strict CSP.
