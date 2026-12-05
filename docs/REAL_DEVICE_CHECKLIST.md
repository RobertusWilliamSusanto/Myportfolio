# Real-Device Android QA Checklist (`feat/rich-mobile-motion`)

Target hardware: mid-range Android phone (Chromium/Chrome 115+, DPR 2.75–3, touch screen).

## 1. A/B Comparison (`?perf=rich` vs `?perf=lite` vs `?perf=full`)
- [ ] **Default `/` (`auto` -> `rich` on capable Android phone):** Confirm smooth scroll-linked Hero exit (`24px..680px`), staggered `560 ms` card/heading reveals (compact heading blur-to-sharp), Experience vertical timeline draw across scrolling, Flagship YOLO image parallax, and translucent gradient glass cards without stutter or rubber-band stalls.
- [ ] **Compare `/?perf=lite`:** Confirm ultra-minimal `animation-timeline: view()` fades (`0` blur, `0` Hero/Flagship parallax, solid bar colors). Verify URL override does NOT overwrite `localStorage.perf`.
- [ ] **Compare `/?perf=full`:** Verify desktop-style Lenis smooth glide & GSAP ScrollTrigger behavior temporarily without breaking Android address-bar collapse or touch taps. Wait and test returning cleanly to `/` -> returns to `rich`.
- [ ] **DevTools console (optional USB remote inspect):**
  - Default `/` reports `{ tier: "rich", hasLenis: false, scrollTriggers: 0, scrollLockCount: 0, governorLevel: 0 }`.

## 2. DPR-3 Sharpness & Layout
- [ ] Drag the `YoloDemo` comparison slider horizontally via touch swipe and keyboard arrows: smooth `clipPath` scrub with sharp crop details and zero `/project-ai.jpg` load.
- [ ] Check Hero portrait, bento cards, monospace timeline line, and bottom sticky nav (`BottomNav`) fit cleanly without horizontal overflow.

## 3. Interactions & Scroll-Lock Safety
- [ ] Tap theme toggle button 3x rapidly: instant crisp dark/light switch in `rich` (`lite` speed parity) with zero lingering lock.
- [ ] Tap search icon (`CommandPalette`) -> check all 4 Motion entries (`Motion: Auto / Rich / Full / Lite`), filter `"yolo"`, press Escape, and verify focus returns cleanly without stuck `overflow: hidden`.
- [ ] Tap two different project cards (`ProjectModal`) -> switch `Overview / Architecture / Stack` tabs -> close -> immediately tap the same project card again within < 300 ms: modal reopens reliably on first tap (`scrollLockCount` returns to `0`).
- [ ] Open and close the mobile hamburger drawer (`MobileDrawer`) twice, plus tap an anchor link inside it: drawer closes, page scrolls cleanly, `scrollLockCount` returns to `0`.

## 4. OS Reduced Motion, Save-Data, Governor & Bfcache
- [ ] Enable Android **Remove animations** (`prefers-reduced-motion: reduce`) under default `auto` mode: infinite status-dot pulse and hero scroll-cue bounce stay paused and tier switches to `lite`.
- [ ] Switch Command Palette -> **`Motion: Rich`** or **`Motion: Full`**: reload honors explicit selection even with OS Remove animations enabled; reset via **`Motion: Auto`**.
- [ ] Navigate to `/en`, tap Android **Back** button (`bfcache` restore): `/` restores cleanly visible with zero stuck opacity/scroll lock.
- [ ] Check on foldable / tablet crossing 1024 px width or attaching pointer: resizing `>= 1024px` fine pointer -> `< 1024px` touch tears down Lenis/ScrollTriggers and transitions safely to `rich`.
- [ ] Toggle Chrome **Lite mode / Data Saver** (`Save-Data: on`): stays on `lite` tier without loading heavy scroll runtimes.
- [ ] Stress-scroll fast up & down under artificial thermal throttling / battery saver: if frames exceed 24 ms persistently while scrolling, Quality Governor downgrades stepwise (`1` -> `2` -> `3` `lite`) and persists `perf_gov_level` in `sessionStorage` without flapping.
