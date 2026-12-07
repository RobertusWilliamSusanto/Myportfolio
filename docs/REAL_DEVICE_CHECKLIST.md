# Real-Device Android QA Checklist (Adaptive Motion, Post-PR-3)

Target hardware: mid-range Android phone (Chromium/Chrome 115+, DPR 2.75–3, touch screen).

## 1. Adaptive FX Matrix (`?perf=rich&fx=1|2`, `?perf=lite`, `?fx-debug=1`)
- [ ] **Default `/` (`rich` `fx=2`):** Confirm Hero Ken Burns portrait aura, 8 floating emerald/coral particles, heading mask clips (`g j p q y` descenders intact), kicker underline draws, `560 ms` card reveals, compact Class B blur pops, CV-verified skill marquee, Experience timeline draw, Flagship YOLO parallax, and translucent gradient glass cards without stutter or rubber-band stalls.
- [ ] **Compare FX levels (`/?perf=rich&fx=1` vs `/?perf=rich&fx=2`):**
  - `fx=1`: crisp transforms + scroll timelines, zero blur/particles/marquee.
- [ ] **On-Screen Telemetry (`?fx-debug=1`):** Open `/?fx-debug=1` to confirm the compact HUD reports live `tier`, `fx`, `fps`, `worst`, `loaf`, `mem`, `govFx`, and `renderer`. Verify HUD is completely absent when `?fx-debug=1` is omitted.
- [ ] **Compare `/?perf=lite`:** Confirm ultra-minimal reveals (`0` blur, `0` marquee/particles, solid bar colors). Verify URL overrides (`?perf=...`, `?fx=...`) do NOT overwrite `localStorage`.

## 2. Footer Accessibility Switch & OS Reduced-Motion Discovery
- [ ] Scroll to footer (`#footer-motion-control`): verify `#motion-reduce-switch` (`"Kurangi animasi"`, `role="switch"`) meets `>= 44 px` touch height, toggles `aria-checked`, and persists `localStorage.motion` (`"reduced"` | `"normal"`).
- [ ] Turn ON Android **Remove animations** (or Battery Saver reducing motion): verify `data-perf="lite"`, `#motion-status-label` explains OS reduced-motion is active, infinite dot pulse & scroll cue pause, and conditional `#motion-override-enable` (`"Aktifkan animasi"`) cleanly overrides OS reduce if desired.

## 3. DPR-3 Sharpness, Interactions & Hardware GPU Check
- [ ] Drag `YoloDemo` slider via touch swipe and keyboard arrows: smooth `clipPath` scrub with zero `/project-ai.jpg` load.
- [ ] Tap theme toggle 3x rapidly (top, middle `#projects`, bottom `#footer`): crisp dark/light swap (`0` visible flicker on visible screen, `0` scroll jump, instant return of scroll position).
- [ ] Tap search icon (`CommandPalette`) -> verify single motion toggle (`act-motion`), filter `"yolo"`, Escape -> no lingering scroll lock.
- [ ] Tap two project cards (`ProjectModal`) -> switch tabs -> close -> reopen rapidly within `< 300 ms`: opens on first tap, `scrollLockCount` returns to `0`.
- [ ] Check `?fx-debug=1` FPS & LoAF on real Android GPU (`Adreno`/`Mali`) to verify Governor `fx=2 -> 1 -> lite` never flaps in `sessionStorage` and `/en` Back (`bfcache`) restores all sections visible.
