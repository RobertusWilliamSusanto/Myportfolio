# MOTION_SPEC.md — Shared Motion Tokens, Reference Analysis & Adaptive `rich` Tier

## 1. Visual Diff: `origin/main@3f41beb` vs `HEAD` (`lite`) on Mobile (`390x844`, DPR 3)

Measured via `scripts/capture-motion-frames.mjs` across 15 frames (`0..1400 ms` at `100 ms` slices) into `screenshots/motion/old/` (`3f41beb`) and `screenshots/motion/current/` (`lite`).

| Effect / Surface | `3f41beb` (GSAP + Lenis, Pre-Perf) | `HEAD` (`lite` Tier) | Why Mobile Felt Flat |
| --- | --- | --- | --- |
| **Hero Entrance** | Word slide `y: 105% -> 0` (`650 ms`, stagger `80 ms`), `.hero-settle` `500 ms`, mobile mono fade `600 ms + 500 ms` (`1100 ms` total) | Identical CSS keyframes (hero mobile mono takes `1100 ms`) | Slow initial tail on mobile (>1 s); crisp opening |
| **Hero Scroll-Out** (`[data-hero-text]`, `[data-hero-portrait]`) | Desktop-only (`isDesktopPointer`); `none` on touch (`y: -52/-92`, `scale: 0.96`, `opacity: 0.22`, `blur(6px)` `scrub: 0.85` on desktop) | `none` | Static scroll away on mobile; desktop scrub laggy at `0.85` |
| **Section & Card Reveals** (`.scroll-reveal`) | GSAP `ScrollTrigger`: `y: 40px -> 0`, `scale: 0.98 -> 1`, `blur(10px) -> 0`, `opacity: 0 -> 1`, `850 ms power3.out`, `85 ms` stagger (applied even to full `<section>` blocks) | CSS `animation-timeline: view()`: `y: 14px -> 0`, linear `opacity: 0 -> 1` over `entry 0..180px`, `0` blur, `0` stagger | Lost depth (`blur`, `scale`, eased settle) & staggered rhythm |
| **Flagship Media Parallax** (`[data-parallax-media]`) | Desktop-only GSAP `yPercent: -5 -> +5` (`scrub: true`) | `none` | No depth motion scrolling past the YOLO interactive preview |
| **Experience Timeline Fill** (`.timeline-progress-fill`) | GSAP `scrub: 0.5`: `scaleY(0 -> 1)` smoothly tied to `#experience .stagger-group` (`top 76% .. bottom 68%`) | CSS `view()` `entry 0..320px` (fills almost at entry edge) | Finished filling too early before reading timeline cards |
| **Glass & Surfaces** (`.surface-glass`, `#site-header`, `#bottom-nav`, `#mobile-drawer`) | Real `backdrop-filter: blur(12px)` on cards and `blur(14px..24px)` on fixed bars + SVG `.bg-noise` | Solid high-opacity colors (`rgba(..., 0.94..0.96)`), `backdrop-filter: none`, `.bg-noise` hidden | Solid fill lost translucent specular glass depth |
| **Dialogs** (`dialog.project-dialog`) | `opacity`, `scale(0.98->1)`, `translateY(8px->0)`, `blur(6px->0)` | `opacity`, `scale(0.98->1)`, `translateY(8px->0)` (no blur) | Acceptable, subtly sharper |
| **Scroll Engine & Runtime** | Continuous Lenis + `gsap.ticker` (`334 idle rAF/s`), per-tick `scrollHeight` read, `4x p95 up to 127 ms` (`#about`) | Native scroll + CSS `view()`/`scroll()`, `0 idle rAF/s`, `4x p95 6.2 ms` | Fast & light, but stripped cinematic mobile motion |

---

## 2. Reference Benchmark (`https://sibarista-disbudpar.vercel.app`)

Inspected from `screenshots/motion/reference/` and local Sibarista source (`D:\FOLDER KULIAH\Sibarista-Disbudpar\sibarista-web\components\{HeroCarousel,LandingClientWrapper}.tsx`):

- **Primary Curve (`EASING_APPLE`)**: `cubic-bezier(0.16, 1, 0.3, 1)` (fast immediate launch with long, soft deceleration tail — CSS equivalent `cubic-bezier(0.22, 1, 0.36, 1)` used across our tokens).
- **Hero Entrance Choreography**: `duration: 0.45–0.55 s`, `staggerChildren: 0.06` (`60 ms`), `y: 15–20 px -> 0`, `scale: 0.95 -> 1`, light one-shot `filter: blur(4px) -> 0` on small text/CTA items.
- **Section Scroll Reveals**: `opacity: 0 -> 1`, `y: 50 -> 0`, `blur(6px) -> 0`, `duration: 0.8 s`.
- **Scroll Scrub Smoothing**: Spring smoothing (`stiffness: 55, damping: 22, mass: 0.4`) on hero parallax.
- **Takeaway for Mobile Execution**: Replicate Sibarista's quick-launch / soft-landing curve, tight `55 ms` stagger, `20–24 px` travel, `scale(0.985 -> 1)`, and subtle `6 px` focus settle **without** React/Framer Motion, continuous `rAF` springs, or scrolling blur filters (`blur` stays strictly one-shot on small/medium elements only).

---

## 3. Shared Motion Design Tokens (`full` + `rich`)

Defined in `src/styles/global.css` (`:root`) and shared by both desktop `full` and mobile `rich`:

| Token | Value | Purpose |
| --- | --- | --- |
| `--motion-ease-cinematic` | `cubic-bezier(0.22, 1, 0.36, 1)` | Fast launch, soft landing curve (`--ease-standard`) |
| `--motion-reveal-duration` | `560ms` | One-shot scroll reveal duration (`520–600 ms` target) |
| `--motion-reveal-y` | `22px` | Vertical entrance travel (`20–24 px` target) |
| `--motion-reveal-scale` | `0.985` | Subtle micro-scale depth during reveal (`0.985 -> 1`) |
| `--motion-reveal-blur` | `6px` | Focus-settle radius on small/medium elements **only** |
| `--motion-stagger` | `55ms` | Stagger step (`50–60 ms`), capped at max 5 items (`275 ms`) |
| `--motion-hero-duration` | `480ms` | Hero word/settle animation duration (total hero entrance `<= 700 ms`) |
| `--motion-scrub` | `0.35` | Tight scrub smoothing (`full` desktop GSAP scrub down from `0.85`) |

> **Explicit Desktop Timing Change (`full` tier):** Applying the shared tokens speeds up desktop `full` reveals from `850 ms / 40px / 85 ms stagger / blur(10px)` to `560 ms / 22px / 55 ms stagger / blur(6px)` (small/medium elements only, no blur on full `<section>` or `[data-domain="ai"]`), tightens desktop hero & timeline GSAP scrub from `0.85 / 0.5` to `0.35`, and trims Hero entrance total duration from `~850–1100 ms` to `<= 700 ms`. Final settled desktop pixels remain identical (`desktop-parity.mjs <= 0.01%`).

---

## 4. Three-Tier Adaptive Architecture (`full` | `rich` | `lite`)

Evaluated pre-paint in `src/layouts/BaseLayout.astro` and mirrored by `computeEffectiveTier()` in `src/scripts/smoothMotion.ts`:

1. **`?perf=full|rich|lite`** URL param (QA override, non-persisted in `localStorage`).
2. **`localStorage.perf`** = `'auto'` (default) | `'full'` | `'rich'` | `'lite'`.
3. **In `'auto'` mode:**
   - OS `prefers-reduced-motion: reduce` -> **`lite`** + `data-reduce-auto="true"` (pauses infinite dot pulse / scroll cue, skips View Transition).
   - `(hover: hover) and (pointer: fine)` && `innerWidth >= 1024` && `!navigator.connection?.saveData` -> **`full`** (desktop Lenis + GSAP ScrollTrigger + pointer spotlight/tilt/magnetic + View Transitions).
   - `navigator.connection?.saveData === true` OR `(navigator.deviceMemory && navigator.deviceMemory <= 2)` -> **`lite`** (minimal motion, native scroll, CSS `view()` reveals).
   - Otherwise (all capable phones & tablets) -> **`rich`**.
4. **Persisted Governor Downgrade (`sessionStorage.perf_gov_level`):** In `'auto'` mode when computed tier is `'rich'`, restores governor level `1` (`data-rich-noblur="1"`), `2` (`data-rich-noblur="1"` + `data-rich-noparallax="1"`), or `3` (`data-perf="lite"`).

### Rules Enforced in `rich`
- **Zero idle rAF:** `0` persistent `gsap.ticker` or `Lenis` loops (`idle rAF/s = 0`). Touch uses native momentum scrolling cleanly (`Lenis syncTouch` behind optional `?syncTouch=1` flag, default OFF).
- **Scroll-linked effects (max 3 concurrent):** Driven by CSS `@supports (animation-timeline: view()/scroll())` + `animation-range` using `transform` & `opacity` only (`0` blur while scrubbing):
  1. Hero scroll-out (`[data-hero-text]` + `[data-hero-portrait]`, starting at `24px` scroll offset so `t=0` LCP stays untouched);
  2. Experience timeline vertical draw (`.timeline-progress-fill` scrubbed across `#experience .stagger-group`);
  3. Flagship media vertical parallax (`[data-parallax-media]`).
  *(Fallback: if `!CSS.supports('animation-timeline: view()')`, lazy-load GSAP ScrollTrigger only — no Lenis — with `scrub: 0.35`, `ignoreMobileResize: true`.)*
- **One-shot compositor reveals + concurrency cap:** Single `IntersectionObserver` (`try/catch` fail-safe -> `teardownRichObserver()`), using `entry.boundingClientRect.top` (`WeakSet`, zero forced layout loops). Blur (`6px -> 0`) is strictly restricted to small/medium elements (`.scroll-reveal:not(section):not([data-domain="ai"])` without `<picture>`), capped at **max 4 concurrent blurring elements** in viewport (`activeBlurCount < 4`), with `will-change` added only during animation and cleared (`filter: none; will-change: auto`) on `animationend`.
- **Glass depth:** Rich translucent emerald gradients + top specular edge on `.surface-glass`, `#bottom-nav`, and `#mobile-drawer` (`0` per-card `backdrop-filter`). Single fixed top `#site-header.is-scrolled` tests `backdrop-filter: blur(10px)` against the `4x p95 <= 16.7 ms` budget and is kept only if budgets hold.
- **Scroll-Active Quality Governor:** Attaches passive `scroll` listener starting rAF delta sampling and stops `150 ms` after scrolling ceases (`0` idle rAF). Combines frame deltas with `PerformanceObserver('long-animation-frame')`. If `> 20%` of frames exceed `24 ms` (or `>= 3` scroll LoAFs `> 100 ms`), downgrades stepwise (`1` drop reveal blur -> `2` drop scroll parallax -> `3` fall back to `lite`) and stores decision in `sessionStorage` to prevent flapping.

---

## 5. Budgets (`rich` Tier, `390x844` DPR 3)
- Scroll `4x` CPU `p95 <= 16.7 ms`, `6x` CPU `p95 <= 25 ms`, scroll LoAF count `<= 5`.
- `idle rAF/s = 0`; mobile loaded JS gz `<= 30,500 B` (`27,728 B` `lite` baseline `+10%`).
- 5-run Mobile Lighthouse median: `Perf >= 92`, `TBT <= 150 ms`, `CLS <= 0.05`, `A11y/BP/SEO = 100`.
- 4x interaction latency (`modal`, `filter`, `theme`, `cmd`): not worse than `lite` (`perf/after-followup.json`).
