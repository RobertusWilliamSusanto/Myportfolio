# Mobile & Tablet Layout Audit and Verification Report

**Branch:** `fix/mobile-layout` (branched from `feat/editorial-polish-v3` `108d9d9`, rebased cleanly onto `main` `d09a00c` with 0 conflicts; never pushed to `main`)
**Scope:** CSS, Astro markup, and Tailwind utility classes for viewports `< 1024px` (`lg`). Desktop (`>= 1024px`), JavaScript behavior, animation engines, data files, and i18n strings stayed untouched.

---

## 1. Pre-Edit Defect Audit (STEP 1)

| Section | Viewport | Symptom | Root Cause (`file:line`) | Fix Applied |
|---|---|---|---|---|
| Navbar | `360px–430px`, `768px` | Header horizontal padding (`8px` at `<640px`, `16px` at `640px`) mismatched page content (`16px` / `40px`). Four heavy bordered `44x44` boxes crowded the logo with uneven gaps (`8.5px`, `30.6px`, `5px`, `4px`). | `src/components/Navbar.astro:25,29,46,53,62,105`, `src/components/ThemeToggle.astro:3` | Applied `px-[var(--page-gutter)]`, scaled logo via `text-[clamp(11px,3.1vw,15px)] lg:text-base`, removed bulky box borders on `< sm` while preserving `44x44` hit targets, and hid redundant `ID \|` on `< sm`. |
| Hero | `360px–768px` | Portrait was left-aligned (`centerDelta` `144px–398px`), used `aspect-square` below `640px` instead of `4:5`, CTAs had uneven widths (`147px` vs `121.8px`), email chip was `269.2px` (narrower than `328px` container), and `figcaption` left-aligned without matching portrait. | `src/components/Hero.astro:27,70,73,84,96,107,113-117,137` | Switched to `px-[var(--page-gutter)]`, `pb-24` BottomNav clearance on `< lg`, 2-col equal CTAs + `col-span-2` full-width email chip (`clamp` font), centered `max-w-[min(72vw,320px)]` portrait (`aspect-[4/5]`), and centered `figcaption`. |
| About | `360px–768px` | Excess vertical padding (`py-20`) and missing `min-w-0` / word-break safety on narrow grid children and email text. | `src/components/About.astro:26-45,50,72` | Switched to `px-[var(--page-gutter)] py-14 lg:py-20`, added `min-w-0` on grid columns, `break-words` on location pill, and `break-all sm:break-normal` on email. |
| Projects (+ Filter, Strips, Demos) | `360px–768px` | Flagship YOLO badges wrapped into 2-line rectangles (`>90% EVALUATION`, `AI / COMPUTER VISION`), `FLAGSHIP` wrapped below, Card 4 action row lacked `flex-wrap`, Card 6 header wrapped awkwardly at `768px`, and YoloDemo badges crowded at `360px`. | `src/components/Projects.astro:40,58-70,104-339`, `ArchitectureStrip.astro:14`, `YoloDemo.tsx:87,114,142`, `CipherPreview.tsx:51,84`, `ProjectFilter.tsx:219` | Applied `px-[var(--page-gutter)] py-14 lg:py-20`, `min-w-0`, `flex-wrap` headers/footers, single-line `whitespace-nowrap` badges (preserving `font-mono text-[11px]` selector), `max-w-full break-words` on `.arch-node`, and compact `< lg` YoloDemo/filter chips. |
| Experience | `360px–430px` | Timeline gutter (`20px`) plus `p-6` card padding compressed mobile text column width (`232px` at `360px`). | `src/components/Experience.astro:19,34-125`, `src/styles/global.css` | Applied `px-[var(--page-gutter)] py-14 lg:py-20`, `gap-3.5 sm:gap-5 lg:gap-6`, `min-w-0`, and `@media (max-width: 639.98px) { #experience .exp-card { padding: 1.125rem; } }` while keeping `p-6 rounded-xl` in markup for parity tests. |
| Skills | `360px–768px` | Section padding mismatched gutter token and cards lacked `min-w-0`. | `src/components/Skills.astro:14,24-118` | Applied `px-[var(--page-gutter)] py-14 lg:py-20`, `min-w-0`, and `p-5 lg:p-6`. |
| Education | `360px–430px` | `LOKASI KAMPUS` wrapped onto 2 lines beside `Semarang, Jawa Tengah, Indonesia` inside the location pill. | `src/components/Education.astro:23,33,47-54,75` | Applied `px-[var(--page-gutter)] py-14 lg:py-20`, stacked location bar (`flex-col sm:flex-row`) below `640px`, added `flex-wrap` on status bar, and preserved `lg:col-span-2`. |
| Contact | `360px–768px` | Card `p-8` + button `px-6` left `192px` for text at `360px`, forcing `Salin` above the email and nearly clipping button edges. | `src/components/Contact.astro:21-51` | Applied `px-[var(--page-gutter)] py-14 lg:py-24`, `p-5 sm:p-8 lg:p-12`, `sm:flex-wrap lg:flex-nowrap`, `px-3.5 sm:px-6`, and `text-[clamp(10px,2.65vw,12px)] lg:text-xs break-words` so the label fits on one line at `360px`. |
| Footer | `360px–768px` | Used fixed `pb-24` without `env(safe-area-inset-bottom)` and social links had sub-44px tap targets on mobile. | `src/components/Footer.astro:18-38`, `src/styles/global.css` | Added `.footer-bottom-safe` (`calc(3.5rem + env(safe-area-inset-bottom, 0px) + 2rem)` below `1024px`), `px-[var(--page-gutter)]`, and `min-h-[44px] lg:min-h-0` on mobile social links. |
| BottomNav | `768px` | `#bottom-nav-track` capped at `420px` even on `768px` tablets, clustering icons too narrowly in the center. | `src/components/BottomNav.astro:18` | Expanded tablet track to `max-w-[420px] md:max-w-[540px]`. |
| MobileDrawer | `360px–768px` | Shared `z-50` with `#bottom-nav` while appearing earlier in DOM, causing BottomNav to overlap the drawer footer; header name wrapped onto 2 lines at `360px`. | `src/components/MobileDrawer.astro:21-80` | Raised to `z-[70]`, added `min-h-[100dvh] overflow-y-auto px-[var(--page-gutter)]`, truncated single-line drawer header title, enforced `min-h-[44px]` links, and added bottom safe-area inset. |
| ProjectModal | `360px` | Tablist wrapped `Stack` onto row 2, header badges wrapped onto 2 lines, and close button was `40x40px` (`< 44px`). | `src/islands/ProjectModal.tsx:149-296` | Set `w-[calc(100vw-2*var(--page-gutter))] lg:w-[92vw]`, `max-h-[85dvh] lg:max-h-[85vh]`, `44x44` close/action targets on `< lg`, `whitespace-nowrap` header tags, and `px-2.5 sm:px-3.5` tabs fitting on one row. |
| CommandPalette | `360px` | Close button (`ESC`) was `36px` tall (`< 44px`) and dialog used `vh` instead of `dvh` + `--page-gutter`. | `src/lib/commandPalette.ts:149,156,158` (styled in `src/styles/global.css`) | Scoped CSS overrides under `@media (max-width: 1023.98px)` for `#cmd-palette-dialog` (`calc(100vw - 2 * var(--page-gutter))`, `82dvh` / `56dvh` list, `44x44` close button) with zero JS edits. |

---

## 2. Before vs After Geometry Measurements

| Viewport (Lang) | Overflow (Before -> After) | Gutter Uniformity (Hdr / Sec / Ftr) | Hero Portrait Center Delta (Before -> After) | Hero CTAs Width at Edge (Before -> After) | Footer Clearance vs BottomNav |
|---|---|---|---|---|---|
| `360x780` (`id` & `en`) | `0px` -> `0px` | `8 / 16 / 16` -> **`18 / 18 / 18`** | `144px` (`51.1%` sq) -> **`0px`** (`72%`, `4:5`) | `[147, 121.8, 269.2]` -> **`[157, 157, 324]`** | `44px` -> **`36px`** + `safe-area` |
| `390x844` (`id`, `en`, `light`) | `0px` -> `0px` | `8 / 16 / 16` -> **`19.5 / 19.5 / 19.5`** | `174px` (`47.2%` sq) -> **`0px`** (`72%`, `4:5`) | `[147, 121.8, 269.2]` -> **`[170.5, 170.5, 351]`** | `44px` -> **`36px`** + `safe-area` |
| `412x915` (`id` & `en`) | `0px` -> `0px` | `8 / 16 / 16` -> **`20.6 / 20.6 / 20.6`** | `196px` (`44.7%` sq) -> **`0px`** (`72%`, `4:5`) | `[147, 121.8, 269.2]` -> **`[180.4, 180.4, 370.8]`** | `44px` -> **`36px`** + `safe-area` |
| `430x932` (`id` & `en`) | `0px` -> `0px` | `8 / 16 / 16` -> **`21.5 / 21.5 / 21.5`** | `214px` (`42.8%` sq) -> **`0px`** (`72%`, `4:5`) | `[147, 121.8, 269.2]` -> **`[188.5, 188.5, 387]`** | `44px` -> **`36px`** + `safe-area` |
| `768x1024` (`id` & `en`) | `0px` -> `0px` | `40 / 40 / 40` -> **`24 / 24 / 24`** | `398px` (`37.8%`) -> **`0px`** (`41.7%` / `320px`) | `[167.2, 131.1, 288.4]` -> **`[354, 354, 720]`** | `39px` -> **`31px`** + `safe-area` |
| `1280x800` (`id` & `en`) | `0px` -> `0px` | `40 / 40 / 40` -> `40 / 40 / 40` | `870px` (right col) -> `870px` | Identical (`167.2/131.1/288.4` ID; `176.5/154.3/288.4` EN) | N/A (BottomNav hidden) |
| `1440x900` (`id` & `en`) | `0px` -> `0px` | `40 / 40 / 40` -> `40 / 40 / 40` | `870px` (right col) -> `870px` | Identical (`167.2/131.1/288.4` ID; `176.5/154.3/288.4` EN) | N/A (BottomNav hidden) |

Overlay verification at `360x780`:
- **MobileDrawer:** `z-index` `50` vs `50` (overlapped by BottomNav) -> **`70` vs `50`**; close button `44x44px`.
- **ProjectModal:** `w=331px`, close button `40x40px` -> **`w=324px`** (`18px` margins), close button **`44x44px`**, single-row tabs.
- **CommandPalette:** `w=331px`, close button `36x36px` -> **`w=324px`** (`18px` margins), close button **`44x44px`**.

---

## 3. Desktop Pixel-Diff Check (`>= 1024px`)

First-pass comparison against saved `before` GPU captures showed Chromium radial-gradient dithering and GSAP `scrub: 0.85` subpixel settle variance between independent launches (`id-1280x800` was already `byteEqual=true`, while `1440x900` differed by 1 LSB on gradient rings and 161 AA pixels).

To measure layout and rendering parity without GPU rasterization jitter, a clean detached worktree of pre-edit commit `ab75d47` was built and compared side-by-side against `HEAD` (`2836d63`) in `--disable-gpu` mode after full animation settle (followed by `< lg`-only class polish `5ab1263` on `Contact.astro:51`):

| Target | Mode | Resolution | Total Pixels | Diff Pixels | Byte-Equal |
|---|---|---|---|---|---|
| `/` (`id`) | Static layout (`reduced`) | `1280x800` | `8,321,280` | `0` | `true` |
| `/` (`id`) | Normal animated | `1280x800` | `8,321,280` | `0` | `true` |
| `/en` (`en`) | Static layout (`reduced`) | `1280x800` | `8,327,680` | `0` | `true` |
| `/en` (`en`) | Normal animated | `1280x800` | `8,327,680` | `0` | `true` |
| `/` (`id`) | Static layout (`reduced`) | `1440x900` | `9,505,440` | `0` | `true` |
| `/` (`id`) | Normal animated | `1440x900` | `9,505,440` | `0` | `true` |
| `/en` (`en`) | Static layout (`reduced`) | `1440x900` | `9,512,640` | `0` | `true` |
| `/en` (`en`) | Normal animated | `1440x900` | `9,512,640` | `0` | `true` |

---

## 4. Verification Gate Results (After Final Edit `5ab1263`)

- `npm run typecheck` (`tsc --noEmit`): **PASS** (exit `0`).
- `npm run build` (`astro build`): **PASS** (`2 page(s) built in 1.89s`, exit `0`).
- `npm test` (`test-functional.mjs` + `test-content-parity.mjs`): **PASS** (all ID & EN functional checks, 360/390/768/1440 overflow checks, and full content parity passed, exit `0`).
- `npm run test:motion` (`test-motion-budgets.mjs`): **PASS** (Critical JS `4,564 B`, Inline CSS `13,036 B` delta `+2,270 B` vs `+8,192 B` cap, 8 `@keyframes` compositor check, 4x-CPU TBT `109 ms` vs `320 ms` cap, exit `0`).
- `node scripts/run-quality-gate.mjs` (5-run mobile Lighthouse): **PASS** (Median: Perf `93`, A11y `100`, Best Practices `100`, SEO `100`, LCP `2711 ms`, CLS `0.0002` < `0.05`, TBT `119 ms` < `300 ms`, Console Errors `0`).

---

## 5. Intentionally Left Unchanged

- **Hero text alignment on mobile:** Kept the status pill, kicker, `<h1>`, and lead paragraph left-aligned while centering the `<figure>` portrait and its `<figcaption>` beneath it. Visual inspection at `360px` and `390px` confirmed left-aligned multi-line editorial copy remains cleaner and easier to scan alongside the full-width left/right shared gutter, while the portrait and its caption form a self-contained centered visual anchor.
- **Desktop (`>= 1024px`) appearance:** Zero desktop layout or spacing values changed.
- **Scripts, animations, data, and i18n:** No files under `src/scripts/`, `src/lib/`, `src/data/`, `public/js/`, or island logic were altered (`CommandPalette` dialog mobile rules were applied strictly via `#cmd-palette-dialog` CSS in `src/styles/global.css`). `CONTEXT.md` remains untracked at repo root as created prior to this branch.

---

## 6. Noted for Next Phase (Observed Only, Not Modified)

1. `tests/test-functional.mjs`, `tests/test-content-parity.mjs`, `tests/test-motion-budgets.mjs`, and `scripts/run-quality-gate.mjs` still hardcode Windows `CHROME_PATH` (`C:\Program Files\Google\Chrome\Application\chrome.exe`).
2. `public/js/{main,motion}.js` are unhashed static scripts pinned for 1 year via `Cache-Control: immutable` in `vercel.json`.
3. `src/scripts/smoothMotion.ts` reads `document.documentElement.scrollHeight` inside the Lenis scroll tick right after `ScrollTrigger.update()`.
4. `src/islands/ProjectModal.tsx` still serializes `9.8 KB` of HTML island props (`dist/index.html`) and binds both `onClose` and `onCancel`.
5. `src/islands/CommandPalette.tsx` hydrates Preact only to return `null`, and 3 separate animation engines (`GSAP`, `Lenis`, `motion/mini`) remain loaded.
