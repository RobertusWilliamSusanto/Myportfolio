/**
 * Antigravity Motion System v3 - Blur-to-Sharp Reveal, Spotlight, Tilt & Magnetic CTA
 * Progressive enhancement via html.js-reveal-ready (safe No-JS & reduced-motion fallbacks).
 */
(function() {
  'use strict';
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.add('reduced-motion');
    return;
  }

  document.documentElement.classList.add('js-reveal-ready');

  document.addEventListener('DOMContentLoaded', function() {
    // 1. Progressive Fallback Blur-to-Sharp Reveals (runs only if GSAP ScrollTrigger has not taken over)
    window.setTimeout(function() {
      if (document.documentElement.classList.contains('gsap-ready')) return;

      var staggerGroups = document.querySelectorAll('.stagger-group');
      for (var g = 0; g < staggerGroups.length; g++) {
        var items = staggerGroups[g].querySelectorAll('.scroll-reveal');
        for (var k = 0; k < items.length; k++) {
          items[k].style.setProperty('--stagger-delay', (k * 80) + 'ms');
        }
      }

      var revealElements = document.querySelectorAll('.scroll-reveal');
      if ('IntersectionObserver' in window && revealElements.length > 0) {
        var revealObserver = new IntersectionObserver(function(entries, observer) {
          for (var i = 0; i < entries.length; i++) {
            var entry = entries[i];
            if (entry.isIntersecting) {
              entry.target.classList.add('revealed');
              observer.unobserve(entry.target);
            }
          }
        }, {
          threshold: 0.05,
          rootMargin: '40px 0px -30px 0px'
        });

        for (var j = 0; j < revealElements.length; j++) {
          revealObserver.observe(revealElements[j]);
        }
      } else {
        for (var m = 0; m < revealElements.length; m++) {
          revealElements[m].classList.add('revealed');
        }
      }
    }, 1400);

    // 2. Desktop-Only Cursor Spotlight & Subtle 3D Tilt on Interactive Cards
    var isDesktopPointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (isDesktopPointer) {
      var cards = document.querySelectorAll('.card-interactive');
      for (var c = 0; c < cards.length; c++) {
        (function(card) {
          var ticking = false;
          var mouseX = 0;
          var mouseY = 0;

          var portraitLayer = card.querySelector('[data-portrait-layer]');

          function updateCardEffect() {
            var rect = card.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              var relX = mouseX - rect.left;
              var relY = mouseY - rect.top;
              var nx = (relX / rect.width - 0.5) * 2;
              var ny = (relY / rect.height - 0.5) * 2;
              var tiltY = (nx * 3.2).toFixed(2) + 'deg';
              var tiltX = (-ny * 2.8).toFixed(2) + 'deg';
              card.style.setProperty('--mouse-x', relX.toFixed(1) + 'px');
              card.style.setProperty('--mouse-y', relY.toFixed(1) + 'px');
              card.style.setProperty('--tilt-x', tiltX);
              card.style.setProperty('--tilt-y', tiltY);
              if (portraitLayer) {
                portraitLayer.style.setProperty('--px', (-nx * 7).toFixed(1) + 'px');
                portraitLayer.style.setProperty('--py', (-ny * 6).toFixed(1) + 'px');
              }
            }
            ticking = false;
          }

          card.addEventListener('pointermove', function(e) {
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

      // 3. Tactile Magnetic Pull (max +-5px) on Key CTAs
      var magneticEls = document.querySelectorAll('[data-magnetic]');
      for (var mg = 0; mg < magneticEls.length; mg++) {
        (function(el) {
          var magTicking = false;
          var ptrX = 0;
          var ptrY = 0;

          function updateMagnetic() {
            var r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) {
              var dx = ((ptrX - (r.left + r.width / 2)) / (r.width / 2)) * 5;
              var dy = ((ptrY - (r.top + r.height / 2)) / (r.height / 2)) * 4;
              var clampedX = Math.max(-5, Math.min(5, dx)).toFixed(2);
              var clampedY = Math.max(-4, Math.min(4, dy)).toFixed(2);
              el.style.transform = 'translate3d(' + clampedX + 'px, ' + clampedY + 'px, 0)';
            }
            magTicking = false;
          }

          el.addEventListener('pointermove', function(e) {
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

    // 4. Optional Counter for YOLO Metric (>90% Evaluation)
    var metricCounter = document.getElementById('yolo-precision-counter');
    if (metricCounter && 'IntersectionObserver' in window) {
      var counterObserver = new IntersectionObserver(function(entries, observer) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            observer.unobserve(entries[i].target);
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

    // 5. Pause looping status dot pulse when off-viewport
    var statusDot = document.querySelector('.status-dot-pulse');
    if (statusDot && 'IntersectionObserver' in window) {
      var pulseObserver = new IntersectionObserver(function(entries) {
        for (var i = 0; i < entries.length; i++) {
          statusDot.classList.toggle('is-paused', !entries[i].isIntersecting);
        }
      }, { threshold: 0.05 });
      pulseObserver.observe(statusDot);
    }

    // 6. Native Scroll Fallback for Navbar Glass, Scroll Cue & Progress Bar
    var headerEl = document.getElementById('site-header');
    var progressEl = document.getElementById('scroll-progress');
    var scrollCue = document.getElementById('hero-scroll-cue');
    var scrollTicking = false;
    var syncScrollState = function() {
      var y = window.scrollY || 0;
      if (headerEl) {
        headerEl.classList.toggle('is-scrolled', y > 40);
      }
      if (scrollCue) {
        scrollCue.classList.toggle('is-hidden', y > 36);
      }
      if (progressEl) {
        var doc = document.documentElement;
        var max = doc.scrollHeight - window.innerHeight;
        var ratio = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
        progressEl.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
      }
      scrollTicking = false;
    };
    window.addEventListener('scroll', function() {
      if (!scrollTicking) {
        requestAnimationFrame(syncScrollState);
        scrollTicking = true;
      }
    }, { passive: true });
    syncScrollState();
  });
})();
