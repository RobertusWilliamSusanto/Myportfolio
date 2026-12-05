# Real-Device Android QA Checklist (`feat/alive-motion`)

Target hardware: mid-range Android phone (Chromium/Chrome 115+, DPR 2.75–3, touch screen).

## 1. Alive FX Matrix (`?perf=rich&fx=1|2|3`, `?perf=lite`, `?fx-debug=1`)
- [ ] **Default `/` (`auto` -> `rich` `fx=2` on capable Android phone):** Confirm Hero Ken Burns portrait aura, 8 floating emerald/coral particles, heading mask clips, kicker underline draws, springy `560 ms` card reveals, compact Class B blur pops, CV-verified skill marquee, Experience timeline draw, Flagship YOLO parallax, and translucent gradient glass cards without stutter or rubber-band stalls.
- [ ] **Compare FX levels (`/?perf=rich&fx=1`, `fx=2`, `fx=3`, plus `/?perf=rich&fx=3&syncTouch=1`):**
  - `fx=1`: crisp transforms + scroll timelines, zero blur/particles/marquee.
  - `fx=3`: expands soft Class B blur onto compact text-only `.card-interactive` cards; test `&syncTouch=1` to judge whether touch Lenis glide feels smoother than native momentum without scroll-lag.
- [ ] **On-Screen Telemetry (`?fx-debug=1`):** Open `/?fx-debug=1` to confirm the compact HUD reports live `tier`, `fx`, `fps`, `worst`, `loaf`, `mem`, `govFx`, and `renderer`. Verify HUD is completely absent when `?fx-debug=1` is omitted.
- [ ] **Compare `/?perf=lite`:** Confirm ultra-minimal `animation-timeline: view()` fades (`0` blur, `0` marquee/particles, solid bar colors). Verify URL overrides (`?perf=...`, `?fx=...`) do NOT overwrite `localStorage`.

## 2. Footer Motion Control & OS Reduced-Motion Discovery
- [ ] Scroll to footer (`#footer-motion-control`): verify **Auto / Rich / Full / Lite** + **FX 1 / 2 / 3** buttons meet `>= 44 px` touch height, update `aria-pressed` cleanly, and persist `localStorage.perf` / `localStorage.fx`.
- [ ] Turn ON Android **Remove animations** (or Battery Saver reducing motion) with mode **Auto**: verify `#motion-status-label` explains OS reduced-motion is active (`Lite`), infinite dot pulse & scroll cue pause, and selecting **Rich** + FX `2/3` cleanly overrides OS reduce if desired.

## 3. DPR-3 Sharpness, Interactions & Hardware GPU Tiebreaker
- [ ] Drag `YoloDemo` slider via touch swipe and keyboard arrows: smooth `clipPath` scrub with zero `/project-ai.jpg` load.
- [ ] Tap theme toggle 3x rapidly (top, middle `#projects`, bottom `#footer`): crisp dark/light swap (`0` visible flicker on visible screen, `0` scroll jump, instant return of scroll position).
- [ ] Tap search icon (`CommandPalette`) -> verify `Motion: Auto/Rich/Full/Lite` + `FX: 1/2/3`, filter `"yolo"`, Escape -> no lingering scroll lock.
- [ ] Tap two project cards (`ProjectModal`) -> switch tabs -> close -> reopen rapidly within `< 300 ms`: opens on first tap, `scrollLockCount` returns to `0`.
- [ ] Check `?fx-debug=1` FPS & LoAF on real Android GPU (`Adreno`/`Mali`) to decide whether to promote `fx=3` / `&syncTouch=1` or re-test a translucent header `backdrop-filter` (software-rasterized Lighthouse penalized `backdrop-filter`).
- [ ] Stress-scroll rapidly up & down + navigate `/en` and hit **Back** (`bfcache` restore): monotonic governor (`3 -> 2 -> 1 -> lite`) never flaps back up in `sessionStorage`, and `/en` Back restores all elements visible.
