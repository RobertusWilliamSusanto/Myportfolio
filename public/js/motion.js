/**
 * Antigravity Interactive Motion v3 - Pointer Spotlight, 3D Tilt, Portrait Parallax & Magnetic CTAs
 * Respects opt-in <html data-motion="reduced"> toggle without auto-killing on OS media query.
 */
(function() {
  'use strict';

  function isMotionReduced() {
    return document.documentElement.getAttribute('data-motion') === 'reduced';
  }

  document.addEventListener('DOMContentLoaded', function() {
    // 1. Full-Tier Desktop-Only Cursor Spotlight, Elevated 3D Tilt & Portrait Layer Parallax
    var isFullTier = document.documentElement.getAttribute('data-perf') === 'full';
    var isDesktopPointer = isFullTier && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (isDesktopPointer) {
      var cards = document.querySelectorAll('.card-interactive');
      for (var c = 0; c < cards.length; c++) {
        (function(card) {
          var ticking = false;
          var mouseX = 0;
          var mouseY = 0;
          var portraitLayer = card.querySelector('[data-portrait-layer]');

          function updateCardEffect() {
            if (isMotionReduced()) {
              ticking = false;
              return;
            }
            var rect = card.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              var relX = mouseX - rect.left;
              var relY = mouseY - rect.top;
              var nx = (relX / rect.width - 0.5) * 2;
              var ny = (relY / rect.height - 0.5) * 2;
              var tiltY = (nx * 3.8).toFixed(2) + 'deg';
              var tiltX = (-ny * 3.2).toFixed(2) + 'deg';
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
          }

          card.addEventListener('pointermove', function(e) {
            if (isMotionReduced()) return;
            mouseX = e.clientX;
            mouseY = e.clientY;
            if (!ticking) {
              requestAnimationFrame(updateCardEffect);
              ticking = true;
            }
          }, { passive: true });

          card.addEventListener('pointerleave', function() {
            card.style.removeProperty('--mouse-x');
            card.style.removeProperty('--mouse-y');
            card.style.removeProperty('--tilt-x');
            card.style.removeProperty('--tilt-y');
            if (portraitLayer) {
              portraitLayer.style.removeProperty('--px');
              portraitLayer.style.removeProperty('--py');
            }
          }, { passive: true });
        })(cards[c]);
      }

      // 2. Tactile Magnetic Pull (+-6px) on Key CTAs
      var magneticEls = document.querySelectorAll('[data-magnetic]');
      for (var mg = 0; mg < magneticEls.length; mg++) {
        (function(el) {
          var magTicking = false;
          var ptrX = 0;
          var ptrY = 0;

          function updateMagnetic() {
            if (isMotionReduced()) {
              el.style.transform = '';
              magTicking = false;
              return;
            }
            var r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) {
              var dx = ((ptrX - (r.left + r.width / 2)) / (r.width / 2)) * 6;
              var dy = ((ptrY - (r.top + r.height / 2)) / (r.height / 2)) * 5;
              var clampedX = Math.max(-6, Math.min(6, dx)).toFixed(2);
              var clampedY = Math.max(-5, Math.min(5, dy)).toFixed(2);
              el.style.transform = 'translate3d(' + clampedX + 'px, ' + clampedY + 'px, 0)';
            }
            magTicking = false;
          }

          el.addEventListener('pointermove', function(e) {
            if (isMotionReduced()) return;
            ptrX = e.clientX;
            ptrY = e.clientY;
            if (!magTicking) {
              requestAnimationFrame(updateMagnetic);
              magTicking = true;
            }
          }, { passive: true });

          el.addEventListener('pointerleave', function() {
            el.style.transform = '';
          }, { passive: true });
        })(magneticEls[mg]);
      }
    }

    // 3. Optional Counter for YOLO Metric (>90% Evaluation)
    var metricCounter = document.getElementById('yolo-precision-counter');
    if (metricCounter && 'IntersectionObserver' in window) {
      var counterObserver = new IntersectionObserver(function(entries, observer) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            observer.unobserve(entries[i].target);
            if (isMotionReduced()) {
              metricCounter.textContent = '>90% EVALUATION';
              return;
            }
            var targetNum = 90;
            var duration = 800;
            var startTime = null;

            function step(timestamp) {
              if (!startTime) startTime = timestamp;
              var progress = Math.min((timestamp - startTime) / duration, 1);
              var eased = 1 - Math.pow(1 - progress, 3);
              var current = Math.floor(eased * targetNum);
              metricCounter.textContent = '>' + current + '% EVALUATION';
              if (progress < 1) {
                requestAnimationFrame(step);
              } else {
                metricCounter.textContent = '>90% EVALUATION';
              }
            }
            requestAnimationFrame(step);
          }
        }
      }, { threshold: 0.2 });
      counterObserver.observe(metricCounter);
    }

    // 4. Pause looping hero animations (status dot pulse & scroll cue bounce) when off-viewport
    var statusDot = document.querySelector('.status-dot-pulse');
    var scrollCue = document.getElementById('hero-scroll-cue');
    if ((statusDot || scrollCue) && 'IntersectionObserver' in window) {
      var pulseObserver = new IntersectionObserver(function(entries) {
        for (var i = 0; i < entries.length; i++) {
          entries[i].target.classList.toggle('is-paused', !entries[i].isIntersecting || isMotionReduced());
        }
      }, { threshold: 0.05 });
      if (statusDot) pulseObserver.observe(statusDot);
      if (scrollCue) pulseObserver.observe(scrollCue);
    }
  });
})();
