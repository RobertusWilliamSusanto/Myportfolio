/**
 * Antigravity Interactive Motion v3 - Pointer Spotlight, 3D Tilt, Portrait Parallax & Magnetic CTAs
 * Capability-gated (tier !== 'lite' && (hover: hover) && (pointer: fine)); pauses infinite hero animations offscreen.
 */
function isMotionReduced(): boolean {
  return (
    document.documentElement.getAttribute('data-motion') === 'reduced' ||
    document.documentElement.getAttribute('data-reduce-auto') === 'true'
  );
}

function canUsePointerFx(): boolean {
  const tier = document.documentElement.getAttribute('data-perf') || 'lite';
  return (
    tier !== 'lite' &&
    !isMotionReduced() &&
    Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches)
  );
}

let pointerBound = false;

function clearPointerStyles(): void {
  document.querySelectorAll<HTMLElement>('.card-interactive').forEach((card) => {
    card.style.removeProperty('--mouse-x');
    card.style.removeProperty('--mouse-y');
    card.style.removeProperty('--tilt-x');
    card.style.removeProperty('--tilt-y');
    const portraitLayer = card.querySelector<HTMLElement>('[data-portrait-layer]');
    if (portraitLayer) {
      portraitLayer.style.removeProperty('--px');
      portraitLayer.style.removeProperty('--py');
    }
  });
  document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
    el.style.transform = '';
  });
}

function bindPointerEffects(): void {
  if (pointerBound || !canUsePointerFx()) return;
  pointerBound = true;

  document.querySelectorAll<HTMLElement>('.card-interactive').forEach((card) => {
    let ticking = false;
    let mouseX = 0;
    let mouseY = 0;
    const portraitLayer = card.querySelector<HTMLElement>('[data-portrait-layer]');

    const updateCardEffect = () => {
      if (!canUsePointerFx()) {
        ticking = false;
        return;
      }
      const rect = card.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const relX = mouseX - rect.left;
        const relY = mouseY - rect.top;
        const nx = (relX / rect.width - 0.5) * 2;
        const ny = (relY / rect.height - 0.5) * 2;
        const tiltY = (nx * 3.8).toFixed(2) + 'deg';
        const tiltX = (-ny * 3.2).toFixed(2) + 'deg';
        card.style.setProperty('--mouse-x', relX.toFixed(1) + 'px');
        card.style.setProperty('--mouse-y', relY.toFixed(1) + 'px');
        card.style.setProperty('--tilt-x', tiltX);
        card.style.setProperty('--tilt-y', tiltY);
        if (portraitLayer) {
          portraitLayer.style.setProperty('--px', (-nx * 8).toFixed(1) + 'px');
          portraitLayer.style.setProperty('--py', (-ny * 7).toFixed(1) + 'px');
        }
      }
      ticking = false;
    };

    card.addEventListener(
      'pointermove',
      (e) => {
        if (!canUsePointerFx()) return;
        mouseX = e.clientX;
        mouseY = e.clientY;
        if (!ticking) {
          requestAnimationFrame(updateCardEffect);
          ticking = true;
        }
      },
      { passive: true }
    );

    card.addEventListener(
      'pointerleave',
      () => {
        card.style.removeProperty('--mouse-x');
        card.style.removeProperty('--mouse-y');
        card.style.removeProperty('--tilt-x');
        card.style.removeProperty('--tilt-y');
        if (portraitLayer) {
          portraitLayer.style.removeProperty('--px');
          portraitLayer.style.removeProperty('--py');
        }
      },
      { passive: true }
    );
  });

  // 2. Tactile Magnetic Pull (+-6px) on Key CTAs
  document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
    let magTicking = false;
    let ptrX = 0;
    let ptrY = 0;

    const updateMagnetic = () => {
      if (!canUsePointerFx()) {
        el.style.transform = '';
        magTicking = false;
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const dx = ((ptrX - (r.left + r.width / 2)) / (r.width / 2)) * 6;
        const dy = ((ptrY - (r.top + r.height / 2)) / (r.height / 2)) * 5;
        const clampedX = Math.max(-6, Math.min(6, dx)).toFixed(2);
        const clampedY = Math.max(-5, Math.min(5, dy)).toFixed(2);
        el.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0)`;
      }
      magTicking = false;
    };

    el.addEventListener(
      'pointermove',
      (e) => {
        if (!canUsePointerFx()) return;
        ptrX = e.clientX;
        ptrY = e.clientY;
        if (!magTicking) {
          requestAnimationFrame(updateMagnetic);
          magTicking = true;
        }
      },
      { passive: true }
    );

    el.addEventListener(
      'pointerleave',
      () => {
        el.style.transform = '';
      },
      { passive: true }
    );
  });
}

function initInteractiveMotion(): void {
  // 1. Capability-gated Cursor Spotlight, Elevated 3D Tilt, Portrait Parallax & Magnetic CTAs
  bindPointerEffects();
  document.addEventListener('motion:change', () => {
    if (canUsePointerFx()) bindPointerEffects();
    else clearPointerStyles();
  });

  // 3. Optional Counter for YOLO Metric (>90% Evaluation)
  const metricCounter = document.getElementById('yolo-precision-counter');
  if (metricCounter && typeof IntersectionObserver === 'function') {
    try {
      const counterObserver = new IntersectionObserver(
        (entries, observer) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            observer.unobserve(entry.target);
            if (isMotionReduced()) {
              metricCounter.textContent = '>90% EVALUATION';
              return;
            }
            const targetNum = 90;
            const duration = 800;
            let startTime: number | null = null;

            const step = (timestamp: number) => {
              if (startTime === null) startTime = timestamp;
              const progress = Math.min((timestamp - startTime) / duration, 1);
              const eased = 1 - Math.pow(1 - progress, 3);
              const current = Math.floor(eased * targetNum);
              metricCounter.textContent = `>${current}% EVALUATION`;
              if (progress < 1) {
                requestAnimationFrame(step);
              } else {
                metricCounter.textContent = '>90% EVALUATION';
              }
            };
            requestAnimationFrame(step);
          }
        },
        { threshold: 0.2 }
      );
      counterObserver.observe(metricCounter);
    } catch {}
  }

  // 4. Pause looping hero animations (status dot pulse & scroll cue bounce) when off-viewport
  const statusDot = document.querySelector<HTMLElement>('.status-dot-pulse');
  const scrollCue = document.getElementById('hero-scroll-cue');
  if ((statusDot || scrollCue) && typeof IntersectionObserver === 'function') {
    try {
      const pulseObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            entry.target.classList.toggle('is-paused', !entry.isIntersecting || isMotionReduced());
          }
        },
        { threshold: 0.05 }
      );
      if (statusDot) pulseObserver.observe(statusDot);
      if (scrollCue) pulseObserver.observe(scrollCue);
    } catch {}
  }
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initInteractiveMotion, { once: true });
  } else {
    initInteractiveMotion();
  }
}
