# Real-Device Android QA Checklist (`perf/followup-polish`)

Target hardware: mid-range Android phone (Chromium/Chrome 115+, DPR 2.75–3, touch screen).

## 1. Default Tier & Scroll Feel (`auto` -> `lite`)
- [ ] Load `/` cleanly in Chrome Android: page opens directly with zero flicker and readable hero copy + portrait immediately.
- [ ] Scroll fast top-to-bottom and bottom-to-top through `#projects`, `#experience`, and `#skills`: native momentum scrolling feels crisp with zero rubber-band stalls or sticky scroll locks.
- [ ] Verify section headers and cards reveal smoothly as they enter viewport (`animation-timeline: view()`) and never stay stuck invisible (`opacity: 0`).
- [ ] Confirm in DevTools console (optional USB remote inspect): `window.__smoothScroll.getDebugInfo()` reports `{ tier: "lite", hasLenis: false, scrollTriggers: 0, scrollLockCount: 0 }`.

## 2. DPR-3 Sharpness & Layout
- [ ] Drag the `YoloDemo` comparison slider horizontally via touch swipe and keyboard arrows: smooth `clipPath` scrub with sharp crop details and no broken fallback `/project-ai.jpg` load.
- [ ] Check hero portrait, bento cards, monospace timeline line, and bottom sticky nav (`BottomNav`) fit cleanly without horizontal overflow.

## 3. Interactions & Scroll-Lock Safety
- [ ] Tap theme toggle button 3x rapidly: dark/light switch applies cleanly without visual flash or lingering lock.
- [ ] Tap search icon (`CommandPalette`) -> filter `"yolo"` -> press Escape -> reopen -> choose `Motion: Lite` / `Auto`: focus returns to trigger, page scrolls normally after close, zero stuck `overflow: hidden`.
- [ ] Tap two different project cards (`ProjectModal`) -> switch `Overview / Architecture / Stack` tabs -> close -> immediately tap the same project card again within < 300 ms: modal opens reliably on the first tap and unlocks scroll on close.
- [ ] Open and close the mobile hamburger drawer (`MobileDrawer`) twice, plus tap an anchor link inside it: drawer closes, page scrolls cleanly to section, `scrollLockCount` returns to `0`.

## 4. QA Overrides, OS Reduced Motion & Edge Cases
- [ ] Visit `/?perf=full`: desktop-style Lenis + GSAP choreography boots temporarily without saving `"full"` into `localStorage.perf`; reload `/` without query param and confirm tier returns to `"lite"`.
- [ ] Enable Android **Remove animations** (`prefers-reduced-motion: reduce`) under default `auto` mode: infinite status-dot pulse and hero scroll-cue bounce stay paused; no entrance slide animations play.
- [ ] Switch Command Palette -> **`Motion: Full`**: reload keeps full motion even with OS Remove animations still enabled; reset cleanly via **`Motion: Auto`**.
- [ ] Navigate to `/en`, tap Android **Back** button (`bfcache` restore): previous `/` page restores visible with working taps/scroll and unlocked body.
- [ ] Check on foldable / tablet crossing 1024 px width or external pointer attach: rotating or resizing between narrow touch and wide desktop viewports cleanly destroys Lenis on downgrade without hidden sections.
- [ ] Toggle Chrome **Lite mode / Data Saver** (`Save-Data: on`) on a wide viewport: stays on `lite` tier without loading GSAP/Lenis chunks.
