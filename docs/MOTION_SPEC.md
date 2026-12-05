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
| `--motion-ease-spring` | `linear(...)` (under `@supports`) / `--motion-ease-cinematic` fallback | Hero/title spring physics curve (`240/18/0.8`) |
| `--motion-ease-spring-card` | `linear(...)` (under `@supports`) / `--motion-ease-cinematic` fallback | Card/tactile spring curve (`260/26/0.8`) |
| `--motion-reveal-duration` | `560ms` | One-shot scroll reveal duration (`520–600 ms` target) |
| `--motion-reveal-y` | `22px` | Vertical entrance travel (`20–24 px` target) |
| `--motion-reveal-scale` | `0.985` | Subtle micro-scale depth during reveal (`0.985 -> 1`) |
| `--motion-reveal-blur` | `6px` | Focus-settle radius on Class B compact targets **only** |
| `--motion-stagger` | `55ms` | Stagger step (`50–60 ms`), capped at max 5 items (`275 ms`) |
| `--motion-hero-duration` | `480ms` | Hero word/settle animation duration (total hero entrance `<= 700 ms`) |
| `--motion-scrub` | `0.35` | Tight scrub smoothing (`full` desktop GSAP scrub down from `0.85`) |

> **Explicit Desktop Timing Note (`full` tier):** Desktop `full`-tier `<header>`/`<main>` settled visuals match `screenshots/before/` (`desktop-parity.mjs <= 0.0034%`), while shared tokens use `560 ms / 22px / 55 ms stagger` + `0.35 scrub`.

---

## 4. Cost-Class Budgeting & `data-fx` Sub-Tiers (`full` | `rich` [fx=1|2|3] | `lite`)

Evaluated pre-paint in `src/layouts/BaseLayout.astro` (`localStorage.perf`, `localStorage.fx`, `?perf=full|rich|lite`, `?fx=1|2|3`, `?syncTouch=1`) and reconciled by `computeEffectiveTier()` in `src/scripts/smoothMotion.ts`:

1. **Cost Classes (`docs/SIBARISTA_MOTION_MAP.md`):**
   - **Class A (Free / Compositor CSS):** `hero-word-inner` spring slide, `hero-settle`, hero portrait aura Ken Burns (`hero-portrait-aura`), 8 CSS hero particles (`.hero-particle`), heading mask clip (`fx-heading-mask`), kicker underline draw (`fx-kicker-line`), alternating X+Y card CSS `view()` reveals, `:active` tactile feedback, CV-verified skill marquee (`.skill-marquee`, `display: none` outside `rich fx=2|3`).
   - **Class B (Area-Capped One-Shot Filter Blur):** `.fx-blur-target` (`fx=2|3`) and small `.card-interactive` cards without `picture, input, [data-parallax-media]` (`fx=3` only). Enforced by `src/lib/aliveMotion.ts` with single-element area cap (`<= 24%` viewport) and cumulative active blur area cap (`<= 25%` viewport), releasing `will-change` on `animationend`.
   - **Class C (Scrubbed Transform/Opacity):** Hero scroll-out (`[data-hero-text]`, `[data-hero-portrait]`), Experience timeline draw (`.timeline-progress-fill`), flagship vertical parallax (`[data-parallax-media]`) via CSS `animation-timeline: view()/scroll()` (`0` blur during scrub; JS fallback only where unsupported).
   - **Class D (Heavy / Reverted or Gated):** Continuous `scroll()` on 1200 px `.ambient-orb-*` layers, whole-section `ViewTimeline`, marquee `mask-image`, blur `::after` shadows (all dropped), full-bar `backdrop-filter: blur(10px)` on mobile `#site-header.is-scrolled` (reverted after regression), and Lenis touch smoothing (strictly gated behind opt-in `?fx=3&syncTouch=1`, default OFF).
2. **`data-fx` Levels in `rich` (post-load lazy `src/lib/aliveMotion.ts` booted `50 ms` after `load`):**
   - **`fx=1` (Crisp):** Class A transforms + Class C CSS scroll timelines, zero child blur, zero marquee/particles (`4x p95 = 6.2 ms`).
   - **`fx=2` (Balanced Alive Default):** Auto-selected on capable mobile devices (`hardwareConcurrency >= 6 || deviceMemory >= 4` without `Save-Data`). Adds `linear()` springs, 8 CSS hero particles, Ken Burns portrait aura, heading masks, kicker underline draws, alternating X+Y card reveals, one-shot media reveal + LQIP fade, CV-verified skill marquee, and Class B child blur on `.fx-blur-target` (`<= 25%` viewport).
   - **`fx=3` (Max Rich + Opt-in Touch):** Expands Class B child blur to compact `.card-interactive` cards; accepts `?syncTouch=1` for on-demand-rAF Lenis `syncTouch` (auto-cancels rAF at rest -> `0 idle rAF/s`).
3. **Monotonic Scroll-Only Governor (`3 -> 2 -> 1 -> lite`):** Samples rAF deltas + scroll-window LoAFs strictly while scrolling (`stops 150 ms after scroll idle`), stepping down `sessionStorage.perf_gov_fx` (`3 -> 2 -> 1 -> lite`) without flapping across reloads.
4. **Visible Footer Motion Control & Non-VT `toggleTheme` Defer:** `#footer-motion-control` (`src/components/Footer.astro`) + Command Palette (`Motion` + `FX 1/2/3`) expose mode switching even when OS reduced motion is active; non-VT theme swaps temporarily apply `.theme-swap-defer` (`content-visibility: hidden` + locked section height) to offscreen sections before paint so `UpdateLayoutTree` stays `<= 213 ms` with `0 CLS`.

---

## 5. Budgets (`rich` Tier, `390x844` DPR 3)
- `aliveMotion.ts` loads only after `load` (`aliveAfterLoadMs <= 500 ms`, zero JS `opacity: 0`).
- Scroll `4x` CPU `p95 <= 16.7 ms`, `6x` CPU `p95 <= 28 ms`, `4x` scroll LoAF `<= 8 (fx=2)` / `<= 10 (fx=3)`, `CLS < 0.05`.
- `idle rAF/s = 0`, `ScrollTriggers = 0`; mobile loaded JS gz `<= 45,000 B` (pre-LCP critical JS `<= 8,780 B`).
- 5-run Mobile Lighthouse median: `Perf >= 85` (achieved `94`), `TBT < 300 ms` (achieved `6–13 ms`), `CLS < 0.05` (`0.0002`), `A11y/BP/SEO = 100`.
- 4x interaction `EventTiming` (`openProjectModal`, `useProjectFilter`, `openCommandPalette`, `toggleTheme`): `<= 300 ms`.
- Lazy `?fx-debug=1` HUD (`src/lib/fxDebugHud.ts`) must **not** load in production or standard runs without the flag.
