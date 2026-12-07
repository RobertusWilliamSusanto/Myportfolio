# Mobile Smooth-Scroll Performance Report

**Branch:** `perf/smooth-mobile` (branched from `origin/main` at `3f41beb`)
**Measurement Device Profile:** Puppeteer mobile emulation (`390x844`, DPR `3`, `isMobile: true`, `hasTouch: true`), CPU throttled at `4x` and `6x`, programmatic touch-gesture scroll top-to-bottom across 18 steps (`scripts/measure-scroll.mjs`).

---

## 1. Step 0 — Which Version Is Live?

`CONTEXT.md` stated that production (`main`) lacked the 7 commits of `feat/editorial-polish-v3`. Direct inspection and benchmarking disproved this:

- **Production (`https://myportfolio-zeta-peach-42.vercel.app/`)** serves `origin/main` (`3f41beb`), which **already includes** PR #17 (`feat/editorial-polish-v3`) and PR #18 (`fix/mobile-layout`). Live HTML references the identical hashed bundle (`BaseLayout.astro_astro_type_script_index_0_lang.BWwlupsA.js`) and CSS markers (`--page-gutter`, `footer-bottom-safe`, `hero-scroll-cue`, `studio-glow`).
- Comparing pre-PR#17 (`d09a00c`, measured in a temporary detached worktree) against live `origin/main` (`3f41beb`) quantifies the exact mobile regression introduced by `feat/editorial-polish-v3`:

| Metric (Mobile 390x844 DPR 3) | Pre-v3 (`d09a00c`) | Live Prod (`myportfolio-zeta-peach-42.vercel.app`) | `origin/main` Baseline (`3f41beb`) |
|---|---|---|---|
| Lenis active on mobile | `false` | `true` | `true` |
| Idle rAF callbacks/s | `0` | `336` | `334` |
| Mobile-loaded JS (gz) | `25,494 B` | `82,881 B` | `82,881 B` |
| Disk JS total (gz) | `39,723 B` | — | `85,858 B` |
| `4x` CPU scroll p50 / p95 | `6.1 ms` / `6.2 ms` | `6.1 ms` / `24.2 ms` | `6.1 ms` / `24.3 ms` |
| `6x` CPU scroll p50 / p95 | `6.1 ms` / `6.2 ms` | `6.1 ms` / `36.5 ms` | `6.1 ms` / `36.4 ms` |
| `4x` Scroll-phase LoAFs / Total LoAFs | `2` / `5` | `13` / `19` | `14` / `20` |
| `4x` CPU TBT (scroll session) | `1,045 ms` (initial cold parse) | `406 ms` | `615 ms` |

**Diagnosis from baseline trace (`perf/baseline.json`):** Worst window (`step 2`, `566..1132 px`, `#about` entering) hit `p95 = 127.4 ms` (`max = 340 ms`, `5` LoAFs) with `247.22 ms` in `UpdateLayoutTree`, `158.79 ms` in `FunctionCall`, and `157.20 ms` in `FireAnimationFrame` across 350 callbacks — driven by Lenis's continuous `gsap.ticker` loop, per-tick `document.documentElement.scrollHeight` reads, 22 individual ScrollTriggers, and `filter: blur(10px)` transitions on full sections at DPR 3.

---

## 2. Before vs After Summary (`perf/baseline.json` vs `perf/after.json`)

| Metric | Baseline (`origin/main`) | After (`perf/smooth-mobile`) | Delta / Budget |
|---|---|---|---|
| **Tier on Mobile (`390x844` touch)** | `null` (full Lenis+GSAP) | `data-perf="lite"` (`Lenis=false`, `ScrollTriggers=0`) | Adaptive gating |
| **Idle rAF callbacks/s** | `334` | **`0`** | `-100%` |
| **`4x` CPU Scroll p50 / p95** | `6.1 ms` / `24.3 ms` | `6.1 ms` / **`6.2 ms`** | **`-74.5%` p95** (budget `<= 20 ms`) |
| **`6x` CPU Scroll p50 / p95 / max** | `6.1 ms` / `36.4 ms` / `236.9 ms` | `6.1 ms` / **`12.1 ms`** / **`91.2 ms`** | **`-66.8%` p95**, **`-61.5%` max** |
| **`4x` Scroll-Phase LoAFs** | `14` | **`2`** | **`-85.7%`** (budget `<= 5`) |
| **`4x` Total Session LoAFs** | `20` | **`7`** | **`-65.0%`** (budget `<= 12`) |
| **`6x` Scroll-Phase LoAFs / Total** | `9` / `20` | **`0`** / **`12`** | **`-100%` scroll LoAFs** |
| **`4x` CPU Scroll-Session TBT** | `615 ms` | **`248 ms`** | **`-59.7%`** (budget `< 300 ms`) |
| **`6x` CPU Scroll-Session TBT** | `1,281 ms` | **`47 ms`** | **`-96.3%`** |
| **CLS (`4x` / `6x`)** | `0` / `0` | `0.0002` / `0.0002` | Pass (`< 0.05`) |
| **Disk JS Total (gz)** | `85,858 B` | **`80,096 B`** | **`-5,762 B` (`-6.7%`)** |
| **Mobile-Loaded JS (gz)** | `82,881 B` | **`26,135 B`** | **`-56,746 B` (`-68.5%`)** |
| **INP `4x`: Open `ProjectModal`** | `329.4 ms` | **`295.6 ms`** | `-33.8 ms` |
| **INP `4x`: `ProjectFilter`** | `429.7 ms` | **`255.0 ms`** | **`-40.7%`** |
| **INP `4x`: `CommandPalette`** | `744.5 ms` | **`526.7 ms`** | **`-29.3%`** |
| **INP `4x`: `Toggle Theme`** | `542.4 ms` | `571.9 ms` | ~parity (View Transition) |
| **INP `4x`: `Switch Language`** | `1,535 ms` | `1,630 ms` | Full MPA nav (`0.1s` noise) |
| **Lighthouse 5-Run Median (Mobile)** | Perf `96`, A11y/BP/SEO `100`, LCP `2,481 ms`, TBT `25 ms` | Perf **`92`**, A11y/BP/SEO **`100`**, LCP **`2,453 ms`**, TBT **`217 ms`** | All gates pass (`Perf >= 85`, `TBT < 300 ms`) |
| **Worst Scroll Window Trace (`4x`)** | `UpdateLayoutTree 247.22 ms`, `FunctionCall 158.79 ms`, `FireAnimationFrame 157.20 ms` | `UpdateLayoutTree 56.12 ms`, `FunctionCall 28.68 ms`, `FireAnimationFrame 24.46 ms` | **`-77%` style**, **`-82%` JS**, **`-84%` rAF** |

---

## 3. Step-by-Step Changes, Measurements & Reverts

| Step | Commit | Change | Key Measured Effect (`4x` / `6x` / JS gz) | Kept / Reverted |
|---|---|---|---|---|
| **3A** | `a418404` | Adaptive `data-perf="full"\|"lite"` in anti-FOUC inline script; gate card spotlight/tilt/`:has()`/magnetic CSS & pointer listeners to `full`; add `lite` CSS reveal rules; fix `.btn-interactive` overriding `[data-magnetic]`. | `4x p95`: `24.3 -> 18.2 ms`; `6x p95`: `36.4 -> 30.4 ms`; `4x TBT`: `615 -> 468 ms` | **Kept** |
| **3B** | `f79a7bc` | Gate Lenis/GSAP imports strictly to `full`; native scroll + IO one-shot reveals in `lite`; cache `scrollHeight` via `ResizeObserver` + `ScrollTrigger.refresh`; memoize header/cue toggles; reference-counted `scrollLockCount` + `modal-scroll-locked` to fix modal boot race. | `4x p95`: `18.2 -> 6.2 ms`; `6x p95`: `30.4 -> 12.1 ms`; `Idle rAF/s`: `334 -> 0`; `mobile JS`: `82.9 -> 32.6 KB gz`; `4x TBT`: `468 -> 207 ms` | **Kept** |
| **3C** | `c94d314` | `ScrollTrigger.config({ ignoreMobileResize: true })`; batch `.stagger-group` reveals via `ScrollTrigger.batch`; `once: true` + kill finished triggers; `will-change` only during animation; `gsap.killTweensOf` on filter change. | Desktop `full` tier keeps identical visuals with fewer live triggers (`ScrollTrigger` teardown on enter) | **Kept** |
| **3D** | `55e03ba` | Remove `filter: blur(6px)` from scrubbed Hero timeline; reduce `full` one-shot reveal blur to `4 px`; fix double `blur(6px)` in `commandPalette.ts`; scope dialog blur to `full`; remove `backdrop-filter` from `.site-header` transition; disable `backdrop-filter` & `.bg-noise` in `lite` with high-opacity surface fallbacks. | `4x max`: `412.9 -> 376.6 ms`; `6x max`: `60.7 -> 54.7 ms`; `INP cmd`: `755.1 -> 563.2 ms` | **Kept** |
| **3E** | `45353d6` | CSS `animation-timeline: scroll()` for `#scroll-progress` (skip JS writes when supported); replace `motion/mini` in `src/lib/lazyMotion.ts` with native WAAPI wrapper. | Disk JS: `86,748 -> 81,891 B`; Mobile JS: `32,787 -> 27,930 B`; `4x TBT`: `246 -> 142 ms`; eliminated dynamic chunk waterfall on filter/modal/palette | **Kept** |
| **3F** | `9b6124f` | Replace `CommandPalette.tsx` Preact island with `src/scripts/commandPaletteLoader.ts`; emit minimal `#project-catalog-data` JSON and pass only `triggerIds` to `ProjectModal` (`props` attr shrank from ~9.8 KB to `232 B`); fix `handleDialogClose` double-fire on ESC (`onCancel` removed + `isOpenRef` guard). | `test:motion` `4x TBT`: `287 -> 165 ms`; 8 eager chunks instead of 9 | **Kept** |
| **3G** | `a2e909d` / `508be66` | Tested `content-visibility: auto` + `contain-intrinsic-size` on below-the-fold sections AND pausing `#hero-scroll-cue` bounce + `.status-dot-pulse` when offscreen. | `content-visibility: auto` caused `scrollHeight` underestimation (`8478` vs `11020`), and after viewport calibration caused a `4x TBT` spike to `374 ms` (`test:motion` `220–358 ms`) from synchronous layout/paint of the 4,328 px `#projects` Bento grid on scroll-in. | **`content-visibility: auto` REVERTED**; offscreen bounce/pulse pause **Kept** (`test:motion TBT` dropped back to `100 ms`) |
| **3H** | `c31fad3` / `508be66` | Move `public/js/{main,motion}.js` to `src/scripts/{main,motion}.ts` (bundled & content-hashed under `/_astro/*.js`); set `Cache-Control: public, max-age=0, must-revalidate` for `/js/(.*)` and `/css/(.*)` in `vercel.json`; update `tests/test-motion-budgets.mjs` critical-JS accounting. | Disk JS: `81,911 -> 79,544–80,096 B`; Mobile JS: `27,950 -> 25,583–26,135 B`; zero stale immutable unhashed JS risk | **Kept** |
| **3H-fix** | `508be66` | Lighthouse diagnostic exposed `310–332 ms` forced Style & Layout from synchronous `getBoundingClientRect()` + `.lite-pending` mutations on 23 elements in `setupLiteChoreography()`. Rewrote `setupLiteChoreography()` using zero-reflow `IntersectionObserver` (`WeakSet` init on first async IO delivery), separated `main/motion` and `smoothMotion/commandPaletteLoader` `<script>` tags, and deferred `lite` reveal init `450 ms` + `requestIdleCallback`. | Lighthouse `TBT`: `341 ms` -> **`217 ms`** (Perf **`87 -> 92`**); `4x scrollLoAF`: `4 -> 2`; `6x scrollLoAF`: **`0`** | **Kept** |

---

## 4. OS `prefers-reduced-motion` Policy Proposal

Currently, `BaseLayout.astro`, `smoothMotion.ts`, `motion.ts`, and `motion.css` honor only opt-in `<html data-motion="reduced">` (`localStorage.motion === 'reduced'`) and pass `respectReducedMotion: false` to Lenis (verified by `tests/test-functional.mjs` under emulated `prefers-reduced-motion: reduce`). This leaves OS reduced-motion users exposed to scrubbed parallax and `blur()` transitions on desktop.

- **Option A (Recommended — Vestibular-Safe Hybrid):** When `localStorage.getItem('motion')` is unset (`auto`), OS `prefers-reduced-motion: reduce` automatically selects `data-perf="lite"` (disabling Lenis smooth scroll, `scrub` parallax, 3D tilt, and `filter: blur()`, while retaining gentle `opacity`-only or minimal fades and allowing explicit `full` opt-in via Command Palette).
- **Option B (Strict WCAG 2.3.3):** When `localStorage.getItem('motion')` is unset, OS `prefers-reduced-motion: reduce` sets `data-motion="reduced"`, disabling all keyframe animations, transitions, and smooth scroll immediately (requires updating `tests/test-functional.mjs` OS-reduce immunity assertions).

---

## 5. Engine Consolidation Options & Measured Trade-offs

| Option | Architecture | Measured / Expected Trade-off | Verdict |
|---|---|---|---|
| **1. Hybrid Tiered + Native WAAPI + CSS `scroll()`** | GSAP+Lenis in `full` (desktop >= 1024 px, fine pointer, no Save-Data); native scroll + IO + CSS transitions in `lite`; native WAAPI for island micro-interactions; CSS `animation-timeline: scroll()` for `#scroll-progress`. | Preserves 100% of desktop visuals (`0%` pixel diff at 1280/1440), cuts mobile JS by **68.5%** (`26.1 KB` gz), cuts disk JS by **6.7%** (`80.1 KB` gz), drops mobile `Idle rAF/s` to `0`, eliminates async `motion/mini` waterfall on interaction. | **Implemented** |
| **2. Pure CSS Scroll-Driven + IO Everywhere** | Remove GSAP + Lenis completely; replace hero scrub & timeline with CSS `animation-timeline: view()` / `scroll()`. | Saves another `~50 KB` disk gz, but Firefox/Safari cross-browser `animation-timeline` parity and Lenis wheel-easing feel on desktop would change noticeably. | Not chosen (risks desktop feel) |
| **3. Keep `motion/mini` alongside GSAP** | Retain `motion` dependency for islands. | Adds `5.05 KB` gz chunk (`mini.*.js`) and async import latency (~40–100 ms) on first filter/modal interaction for zero visual difference over native WAAPI. | Replaced by WAAPI |

---

## 6. Step 3I — Images, Fonts & Desktop Visual Parity Verification

- **Fonts loaded (verified in `perf/after.json`):** `/fonts/geist-latin.woff2` (preloaded) and `/fonts/jetbrains-mono-latin.woff2` only.
- **Images loaded on mobile (verified in `perf/after.json`):** `/images/profile-352.avif` (Hero LCP) and `/images/project-ai-1200.avif` (below-the-fold `YoloDemo`, selected at DPR 3 `100vw`).
- **Fallbacks (`project-ai.jpg` [128,766 B on disk] and `profile.png` [134,892 B on disk]):** Confirmed **never requested** (`projectAiJpgLoaded: false`, `profilePngLoaded: false`).
- **Desktop Visual Parity (`full` tier, `screenshots/before/` vs `screenshots/after/`):**
  - `desktop-1280-fold.png`: `1280x900` vs `1280x900` — **`0.003%` pixel diff**
  - `desktop-1280-full.png`: `1280x6601` vs `1280x6601` — **`0.000%` pixel diff**
  - `desktop-1440-fold.png`: `1440x900` vs `1440x900` — **`0.000%` pixel diff**
  - `desktop-1440-full.png`: `1440x6601` vs `1440x6601` — **`0.000%` pixel diff**

---

## 7. Remaining Architectural Debt

1. **`motion` package in `package.json`:** `src/lib/lazyMotion.ts` no longer imports `motion/mini`, so `motion` is unused in production bundles and can be uninstalled (`npm uninstall motion`) in a cleanup PR.
2. **Untyped/Duplicated Content Sources:** `About`, `Projects`, `Experience`, `Skills`, and `Education` Astro components still inline copy or positional indices rather than rendering purely from `profile.json`, and `projectCatalog.ts` splits metadata across 3 files.
3. **Inline `onclick` Handlers & Strict CSP:** `Hero`, `Contact`, `Navbar`, and `MobileDrawer` still contain inline `onclick` attributes (`copyEmailAddress`, `openDirectEmail`, hash preservation), blocking a strict `script-src` CSP without `'unsafe-inline'`.
4. **DPR 3 `YoloDemo` Image Sizing:** At `390px` DPR 3, `sizes="(max-width: 1024px) 100vw, 800px"` selects `project-ai-1200.avif` (86 KB, decoded to 1200x675), which accounts for the remaining `~562 ms` image decode / paint LoAF in step 4 (`1698..2264 px`). Tuning `sizes` on mobile could cut that decode cost further if desired.

---

## Follow-up (`perf/followup-polish`)

Branched from `main` (`cc8a6c4`). Executes D1, D2, and workstreams W1–W6 on top of the merged `perf/smooth-mobile` baseline (`perf/after.json`).

### Before vs After Summary (`perf/after.json` -> `perf/after-followup.json`)

| Metric | `perf/after.json` (`cc8a6c4`) | Final (`perf/after-followup.json` / `987661d`) | Budget / Target |
| --- | --- | --- | --- |
| **Mobile Lighthouse Perf (5-run median)** | `92` | **`95`** (`[95,95,95,95,95]`; `96` post-W1) | `>= 95` |
| **Lighthouse Mobile TBT** | `217 ms` | **`9 ms`** (`5 ms` post-W1) | `<= 100 ms` |
| **Lighthouse A11y / BP / SEO** | `100 / 100 / 100` | **`100 / 100 / 100`** | `100 / 100 / 100` |
| **Lighthouse CLS / LCP** | `0.0002` / `~2.4s` | **`0.0002`** / `2504 ms` | `< 0.05` |
| **4x CPU Scroll p50 / p95 / Max** | `6.1 / 12.2 / 558.1 ms` | **`6.1 / 6.2 / 327.9 ms`** | `p95 <= 20 ms` |
| **4x CPU Scroll LoAF / TBT** | `2` / `248 ms` | **`2` / `63 ms`** | `<= 5` / `< 300 ms` |
| **6x CPU Scroll p50 / p95 / Max / LoAF** | `6.1 / 10.2 / 48.6 ms` / `0` | **`6.1 / 6.2 / 42.6 ms` / `0`** (`TBT 116 ms`) | Pass |
| **Mobile Loaded JS (gz)** | `26,467 B` | **`27,728 B`** | `<= 28,500 B` |
| **ScrollTriggers / Idle rAF (Mobile)** | `0 / 0` | **`0 / 0`** | `0 / 0` |
| **`project-ai.jpg` Loaded** | `false` | **`false`** | `false` |
| **Desktop Parity (`1280` & `1440`)** | `0.000%–0.003%` | **`0.0024%–0.0034%`** | `<= 0.01%` |

### Workstream Breakdown (Evidence & Decisions)

- **D1 (`b1ce24a`) — Hybrid Reduced Motion + Manual Control:**
  - `BaseLayout.astro` evaluates non-persisted `?perf=full|lite` URL overrides -> `localStorage.perf` (`"auto"` default | `"full"` | `"lite"`). Under `"auto"`, OS `prefers-reduced-motion: reduce` switches `data-perf="lite"` + `data-reduce-auto="true"`, pausing `.status-dot-pulse::after` and `#hero-scroll-cue svg` infinite animations and skipping `document.startViewTransition`. Explicit `"full"` persists over OS reduce. Command Palette adds `Motion: Auto`, `Motion: Full`, and `Motion: Lite`.
- **W1 (`fe673ff`) — Lighthouse Recovery (Perf `92 -> 96` / TBT `217 -> 5 ms` post-W1):**
  - *Root cause from Lighthouse trace:* Eager `syncScrollIndicators(window.scrollY || 0)` in `attachNativeScrollSync()` (`339 ms` task / `687.9 ms` Style & Layout flush) + eager `load -> scheduleMeasure()` in `main.ts` (`61 ms`) + JS `IntersectionObserver` `.lite-pending` setup on initial mobile render.
  - *Kept (W1-a + W1-c):* CSS `@supports (animation-timeline: view())` one-shot reveals (`@keyframes lite-view-reveal` & `lite-timeline-fill`) in `src/styles/motion.css` gating JS `IntersectionObserver` to unsupported browsers; deferred boot nav/scroll layout reads (`attachNativeScrollSync` skips `0`-offset initial flush unless URL hash is set; removed eager `load -> scheduleMeasure()`).
  - *Reverted (W1-b):* Moving `navObserver` to `requestIdleCallback` and shrinking lite boot delay to `150 ms` regressed Lighthouse to `Perf 92` (`TBT 180 ms`) and 4x CPU TBT to `919 ms`; timer stayed at `450 ms` and immediate `navObserver` with `setActive` memoization + desktop-only nav indicator measurement stayed.
- **W2 (`5cf2764`) — Interaction Latency (4x CPU):**
  - Skipped `document.startViewTransition` outside non-reduced `full` tier (`main.ts`), cached `<dialog>` and prebuilt `<button>` DOM in `src/lib/commandPalette.ts` (delegated clicks, `.hidden` filter toggles, differential active styling, single scroll-lock guard, `rAF` focus, skipped WAAPI entrance in `lite`), added `pointerdown`/`touchstart` prefetch (`commandPaletteLoader.ts`), and batched `setActiveTab('overview')` into `handleTrigger` (`ProjectModal.tsx`).
  - *Honest measurement breakdown:* True browser INP (`maxEventObserverMs` via `PerformanceObserver('event')`) is **all `<= 300 ms`** at 4x CPU (`useProjectFilter: 80 ms`, `openProjectModal: 32 ms`, `openCommandPalette: 72 ms`, `toggleTheme: 272 ms`). `measure-scroll.mjs`'s `clickToPaintMs` (`filter 197.2 ms`, `modal 377.8 ms`, `cmd 454.8 ms`, `theme 590.6 ms`) remains unchanged to preserve baseline comparability and adds ~180–270 ms from Puppeteer CDP `page.click` + `waitForFunction` rAF polling + 2-rAF wait; `toggleTheme`'s ~150–200 ms presentation delay is full-DOM `:root` CSS custom-property `UpdateLayoutTree` recalculation across the 11,500 px page at 4x CPU.
  - *Reverted (`speculationrules` A/B):* Adding conservative prefetch `<script type="speculationrules">` for the alternate locale slowed `switchLanguage` on 4x CPU (`1382 ms -> 1749 ms`) and raised LH TBT (`5 -> 20 ms`), so it was reverted.
- **W3 (Measured & Reverted) — `YoloDemo` Decode Cost:**
  - Inspected DPR-3 mobile crops (`screenshots/yolo-before.png` AVIF vs `screenshots/yolo-after.png` WebP).
  - *Reverted experiments:* Changing `sizes` to `"(max-width: 639px) calc(100vw - 36px), ..."` still selected `project-ai-1200.avif` at DPR 3 (`349px * 3 = 1047px > 800w`) with 4x scroll `max = 400.8 ms`; switching `<source>` order to WebP-first loaded `project-ai-1200.webp` (`4x max = 340 ms`, step-4 LoAF `329 ms`), did not cut LoAF below AVIF (`w1c`: `327 ms`), and added a 6x scroll LoAF (`1` vs `0`). Reverted `src/islands/YoloDemo.tsx` to preserve AVIF-first loading.
- **W4 (`78462d4`) — Tier Robustness & Failure Safety:**
  - Added live `computeEffectiveTier()` reconciliation across `matchMedia` (`(min-width: 1024px)`, `(hover: hover) and (pointer: fine)`, `(prefers-reduced-motion: reduce)`), `orientationchange`, and `pageshow` (`persisted` bfcache restore); cleanly destroys Lenis and kills all ScrollTriggers on `full -> lite`; wrapped `IntersectionObserver` across `smoothMotion.ts`, `main.ts`, and `motion.ts` in `try/catch` fail-safes; fixed `ProjectModal` rapid re-open (`openSeq` + timer cancellation); guarded drawer lock state; exposed `scrollLockCount` in `getDebugInfo()`; verified via automated W4 tests in `tests/test-functional.mjs`.
- **W5 (`5fcb8c6`) — Regression Guards:**
  - Added `scripts/test-perf.mjs` (`npm run test:perf`) and `scripts/desktop-parity.mjs` (pure Node `zlib` PNG pixel diff `<= 0.01%`).
- **W6 (`e644d9b`, `987661d`) — Cleanup & Doc Sync:**
  - Confirmed zero remaining imports and ran `npm uninstall motion` (`-4 packages`; `package-lock.json` `268,319 B -> 266,077 B`, `-2,242 B`). Synced `CONTEXT.md`, `docs/ARCHITECTURE.md` (`ADR-006` superseding `ADR-005`), and `docs/AGENT.md`.

### Needs owner visual approval

- **W1 CSS `animation-timeline: view()` (`lite` tier):** Section headings and cards reveal along `entry 0px entry 180px` on Chromium instead of an `IntersectionObserver` threshold fade (captured in `screenshots/mobile-w1-before-{about,projects}.png` vs `screenshots/mobile-w1-after-{about,projects}.png`). Layout and final opacity are unchanged, while sections trigger slightly earlier cleanly as they enter.
- **W2 Mobile `lite` Theme Toggle:** Instant dark/light class swap in `lite` tier instead of `document.startViewTransition` crossfade (desktop `full` tier keeps View Transition).
- **W3 `YoloDemo` Crop Archive:** No format change shipped (AVIF-first kept); DPR-3 reference crops (`screenshots/yolo-before.png` `1200.avif` vs `screenshots/yolo-after.png` `1200.webp`) saved locally if WebP-first is reconsidered later.

---

## Rich tier (`feat/rich-mobile-motion`)

Restores Sibarista-inspired cinematic mobile choreography, one-shot blur-to-sharp entrance focus, scroll-linked parallax/timeline draw, and translucent glass surfaces on touch devices without restoring `3f41beb`'s `334 idle rAF/s` or `p95 = 24.3–36.4 ms` jank.

### Old (`3f41beb`) vs `lite` (`perf/after-followup.json`) vs `rich` (`perf/after-rich.json`)

| Metric | `3f41beb` (`perf/baseline.json`) | `lite` (`perf/after-followup.json`) | **`rich` (`perf/after-rich.json`)** | `rich` Budget |
| --- | --- | --- | --- | --- |
| **Mobile Lighthouse Perf (5-run median)** | `95–96` (non-idle) | `95` (`TBT 9 ms`) | **`95`** (`[95,95,95,94,95]`, `--query ?perf=rich`) | `>= 92` |
| **Lighthouse Mobile TBT** | — | `9 ms` | **`7 ms`** | `<= 150 ms` |
| **Lighthouse A11y / BP / SEO / CLS** | — | `100 / 100 / 100 / 0.0002` | **`100 / 100 / 100 / 0.0002`** | `100 / < 0.05` |
| **4x CPU Scroll p50 / p95 / Max** | `6.1 / 24.3 / 340 ms` | `6.1 / 6.2 / 327.9 ms` | **`6.1 / 6.2 / 455.5 ms`** | `p95 <= 16.7 ms` |
| **6x CPU Scroll p50 / p95 / Max** | `6.1 / 36.4 / 236.9 ms` | `6.1 / 6.2 / 42.6 ms` | **`6.1 / 12.1 / 72.7 ms`** | `p95 <= 25 ms` |
| **4x Scroll LoAF / Total LoAF / TBT** | `totalLoAF 20` / `615 ms` | `2` / `8` / `63 ms` | **`3`** / **`11`** / **`109 ms`** | `<= 5` / `<= 12` / `< 300 ms` |
| **Idle rAF/s / Active ScrollTriggers (Mobile)** | `334 rAF/s` | `0 / 0` | **`0 / 0`** | `0 / 0` |
| **Mobile Loaded JS (gz)** | `82,881 B` | `27,728 B` | **`29,330 B`** (`+5.8%`) | `<= 30,500 B` |
| **4x Interactions (`clickToPaint` / `EventTiming`)** | `429.7/112, 329.4/256, 744.5/96, 542.4/64 ms` | `197.2/80, 377.8/32, 454.8/72, 590.6/272 ms` | **`283.4/88, 437.6/40, 528.3/80, 687.8/376 ms`** | Comparable to `lite` |
| **`project-ai.jpg` Loaded** | `true` (conditional) | `false` | **`false`** | `false` |
| **Desktop Parity (`1280` & `1440`)** | Baseline | `0.0024%–0.0034%` | **`0.0027%–0.0073%`** | `<= 0.01%` |

> **Desktop (`full`) Timing Change Note:** Shared tokens (`docs/MOTION_SPEC.md`) accelerated desktop `full`-tier choreography from `850 ms / 40px / 85 ms stagger / blur(10px)` + `0.85 scrub` to `560 ms / 22px / 55 ms stagger` (compact blur `6px` restricted to non-section / non-hero / non-picture elements) + `0.35 scrub` + `<= 700 ms` Hero entrance. Desktop settled pixels remain unchanged (`<= 0.0073%` diff across `1280/1440`).

### Filmstrip Comparison (`scripts/capture-motion-frames.mjs`, `390x844` DPR 3, `0..1400 ms` @ `100 ms`)
- `3f41beb` (`old`): [screenshots/motion/old/](file:///d:/FOLDER%20KULIAH/Myportfolio/screenshots/motion/old/summary.json)
- `lite` baseline (`current`): [screenshots/motion/current/](file:///d:/FOLDER%20KULIAH/Myportfolio/screenshots/motion/current/summary.json)
- Sibarista reference: [screenshots/motion/reference/](file:///d:/FOLDER%20KULIAH/Myportfolio/screenshots/motion/reference/summary.json)
- **`rich` final**: [screenshots/motion/rich/](file:///d:/FOLDER%20KULIAH/Myportfolio/screenshots/motion/rich/summary.json)
  - Visually inspected `hero-scroll-out`, `about-reveal`, `projects-card-reveal`, and `experience-timeline`: `rich` matches Sibarista/old fast-launch soft-landing `22px + scale(0.985->1)` cadence (`560 ms`, `55 ms` stagger) and gradient glass cards while avoiding `3f41beb`'s heavy whole-section `blur(10px)` freeze (`old` stayed blurry until `t=900ms` at `9.18px`!).

### Restored vs Intentionally Simplified Effects
- **Restored in `rich`:**
  - `560 ms` `cubic-bezier(0.22, 1, 0.36, 1)` one-shot reveals with `22px` travel, `scale(0.985 -> 1)`, and `55 ms` stagger (capped `<= 275 ms`), plus `<= 700 ms` Hero entrance.
  - 3 CSS `animation-timeline` scroll-linked rules in `motion.css` + `setupLiteChoreography()` `IntersectionObserver` reveal/timeline fallback + rAF-throttled `#scroll-progress` fallback when `animation-timeline` is unsupported (GSAP removed in PR-3 / ADR-009; audited in `tests/test-no-timeline.mjs`).
  - Translucent gradient `.surface-glass` cards + specular top edge and translucent gradient fixed bars (`#site-header`, `#bottom-nav`, `#mobile-drawer`).
  - Scroll-active Quality Governor (`scroll` rAF delta + LoAF monitor -> `1` drop blur, `2` drop parallax, `3` `lite` via `sessionStorage`).
- **Intentionally Simplified (Zero Jank):**
  - Native touch momentum scrolling (zero `Lenis` ticker, `0 idle rAF/s`).
  - `filter: blur(4px)` restricted to single compact heading/lead blocks (`max 1` concurrent); large `.card-interactive` cards and `<section>` blocks animate `transform + opacity` only without per-card `will-change` churn.
  - Solid gradient `#site-header.is-scrolled` instead of real `backdrop-filter: blur(10px)`.

### Needs owner decision
1. **Single-bar `#site-header.is-scrolled` `backdrop-filter: blur(10px)` vs Gradient Header:**
   - With `backdrop-filter: blur(10px)` on `#site-header.is-scrolled` (`perf/rich-header-blur.json`), `4x scrollLoAF` hit **`13 > 5`** (`#about` step 2 jumped to `5` LoAFs / **`p95 = 54.5 ms`**). Replacing it with translucent dark/light emerald gradients dropped `#about` step 2 to `2` LoAFs (`p95 = 18.2 ms`), keeping the translucent header look safely inside budget.
2. **Card Blur Scope (`blur(6px)` on cards vs `blur(4px)` on compact headings):**
   - Running `blur(6px)` on full DPR-3 `.card-interactive` cards caused **`scrollLoAF = 11 > 5`** (`p95 = 24.3–36.4 ms` in `#projects`). Restricting `blur` to compact non-card / single-paragraph headings (`blur(4px)`, `max 1` concurrent) dropped `4x scrollLoAF` cleanly to **`3 (<= 5)`** and `p95` to **`6.2 ms`**, while governor `level 1` cleanly drops blur altogether if a weaker device stalls.
3. **Host `prefers-reduced-motion` during local Lighthouse:**
   - Because Windows host Chrome reports `prefers-reduced-motion: reduce`, `auto` resolves to `lite` on `/` locally; `scripts/run-quality-gate.mjs --query ?perf=rich` was added to measure `rich` in Lighthouse (`Perf 95`, `TBT 7 ms`). On a normal Android phone without "Remove animations" enabled, `/` resolves cleanly to `rich` automatically.

---

## Alive motion (`feat/alive-motion`)

Branched from `feat/rich-mobile-motion` (`e9227da`). Replaces flat conservative cuts with Sibarista-inspired Cost Class A–D budgeting (`docs/SIBARISTA_MOTION_MAP.md`), `data-fx="1|2|3"` sub-tiers (`2` default on capable phones), accessible Footer Motion Control (`#footer-motion-control`) + Command Palette FX entries, lazy `src/lib/aliveMotion.ts` + opt-in `?fx-debug=1` `src/lib/fxDebugHud.ts`, monotonic `3 -> 2 -> 1 -> lite` scroll-only Governor, and `.theme-swap-defer` offscreen section deferral during non-VT `toggleTheme` swaps.

### `lite` vs `fx=1` vs `fx=2` (`perf/after-alive.json`) vs `fx=3` (`390x844` DPR 3, 4x/6x CPU)

| Metric | `lite` (`perf/after-followup.json`) | `rich fx=1` (`?perf=rich&fx=1`) | **`rich fx=2` (`perf/after-alive.json`)** | `rich fx=3` (`?perf=rich&fx=3`) | Target / Budget |
| --- | --- | --- | --- | --- | --- |
| **Mobile Lighthouse Perf (5-run median)** | `95` (`TBT 9 ms`) | — | **`94`** (`LCP 2654 ms`, `TBT 13 ms`) | **`94`** (`LCP 2655 ms`, `TBT 6 ms`) | `>= 85`, `TBT < 300 ms` |
| **Lighthouse A11y / BP / SEO / CLS** | `100 / 100 / 100 / 0.0002` | — | **`100 / 100 / 100 / 0.0002`** | **`100 / 100 / 100 / 0.0002`** | `100` / `< 0.05` |
| **4x CPU Scroll p50 / p95 / Max** | `6.1 / 6.2 / 327.9 ms` | `6.1 / 6.2 / 461.4 ms` | **`6.1 / 12.1 / 710.4 ms`** | `6.1 / 12.1 / 892.6 ms` | `p95 <= 16.7 ms` |
| **6x CPU Scroll p50 / p95 / Max / LoAF** | `6.1 / 6.2 / 42.6 ms` / `0` | `6.1 / 12.1 / 66.7 ms` / `2` | **`6.1 / 24.2 / 85.1 ms` / `6`** | `6.1 / 18.3 / 72.9 ms` / `3` | `p95 <= 28 ms` |
| **4x Scroll LoAF / Total LoAF / Post-Load TBT** | `2` / `8` / `63 ms` total | `3` / `9` / `0 ms` (`TBT 0 ms`) | **`4`** / **`12`** / **`38 ms`** | `3` / `10` / `0 ms` | `scrollLoAF <= 8|10` |
| **CLS (4x / 6x Scroll)** | `0 / 0` | `0.0024 / 0` | **`0 / 0`** | `0 / 0` | `< 0.05` |
| **Idle rAF/s / Active ScrollTriggers** | `0 / 0` | `0 / 0` | **`0 / 0`** | `0 / 0` | `0 / 0` |
| **Mobile Loaded JS (gz) / Post-Load Boot** | `27,728 B` / — | `32,353 B` / `+136 ms` | **`32,353 B`** / **`+96 ms`** | `32,353 B` / `+107 ms` | `<= 45,000 B` / `<= 500 ms` |
| **4x INP (`clickToPaint` / `EventTiming` ms)** | `filter 197/80`, `modal 378/32`, `cmd 455/72`, `theme 591/272` | `filter 430/136`, `modal 385/56`, `cmd 540/88`, `theme 181/0` | **`filter 382/144`, `modal 405/56`, `cmd 711/104`, `theme 214/0`** | `filter 373/176`, `modal 459/64`, `cmd 656/88`, `theme 194/0` | `EventTiming <= 300 ms` |
| **Slow-4G + 4x CPU (`metrics.json`)** | — | — | **`FCP 1172 ms`, `LCP 1644 ms`, `CLS 0`, `aliveReady 3504 ms (+356 ms)`, `hiddenJsOff=0`** | — | Visible fast, `CLS < 0.05` |
| **Desktop Parity (`1280` & `1440` fold / `<main>`)** | `0.0024%–0.0034%` | — | **`0.0028%–0.0034%`** (`1280: 0.0034%/0.0031%`, `1440: 0.003%/0.0028%`) | — | `<= 0.01%` |

*(Critical inline/pre-LCP JS in `npm run test:motion`: `8,780 B` gz; `4x TBT`: `169 ms < 320 ms` cap; `project-ai.jpg`: `false`.)*

### GPU Renderer & Measurement Caveat
- **Puppeteer (`measure-scroll.mjs`):** Hardware-backed `ANGLE (AMD, AMD Radeon(TM) 890M Graphics (0x0000150E) Direct3D11 vs_5_0 ps_5_0, D3D11)` with `4x`/`6x` CPU throttling (CPU throttling does not throttle the desktop GPU).
- **Lighthouse (`run-quality-gate.mjs`):** Launches headless Chrome with `--disable-gpu` (SwiftShader software rasterization), which magnifies composite filter and backdrop blur frame times relative to a phone GPU. Use `?fx-debug=1` HUD telemetry on real Android hardware as the tiebreaker for visual blur/glass decisions.

### Reverted & Gated Experiments
- **Dropped in W2 (`e75a148`):** Whole-section `ViewTimeline`, continuous `scroll()` parallax on 1200 px `.ambient-orb-*` layers, marquee `mask-image`, and `::after` blur layers (`4x scrollLoAF` dropped `9 -> 3`).
- **Reverted in Exp 3B:** Real `backdrop-filter: blur(10px)` on mobile `#site-header.is-scrolled` + translucent `#bottom-nav` caused `6x scrollLoAF` to triple (`2 -> 6`) and `toggleTheme` `EventTiming` to fail at `368 ms > 300 ms`; reverted to translucent emerald gradient bars.
- **Gated Opt-In in Exp 3C (`050a656`):** Touch Lenis smoothing (`syncTouch` with auto-canceling `autoRaf: false`) stays gated behind `?fx=3&syncTouch=1` (`0 idle rAF/s`, default OFF) for real-phone owner review.
- **Added in W5 (`.theme-swap-defer`):** Non-VT theme swaps temporarily defer strictly offscreen sections (`content-visibility: hidden` + exact locked border-box height during first swap paint) to cut 4x CPU `UpdateLayoutTree` cost on 881 DOM nodes (`theme EventTiming 336–360 ms -> 0–256 ms`, `CLS = 0`).

### Filmstrips & Evidence Paths
- Sibarista mobile reference (`SplashScreen` dismissed): `screenshots/motion/reference/` (`summary.json`)
- Final `rich fx=2` motion filmstrips (`tier="rich"`, `fx="2"`): `screenshots/motion/alive/` (`summary.json`)
- Slow-4G + 4x CPU loading proof (`FCP 1172 ms`, `LCP 1644 ms`, `CLS 0`): `screenshots/motion/slow4g/metrics.json`

### Needs owner decision
1. **Default `fx=2` vs promoting `fx=3` (card blur) or `?fx=3&syncTouch=1`:** Test the Vercel preview link on your Android phone with and without `?fx=3` and `?fx=3&syncTouch=1` (plus `?fx-debug=1` for live FPS/LoAF). `fx=2` is currently default because it holds lower `4x` max scroll frame (`710 ms` vs `893 ms`), while `fx=3` passes all automated budgets too.
2. **Real `#site-header` `backdrop-filter: blur(10px)`:** Software-rasterized checks penalized it (`6x scrollLoAF` `2 -> 6`, `toggleTheme` `368 ms`), so gradient translucent bars remain active unless real-device GPU feedback justifies a `fx=3`-only override.

---

## Unified Adaptive Motion (`fix/heading-clip` + `feat/adaptive-motion`)

Consolidates desktop and mobile onto a single adaptive `rich` `fx=2` default via `window.__motion` (`ADR-008`), fixes `.fx-heading-mask` descender clipping via `clip-path: inset(...)` + `--ease-decelerate` on `view()`, gates pointer effects & desktop View Transitions by capability, and replaces the 7-button footer bar with a single `role="switch"` (`#motion-reduce-switch`).

### Before (`main` @ `8eff169`) vs After (`feat/adaptive-motion`)

| Metric | `main` Baseline (`8eff169`) | `feat/adaptive-motion` | Budget / Notes |
| --- | --- | --- | --- |
| **Critical JS (`test:motion`)** | `8,780 B` | **`8,692 B`** (`-88 B`) | `<= +5,120 B` (`<= 8,780 B` net goal) |
| **4x-CPU TBT (`test:motion`)** | `104 ms` | **`46 ms`** | `< 320 ms` |
| **Mobile Loaded JS (gz, `fx=2`)** | `32,353 B` | **`31,689 B`** (`-664 B`) | `<= 45,000 B` |
| **Mobile Lighthouse 5-Run Median (`/`)** | `94` (`--query ?perf=rich`, `TBT 13 ms`, `LCP 2654 ms`) | **`93`** (`[94,93,93,94,93]` on `/`, `TBT 0 ms`, `LCP 2707 ms`, `CLS 0.0002`, `100/100/100`) | Hard floor `>= 92`, `TBT <= 150 ms` |
| **Mobile Lighthouse 5-Run Median (`/?perf=rich`)** | `94` | **`93`** (`[93,93,94,93,93]`, `TBT 0 ms`, `LCP 2706 ms`, `CLS 0.0002`, `100/100/100`) | Verifies `rich fx=2` explicitly when host OS has `osReduce=true` |
| **4x CPU Scroll (`fx=2`) p50 / p95 / LoAF / TBT** | `6.1 / 12.1 ms` / `4` / `38 ms` (165Hz host) | **`16.6 / 17.8 ms` / `3` / `0 ms`** (60Hz host) | 60Hz `about:blank` baseline = `p50 16.5 ms / p95 17.5 ms` (`<= 18.2 ms` VSync cap) |
| **6x CPU Scroll (`fx=2`) p50 / p95 / LoAF** | `6.1 / 24.2 ms` / `6` | **`10.4 / 20.1 ms` / `4`** | `p95 <= 28 ms` |
| **4x INP `EventTiming` (Mobile `fx=2`)** | `modal 56, filter 144, cmd 104, theme 0` | **`modal 64, filter 104, cmd 120, theme 176 ms`** | All `<= 300 ms` |
| **4x INP `EventTiming` (Desktop `rich` VT `toggleTheme`)** | N/A (instant swap outside `full`) | **`72 / 88 / 104 ms`** (3 toggles, `proc <= 2 ms`) | `<= 300 ms` |
| **Desktop Parity (`?perf=full` vs `screenshots/before/`)** | `0.0028%–0.0034%` | **`0.0021%–0.0027%`** | `<= 0.01%` |

*(Note on historical Lighthouse medians: `96` in `perf/followup-polish` was on `lite`, `94` in `feat/alive-motion` had `LCP 2654 ms / TBT 13 ms`, and `93` here has `LCP 2706–2707 ms / TBT 0 ms` with `100/100/100` A11y/BP/SEO.)*

### Verification & Visual Approval Paths
- Heading clip regression (168 matrix cases + `g j p q y` descender probe): `tests/test-heading-clip.mjs` + `screenshots/heading-clip/{contact,descender}-{390,1280}-fx2.png`
- Unified tier matrix (14 cases + live `matchMedia`): `tests/test-motion-matrix.mjs`
- Desktop visual comparison (`?perf=full` vs adaptive `rich`): `screenshots/after-adaptive/desktop-{1280,1440}-{fold,full}-{full,rich}.png`

---

## PR-3: Remove GSAP, Lenis, `full` Tier & `fx=3` (`chore/remove-full-tier`, ADR-009)

Removes unused `gsap@3.15.1`, `lenis@1.3.30`, `data-perf="full"`, `fx=3`, and `?syncTouch=1` while fixing `rich`-tier `setupLiteChoreography()` fallback when CSS `animation-timeline: view()` is unsupported (`tests/test-no-timeline.mjs` RED -> GREEN). Measured on matching 165Hz host (`about:blank` rAF `p50=6.1 ms`):

| Metric | `main` Baseline (`60b6556`) | Post-PR-3 (`chore/remove-full-tier`) | Delta / Budget |
| --- | --- | --- | --- |
| **Critical JS (`test:motion`)** | `8,692 B` | **`6,970 B`** | **`-1,722 B`** (`+2,506 / +5,120 B`) |
| **Deferred JS Page-Total (`test:motion`)** | `77,562 B` | **`26,027 B`** | **`-51,535 B`** (`+6,242 / +8,192 B` vs `aa90c9b`) |
| **Disk JS Total (`measure-scroll`)** | `86,254 B` | **`32,997 B`** | **`-53,257 B`** |
| **Mobile Loaded JS (`measure-scroll`)** | `31,689 B` | **`29,416 B`** | **`-2,273 B`** (`<= 45,000 B`) |
| **Inline CSS (`test:motion`)** | `15,672 B` | **`15,414 B`** | **`-258 B`** |
| **Mobile Lighthouse 5-Run Median (`/?perf=rich`)** | `94` (`LCP 2,656 ms`, `TBT 9 ms`, `CLS 0.0002`) | **`94`** (`[94,94,94,94,94]`, `LCP 2,633 ms`, `TBT 11 ms`, `CLS 0.0002`, `100/100/100`) | Floor `>= 92`, `0` errors |
| **4x CPU Scroll p50 / p95 / scrollLoAF / TBT** | `6.1 / 6.2 ms` / `4` / `156 ms` | **`6.1 / 6.2 ms`** / **`2`** / **`99 ms`** | `p95 <= 16.7 ms`, `scrollLoAF <= 8` |
| **6x CPU Scroll p50 / p95 / scrollLoAF** | `6.1 / 12.2 ms` / `3` | **`6.1 / 12.2 ms`** / **`2`** | `p95 <= 28 ms` |
| **4x INP `EventTiming` (ms)** | `modal 48, filter 192, cmd 96, theme 168` | **`modal 56, filter 104, cmd 176, theme 0`** | All `<= 300 ms` |
| **Desktop Parity (`1280` & `1440`, frozen infinite anims)** | Baseline (`screenshots/baseline-before-pr3/`) | **`0% / 0% / 0% / 0%`** | `<= 0.01%` |
| **`scrollBehavior` (`390` & `1280`)** | `auto` / `auto` | **`auto` / `auto`** | Unchanged |

---

## PR-4A: Fix LightningCSS `animation-timeline` Shorthand Folding (`fix/scroll-timeline-minify`, ADR-010)

> **Historical Metric Correction (`cc8a6c4` .. `14682dd`):** Earlier `rich` and `lite` scroll benchmarks (from `cc8a6c4` onward under `lightningcss@1.33.0`) were unknowingly measured while Chrome dropped 7 `linear` `animation-timeline` rules (`#hero [data-hero-text]`, `#hero [data-hero-portrait]`, `#experience .timeline-progress-fill`, `#projects [data-parallax-media]`, `#scroll-progress`, and `lite` `.scroll-reveal`/`.timeline-progress-fill`). PR-4A restores all of them cleanly and re-benchmarks on matching 165Hz host (`about:blank` rAF `p50=6.1 ms`, baseline `p95=6.2 ms`, after `p95=6.3 ms`).

| Metric | Baseline `main` (`14682dd`) | Post-PR-4A (`fix/scroll-timeline-minify`) | Delta / Budget |
| --- | --- | --- | --- |
| **Inline CSS (`test:motion`)** | `15,414 B` | **`15,478 B`** (`4.3.3` align: `15,441 B`, longhands: `+37 B`) | `+4,712 / +8,192 B` vs `aa90c9b` |
| **Critical / Deferred JS (`test:motion`)** | `6,970 B` / `26,027 B` | **`6,970 B` / `26,027 B`** | Unchanged |
| **Mobile Loaded JS (`measure-scroll`)** | `29,416 B` | **`29,416 B`** | `<= 45,000 B` |
| **4x CPU Scroll p50 / p95 / scrollLoAF / TBT** | `6.1 / 12.1 ms` / `6` / `96 ms` | **`6.1 / 6.2 ms`** / **`5`** / **`174 ms`** | `p95 <= 16.7 ms`, `scrollLoAF <= 8` |
| **6x CPU Scroll p50 / p95 / scrollLoAF** | `12.0 / 24.2 ms` / `3` | **`6.1 / 18.1 ms`** / **`2`** | `p95 <= 28 ms` |
| **Mobile Lighthouse 5-Run Median (`/?perf=rich`)** | `94` (`LCP 2,632 ms`, `TBT 6 ms`, `CLS 0.0002`) | **`94`** (`[94,94,94,94,94]`, `LCP 2,632 ms`, `TBT 12 ms`, `CLS 0.0002`, `100/100/100`) | Hard floor `>= 92`, target `>= 94`, `TBT <= 150 ms` |
| **Desktop Fold Parity (`1280` / `1440`, `scrollY=0`)** | Baseline (`screenshots/baseline-before-pr4a/`) | **`1.1494%` / `1.0215%`** (A1 only: `0.0000%`; compositor AA at `dpr=1`, `0.00px` geometry shift) | `full`: `0.1141%` / `0.1014%` (visual activation); threshold `<= 0.01%` kept |

---

## PR-4B: Security, Visibility & Quality Gates (`chore/security-quality`, ADR-011)

Replaces 11 inline `onclick=` handlers with delegated `[data-action]` handling (`main.ts`), enforces runtime `public: boolean` filtering (`src/data/visibility.ts`), ships strict hash-pinned HTTP `Content-Security-Policy` + `Permissions-Policy` in `vercel.json` (`tests/test-csp.mjs`), and adds `npm run check`, `npm run lint`, cross-platform `CHROME_PATH` resolution, and `.github/workflows/ci.yml`. Measured on matching 165Hz host (`about:blank` rAF `p50=6.1 ms, p95=6.4 ms`):

| Metric | `main` Baseline (`14682dd`) | Post-PR-4B (`chore/security-quality`) | Delta / Budget |
| --- | --- | --- | --- |
| **Critical JS (`test:motion`)** | `6,970 B` | **`7,145 B`** | **`+175 B`** (`<= 7,270 B` PR-4B cap) |
| **Deferred JS Page-Total (`test:motion`)** | `26,027 B` | **`26,023 B`** | **`-4 B`** |
| **Inline CSS (`test:motion`)** | `15,414 B` | **`15,421 B`** | **`+7 B`** |
| **Mobile Loaded JS (`test:perf`)** | `29,416 B` | **`29,587 B`** | **`+171 B`** (`<= 45,000 B`) |
| **Mobile Lighthouse 5-Run Median (`/?perf=rich`)** | `94` (`LCP 2,632 ms`, `TBT 6 ms`, `CLS 0.0002`, `100/100/100`) | **`94`** (`[94,94,94,94,94]`, `LCP 2,631 ms`, `TBT 9 ms`, `CLS 0.0002`, `100/100/100`) | Floor `>= 92`, `0` errors |
| **Desktop Parity (`1280` & `1440`, frozen infinite anims)** | `0% / 0% / 0% / 0%` | **`0% / 0% / 0% / 0%`** | `<= 0.01%` |
| **Mobile 390px Parity (`fold` & `full`, frozen infinite anims)** | Baseline (`screenshots/baseline-before-pr4b/`) | **`0.0036%` fold / `0%` full** | `<= 0.01%` |
| **`test:perf` (`4x` / `6x` CPU)** | `6.1/12.1 ms` `scrollLoAF=6`, `12/24.2 ms` `scrollLoAF=3` | **`6.1/6.2 ms` `scrollLoAF=4`**, **`6.1/12.2 ms` `scrollLoAF=1`**, `alive=+93 ms` | `p95 <= 16.7 / 28 ms`, `scrollLoAF <= 8` |
| **CSP / Quality Gates** | *No CSP, no `.astro` check/lint* | **`4` SHA-256 hashes, `0` violations; `check` 0 err; `lint` 0 err / 47 warn** | Zero violations |
