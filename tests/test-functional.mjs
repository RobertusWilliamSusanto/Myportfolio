import fs from 'fs';
import http from 'http';
import path from 'path';
import { createRequire } from 'module';

const req = createRequire(path.join(process.cwd(), 'package.json'));
const puppeteer = req('puppeteer-core');
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const MIME = {
  '.html': 'text/html; charset=UTF-8', '.js': 'application/javascript; charset=UTF-8', '.css': 'text/css; charset=UTF-8',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.svg': 'image/svg+xml'
};

function startServer(port = 4177) {
  return new Promise((resolve) => {
    const srv = http.createServer((q, s) => {
      let p = decodeURI((q.url || '/').split('?')[0]);
      if (p === '/' || p === '') p = '/index.html';
      else if (p === '/en' || p === '/en/') p = '/en/index.html';
      const fp = path.join(path.resolve('dist'), p.replace(/^\//, ''));
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        s.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
        fs.createReadStream(fp).pipe(s);
      } else { s.writeHead(404); s.end(); }
    });
    srv.listen(port, '127.0.0.1', () => resolve(srv));
  });
}

async function testPage(pageUrl, lang) {
  console.log(`Testing functional interactivity for [${lang}] page: ${pageUrl}...`);
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  // Explicit perf=full must retain full motion even when OS prefers-reduced-motion: reduce is active
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('perf', 'full');
  });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(pageUrl, { waitUntil: 'networkidle0' });
  await page.waitForFunction(
    () => {
      const modal = document.querySelector('#project-dialog-title, dialog.project-dialog')?.closest('astro-island');
      const cmd = document.querySelector('astro-island[component-url*="CommandPalette"]');
      return (
        modal &&
        !modal.hasAttribute('ssr') &&
        (!cmd || !cmd.hasAttribute('ssr')) &&
        Boolean(window.__smoothScroll) &&
        document.documentElement.classList.contains('lenis') &&
        document.documentElement.dataset.gsapReady === '1'
      );
    },
    { timeout: 6000 }
  );

  // 0. Editorial Full-Viewport Hero, Lenis Anchor Glide, Header Scroll Elevation, Scrub-Out & Blur-to-Sharp Reveal Check
  const heroCue = await page.$('#hero-scroll-cue a');
  if (!heroCue) {
    throw new Error(`[${lang}] Editorial #hero-scroll-cue missing`);
  }
  const aboutTopDesktop = await page.$eval('#about', (el) => Math.round(el.getBoundingClientRect().top));
  if (aboutTopDesktop < 880) {
    throw new Error(`[${lang}] Expected #about below first 1440x900 fold (top >= 880), got ${aboutTopDesktop}`);
  }

  // Test anchor click smooth glide (must NOT instant-jump)
  const projectsTop = await page.$eval('#projects', (el) => el.offsetTop);
  await page.click('#hero a[href="#projects"]');
  await new Promise((r) => setTimeout(r, 80));
  const midClickY = await page.evaluate(() => window.scrollY);
  if (midClickY >= projectsTop - 120) {
    throw new Error(`[${lang}] Anchor #projects jumped instantly instead of gliding via Lenis (scrollY=${midClickY}, target=${projectsTop})`);
  }
  await page.waitForFunction((targetY) => window.scrollY >= targetY - 120, { timeout: 2500 }, projectsTop);
  await page.waitForFunction(() => !document.documentElement.classList.contains('lenis-scrolling'), { timeout: 2500 });
  await page.evaluate(() => window.scrollTo(0, 420));
  await page.waitForFunction(
    () => {
      const header = document.getElementById('site-header');
      const heroText = document.querySelector('[data-hero-text]');
      const opacity = heroText ? parseFloat(getComputedStyle(heroText).opacity) : 1;
      return Boolean(header && header.classList.contains('is-scrolled') && opacity < 0.95);
    },
    { timeout: 2500 }
  );
  await page.evaluate(() => document.getElementById('about')?.scrollIntoView({ behavior: 'instant' }));
  await page.waitForFunction(
    () => {
      const el = document.getElementById('about');
      if (!el || !el.classList.contains('revealed')) return false;
      const st = getComputedStyle(el);
      return st.opacity === '1' && (st.filter === 'none' || st.filter === 'blur(0px)');
    },
    { timeout: 2500 }
  );
  const aboutReveal = await page.$eval('#about', (el) => ({
    revealed: el.classList.contains('revealed'),
    opacity: getComputedStyle(el).opacity,
    filter: getComputedStyle(el).filter
  }));
  if (!aboutReveal.revealed || aboutReveal.opacity !== '1' || (aboutReveal.filter !== 'none' && aboutReveal.filter !== 'blur(0px)')) {
    throw new Error(`[${lang}] #about blur-to-sharp reveal failed: ${JSON.stringify(aboutReveal)}`);
  }
  console.log(`  ✓ [${lang}] Lenis Anchor Glide, OS-Reduce Immunity, Hero Scrub-Out, Navbar Glass & Blur-to-Sharp reveal verified`);

  // 1. Language switcher exists and has correct href
  const langLink = await page.$('a[data-lang-switch], a[href*="/en"], a[href="/"]');
  if (!langLink) {
    throw new Error(`[${lang}] Language switcher link not found`);
  }
  console.log(`  ✓ [${lang}] Language switcher present`);

  // 2. Project filter chips hydrate on visible scroll & filter cards + sliding indicator
  await page.evaluate(() => document.getElementById('projects')?.scrollIntoView({ behavior: 'instant' }));
  await page.waitForFunction(
    () => {
      const f = document.querySelector('#projects [data-filter-btn]')?.closest('astro-island');
      return f && !f.hasAttribute('ssr');
    },
    { timeout: 5000 }
  );
  const filterChips = await page.$$('#projects [data-filter-btn]');
  if (filterChips.length < 5) {
    throw new Error(`[${lang}] Project filter buttons missing (got ${filterChips.length})`);
  }
  await page.click('#projects [data-filter-btn="web"]');
  await page.waitForFunction(
    () => {
      const ind = document.querySelector('.filter-indicator-pill');
      return ind && getComputedStyle(ind).opacity === '1';
    },
    { timeout: 1500 }
  );
  const filterState = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('#projects-grid [data-domain]'));
    const shown = cards.filter((c) => !c.hidden);
    const hidden = cards.filter((c) => c.hidden && c.inert);
    const ind = document.querySelector('.filter-indicator-pill');
    return {
      shown: shown.length,
      hidden: hidden.length,
      indOpacity: ind ? getComputedStyle(ind).opacity : '0'
    };
  });
  if (filterState.shown !== 3 || filterState.hidden !== 3 || Number.parseFloat(filterState.indOpacity) < 0.99) {
    throw new Error(`[${lang}] Filter interaction failed: ${JSON.stringify(filterState)}`);
  }
  await page.click('#projects [data-filter-btn="all"]');
  await new Promise((r) => setTimeout(r, 320));

  // 2b. Native <details> Peek Specs toggles work natively on click (and without JS below)
  await page.evaluate(() => document.querySelector('.project-peek-details summary')?.scrollIntoView({ behavior: 'instant', block: 'center' }));
  await new Promise((r) => setTimeout(r, 80));
  const peekSummary = await page.$('.project-peek-details summary');
  if (!peekSummary) throw new Error(`[${lang}] ProjectPeek summary not found`);
  await peekSummary.click();
  const isPeekOpen = await page.$eval('.project-peek-details', (d) => d.open);
  if (!isPeekOpen) throw new Error(`[${lang}] ProjectPeek details did not open`);
  await peekSummary.click();
  console.log(`  ✓ [${lang}] ProjectFilter sliding indicator, FLIP & Peek Specs verified (${filterChips.length} chips)`);

  // 2c. Live CipherPreview interactive output (Caesar + Vigenère)
  await page.evaluate(() => document.getElementById('cipher-preview-widget')?.scrollIntoView({ behavior: 'instant', block: 'center' }));
  await page.waitForFunction(
    () => {
      const cp = document.getElementById('cipher-preview-widget')?.closest('astro-island');
      return cp && !cp.hasAttribute('ssr');
    },
    { timeout: 5000 }
  );
  await page.click('#cipher-preview-widget [data-cipher-mode="vigenere"]');
  const cipherOut = await page.$eval('#cipher-preview-output', (el) => el.textContent?.trim());
  if (cipherOut !== 'ZINDS') {
    throw new Error(`[${lang}] CipherPreview Vigenere(HELLO, SEC) expected ZINDS, got "${cipherOut}"`);
  }
  await page.click('#cipher-preview-widget [data-cipher-edit]');
  await page.$eval('#cipher-preview-input', (el) => el.select());
  await page.type('#cipher-preview-input', 'ABC');
  await page.click('#cipher-preview-widget [data-cipher-mode="caesar"]');
  const customOut = await page.$eval('#cipher-preview-output', (el) => el.textContent?.trim());
  if (customOut !== 'DEF') {
    throw new Error(`[${lang}] CipherPreview Caesar(ABC) expected DEF, got "${customOut}"`);
  }
  const archStrips = await page.$$('#projects .arch-strip');
  if (archStrips.length !== 4) {
    throw new Error(`[${lang}] Expected 4 architecture preview strips, got ${archStrips.length}`);
  }
  console.log(`  ✓ [${lang}] CipherPreview & ArchitectureStrips verified (${customOut}, ${archStrips.length} strips)`);

  // 3. Project modal trigger can open dialog
  const firstTrigger = await page.$('#projects [data-project-trigger]');
  if (!firstTrigger) {
    throw new Error(`[${lang}] Project modal trigger not found`);
  }
  await firstTrigger.click();
  // Small wait for modal dialog
  await new Promise(r => setTimeout(r, 300));
  const dialog = await page.$('dialog[open]');
  if (!dialog) {
    throw new Error(`[${lang}] ProjectModal dialog did not open`);
  }
  await page.click('#modal-tab-overview');
  await page.keyboard.press('ArrowRight');
  const archSelected = await page.$eval('#modal-tab-architecture', (el) => el.getAttribute('aria-selected'));
  const hasHighlightList = await page.$('#project-modal-tabpanel ul li');
  if (archSelected !== 'true' || !hasHighlightList) {
    throw new Error(`[${lang}] ProjectModal Architecture tab switch failed`);
  }
  await page.keyboard.press('ArrowRight');
  const stackSelected = await page.$eval('#modal-tab-stack', (el) => el.getAttribute('aria-selected'));
  if (stackSelected !== 'true') {
    throw new Error(`[${lang}] ProjectModal Stack tab switch failed`);
  }
  await page.keyboard.press('Home');
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, 250));
  console.log(`  ✓ [${lang}] ProjectModal tabs, open dialog & Escape close functional`);

  // 4. Copy email button functional
  const emailBtn = await page.$('button[onclick*="copyEmailAddress"]');
  if (emailBtn) {
    await emailBtn.click();
    console.log(`  ✓ [${lang}] Copy email button functional`);
  }

  // 5. Lazy Command Palette opens via Ctrl+K / button, navigates with ArrowDown, closes via Escape
  const cmdBtn = await page.$('#cmd-palette-open');
  if (!cmdBtn) throw new Error(`[${lang}] Command Palette trigger #cmd-palette-open not found`);
  await cmdBtn.click();
  await page.waitForSelector('#cmd-palette-dialog[open]', { timeout: 4000 });
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await new Promise((r) => setTimeout(r, 150));
  const cmdStillOpen = await page.$('#cmd-palette-dialog[open]');
  if (cmdStillOpen) throw new Error(`[${lang}] Command Palette did not close on Escape`);
  await page.keyboard.down('Control');
  await page.keyboard.press('KeyK');
  await page.keyboard.up('Control');
  await page.waitForSelector('#cmd-palette-dialog[open]', { timeout: 3000 });
  await page.keyboard.press('Escape');
  console.log(`  ✓ [${lang}] Lazy Command Palette (button + Ctrl+K + Esc) verified`);

  await browser.close();
}

async function run() {
  console.log('=== RUNNING FUNCTIONAL INTERACTIVITY TESTS ===');
  const srv = await startServer(4177);
  const idUrl = 'http://127.0.0.1:4177/';
  const enUrl = 'http://127.0.0.1:4177/en';

  try {
    await testPage(idUrl, 'id');
    await testPage(enUrl, 'en');

    // Verify no-JS SSR fallback + dark/light + 360/390/768/1440 responsive bounds
    const browser = await puppeteer.launch({ executablePath: CHROME_PATH, headless: 'new', args: ['--no-sandbox'] });
    try {
      const p = await browser.newPage();
      await p.setJavaScriptEnabled(false);
      await p.goto(idUrl, { waitUntil: 'load' });
      const noJsState = await p.evaluate(() => {
        const about = document.getElementById('about');
        const h1 = document.querySelector('#hero h1');
        const hiddenScrollEls = Array.from(document.querySelectorAll('.scroll-reveal')).filter(
          (el) => Number.parseFloat(getComputedStyle(el).opacity) < 0.99
        ).length;
        return {
          hasRevealReady: document.documentElement.classList.contains('js-reveal-ready'),
          h1Len: h1?.textContent?.trim().length || 0,
          aboutOpacity: about ? getComputedStyle(about).opacity : '0',
          aboutFilter: about ? getComputedStyle(about).filter : 'blur(10px)',
          hiddenScrollEls
        };
      });
      if (noJsState.hasRevealReady || noJsState.h1Len < 10 || noJsState.aboutOpacity !== '1' || noJsState.aboutFilter !== 'none' || noJsState.hiddenScrollEls !== 0) {
        throw new Error(`No-JS fallback failed: ${JSON.stringify(noJsState)}`);
      }
      await p.setJavaScriptEnabled(true);
      // Verify mobile rich tier default assignment, zero Lenis/GSAP, and reveal + modal lock behavior
      await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      await p.goto(idUrl, { waitUntil: 'networkidle0' });
      const mobileInit = await p.evaluate(() => ({
        dataPerf: document.documentElement.getAttribute('data-perf'),
        hasLenis: document.documentElement.classList.contains('lenis'),
        hasGsap: document.documentElement.dataset.gsapReady === '1'
      }));
      if (mobileInit.dataPerf !== 'rich' || mobileInit.hasLenis || mobileInit.hasGsap) {
        throw new Error(`Expected mobile rich tier without Lenis/GSAP, got ${JSON.stringify(mobileInit)}`);
      }
      await p.evaluate(() => document.getElementById('projects')?.scrollIntoView({ behavior: 'instant' }));
      await p.waitForFunction(
        () => {
          const el = document.getElementById('projects');
          const modal = document.querySelector('dialog.project-dialog')?.closest('astro-island');
          return (
            el &&
            (el.classList.contains('revealed') || CSS.supports('animation-timeline: view()')) &&
            getComputedStyle(el).opacity === '1' &&
            getComputedStyle(el).filter === 'none' &&
            modal &&
            !modal.hasAttribute('ssr')
          );
        },
        { timeout: 3500 }
      );
      await p.click('#projects [data-project-trigger]');
      await p.waitForSelector('dialog.project-dialog[open]', { timeout: 3000 });
      await p.waitForFunction(() => document.documentElement.classList.contains('modal-scroll-locked'), { timeout: 2000 });
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => !document.documentElement.classList.contains('modal-scroll-locked'), { timeout: 2000 });
      await p.setViewport({ width: 1440, height: 900, isMobile: false, hasTouch: false });
      await p.goto(idUrl, { waitUntil: 'load' });
      for (const w of [360, 390, 768, 1440]) {
        await p.setViewport({ width: w, height: 844 });
        await p.goto(idUrl, { waitUntil: 'load' });
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        if (overflow) throw new Error(`Horizontal overflow detected at width ${w}px`);
        const brandHeight = await p.$eval('header a[href="#about"] span', (el) => el.getBoundingClientRect().height);
        if (brandHeight > 26) throw new Error(`Navbar brand wrapped onto multiple lines at width ${w}px (${brandHeight}px)`);
      }
      // Verify auto + OS prefers-reduced-motion: reduce => lite + paused infinite animations, and ?perf= URL overrides do not persist
      await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      await p.setViewport({ width: 1440, height: 844 });
      await p.goto(idUrl, { waitUntil: 'networkidle0' });
      const autoReduceState = await p.evaluate(() => {
        const dot = document.querySelector('.status-dot-pulse');
        const cueSvg = document.querySelector('#hero-scroll-cue svg');
        return {
          dataPerf: document.documentElement.getAttribute('data-perf'),
          dataReduceAuto: document.documentElement.getAttribute('data-reduce-auto'),
          statusText: document.getElementById('motion-status-label')?.textContent || '',
          hasLenis: document.documentElement.classList.contains('lenis'),
          hasGsap: document.documentElement.dataset.gsapReady === '1',
          dotPlayState: dot ? getComputedStyle(dot, '::after').animationPlayState : '',
          cuePlayState: cueSvg ? getComputedStyle(cueSvg).animationPlayState : ''
        };
      });
      if (
        autoReduceState.dataPerf !== 'lite' ||
        autoReduceState.dataReduceAuto !== 'true' ||
        !autoReduceState.statusText.includes('prefers-reduced-motion') ||
        autoReduceState.hasLenis ||
        autoReduceState.hasGsap ||
        autoReduceState.dotPlayState !== 'paused' ||
        autoReduceState.cuePlayState !== 'paused'
      ) {
        throw new Error(`Expected auto + OS reduce => lite & paused infinite animations, got ${JSON.stringify(autoReduceState)}`);
      }
      await p.click('#cmd-palette-open');
      await p.waitForSelector('#cmd-opt-act-perf-auto', { timeout: 3000 });
      const hasPerfCmds = await p.evaluate(() => Boolean(
        document.getElementById('cmd-opt-act-perf-auto') &&
        document.getElementById('cmd-opt-act-perf-rich') &&
        document.getElementById('cmd-opt-act-perf-full') &&
        document.getElementById('cmd-opt-act-perf-lite')
      ));
      if (!hasPerfCmds) throw new Error('Expected Motion: Auto / Rich / Full / Lite entries in Command Palette');
      await p.keyboard.press('Escape');

      // Verify ?perf=full / rich / lite overrides work without persisting to localStorage
      await p.goto(idUrl + '?perf=rich', { waitUntil: 'networkidle0' });
      const urlRichStored = await p.evaluate(() => ({
        perfAttr: document.documentElement.getAttribute('data-perf'),
        stored: localStorage.getItem('perf')
      }));
      if (urlRichStored.perfAttr !== 'rich' || urlRichStored.stored !== null) {
        throw new Error(`Expected ?perf=rich override without persisting localStorage, got ${JSON.stringify(urlRichStored)}`);
      }
      await p.goto(idUrl + '?perf=lite', { waitUntil: 'networkidle0' });
      const urlLiteStored = await p.evaluate(() => ({
        perfAttr: document.documentElement.getAttribute('data-perf'),
        stored: localStorage.getItem('perf')
      }));
      if (urlLiteStored.perfAttr !== 'lite' || urlLiteStored.stored !== null) {
        throw new Error(`Expected ?perf=lite override without persisting localStorage, got ${JSON.stringify(urlLiteStored)}`);
      }
      await p.goto(idUrl + '?perf=full', { waitUntil: 'networkidle0' });
      await p.waitForFunction(() => document.documentElement.classList.contains('lenis'), { timeout: 4000 });
      const urlOverrideStored = await p.evaluate(() => ({
        perfAttr: document.documentElement.getAttribute('data-perf'),
        stored: localStorage.getItem('perf')
      }));
      if (urlOverrideStored.perfAttr !== 'full' || urlOverrideStored.stored !== null) {
        throw new Error(`Expected ?perf=full override without persisting localStorage, got ${JSON.stringify(urlOverrideStored)}`);
      }

      // Verify explicit localStorage perf=full retains desktop sibling spotlight (:has()) under OS reduce and resets via opt-in Command Palette motion toggle
      await p.evaluate(() => localStorage.setItem('perf', 'full'));
      await p.goto(idUrl, { waitUntil: 'networkidle0' });
      await p.waitForFunction(() => Boolean(window.__smoothScroll), { timeout: 5000 });
      const cards = await p.$$('#projects-grid .card-interactive');
      if (cards.length < 2) throw new Error('Expected at least 2 project cards for sibling spotlight check');
      await p.evaluate(() => document.querySelectorAll('#projects-grid .card-interactive')[0].scrollIntoView({ block: 'center' }));
      await new Promise((r) => setTimeout(r, 80));
      await cards[0].hover();
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await p.waitForFunction(() => {
        const list = document.querySelectorAll('#projects-grid .card-interactive');
        const target = list[1]?.firstElementChild || list[1];
        return Boolean(target && Number.parseFloat(getComputedStyle(target).opacity) <= 0.85);
      }, { timeout: 2000 });

      // Opt into reduced motion via Command Palette toggle
      await p.click('#cmd-palette-open');
      await p.waitForSelector('#cmd-opt-act-motion', { timeout: 3000 });
      await p.click('#cmd-opt-act-motion');
      await new Promise((r) => setTimeout(r, 150));
      const optInState = await p.evaluate(() => {
        const list = document.querySelectorAll('#projects-grid .card-interactive');
        const target = list[1]?.firstElementChild || list[1];
        return {
          dataMotion: document.documentElement.getAttribute('data-motion'),
          hasLenis: document.documentElement.classList.contains('lenis'),
          stored: localStorage.getItem('motion'),
          siblingOpacity: target ? Number.parseFloat(getComputedStyle(target).opacity) : 0
        };
      });
      if (optInState.dataMotion !== 'reduced' || optInState.hasLenis || optInState.stored !== 'reduced' || optInState.siblingOpacity < 0.99) {
        throw new Error(`Expected opt-in reduced motion via Command Palette, got ${JSON.stringify(optInState)}`);
      }
      // Restore full motion cleanly via Command Palette
      await p.click('#cmd-palette-open');
      await p.waitForSelector('#cmd-opt-act-motion', { timeout: 3000 });
      await p.click('#cmd-opt-act-motion');
      await p.waitForFunction(() => document.documentElement.classList.contains('lenis') && document.documentElement.getAttribute('data-motion') !== 'reduced', { timeout: 3000 });
      console.log('  ✓ No-JS SSR fallback, 360/390/768/1440 responsive checks, sibling spotlight & opt-in motion toggle passed');

      // W4.1: IO throwing on mobile lite -> 0 hidden sections and 0 uncaught errors
      const ioPageErrors = [];
      const onIoErr = (err) => ioPageErrors.push(err.message);
      p.on('pageerror', onIoErr);
      await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      await p.evaluateOnNewDocument(() => {
        localStorage.removeItem('perf');
        localStorage.removeItem('motion');
        window.IntersectionObserver = function () {
          throw new Error('Simulated IO failure');
        };
      });
      await p.goto(idUrl, { waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 650));
      // Scroll into #about & #contact so CSS animation-timeline: view() reveals elements cleanly even if IO fails
      await p.evaluate(() => document.getElementById('about')?.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await new Promise((r) => setTimeout(r, 120));
      const ioFailState = await p.evaluate(() => {
        const visibleHidden = Array.from(document.querySelectorAll('#about, #about .scroll-reveal')).filter((el) => {
          const r = el.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= window.innerHeight && Number.parseFloat(getComputedStyle(el).opacity) < 0.99;
        });
        return {
          tier: document.documentElement.getAttribute('data-perf'),
          hiddenCount: visibleHidden.length
        };
      });
      p.off('pageerror', onIoErr);
      if (ioFailState.tier !== 'rich' || ioFailState.hiddenCount !== 0 || ioPageErrors.length !== 0) {
        throw new Error(`W4 IO fallback failed: state=${JSON.stringify(ioFailState)} errors=${JSON.stringify(ioPageErrors)}`);
      }

      // W4.2 + W4.3: Dynamic resize 1440 (full) -> 390 (rich) tears down Lenis/ScrollTriggers cleanly + pageshow bfcache restore
      const cleanPage = await browser.newPage();
      await cleanPage.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await cleanPage.setViewport({ width: 1440, height: 900, isMobile: false, hasTouch: false });
      await cleanPage.goto(idUrl, { waitUntil: 'networkidle0' });
      await cleanPage.waitForFunction(() => Boolean(window.__smoothScroll?.getDebugInfo?.().hasLenis), { timeout: 5000 });
      await cleanPage.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      await cleanPage.waitForFunction(
        () => document.documentElement.getAttribute('data-perf') === 'rich' && !window.__smoothScroll?.getDebugInfo?.().hasLenis,
        { timeout: 3000 }
      );
      await cleanPage.evaluate(() => {
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        document.getElementById('about')?.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      await new Promise((r) => setTimeout(r, 140));
      const afterResizeBf = await cleanPage.evaluate(() => ({
        debug: window.__smoothScroll?.getDebugInfo?.(),
        hiddenCount: Array.from(document.querySelectorAll('#about, #about .scroll-reveal')).filter((el) => {
          const r = el.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= window.innerHeight && Number.parseFloat(getComputedStyle(el).opacity) < 0.99;
        }).length
      }));
      if (
        afterResizeBf.debug?.tier !== 'rich' ||
        afterResizeBf.debug?.hasLenis ||
        afterResizeBf.debug?.scrollTriggers !== 0 ||
        afterResizeBf.hiddenCount !== 0
      ) {
        throw new Error(`W4 resize/bfcache failed: ${JSON.stringify(afterResizeBf)}`);
      }

      // Verify governor downgrade persistence (1 -> 2 -> 3) in sessionStorage without flapping
      await cleanPage.evaluate(() => {
        window.__smoothScroll?.applyGovernorLevel?.(1);
        window.__smoothScroll?.applyGovernorLevel?.(2);
        window.__smoothScroll?.applyGovernorLevel?.(3);
      });
      await cleanPage.reload({ waitUntil: 'networkidle0' });
      const govReload = await cleanPage.evaluate(() => ({
        tier: document.documentElement.getAttribute('data-perf'),
        storedGov: sessionStorage.getItem('perf_gov_level')
      }));
      if (govReload.tier !== 'lite' || govReload.storedGov !== '3') {
        throw new Error(`Expected governor downgrade persistence across reload, got ${JSON.stringify(govReload)}`);
      }
      await cleanPage.evaluate(() => {
        sessionStorage.removeItem('perf_gov_fx');
        sessionStorage.removeItem('perf_gov_level');
      });
      await cleanPage.reload({ waitUntil: 'networkidle0' });

      // Footer Motion control, ?fx= override, and ?fx-debug=1 HUD checks
      const footerCtrl = await cleanPage.evaluate(() => {
        const reg = document.getElementById('footer-motion-control');
        const btns = Array.from(document.querySelectorAll('#footer-motion-control button'));
        const minH = btns.reduce((m, b) => Math.min(m, b.getBoundingClientRect().height), Infinity);
        return {
          exists: Boolean(reg),
          btnCount: btns.length,
          minH: Math.round(minH),
          hudAbsentByDefault: !document.getElementById('fx-debug-hud')
        };
      });
      if (!footerCtrl.exists || footerCtrl.btnCount !== 7 || footerCtrl.minH < 44 || !footerCtrl.hudAbsentByDefault) {
        throw new Error(`Footer Motion control / HUD default check failed: ${JSON.stringify(footerCtrl)}`);
      }

      await Promise.all([
        cleanPage.waitForNavigation({ waitUntil: 'networkidle0' }),
        cleanPage.click('#footer-motion-control [data-fx-choice="3"]')
      ]);
      const afterFooterClick = await cleanPage.evaluate(() => ({
        tier: document.documentElement.getAttribute('data-perf'),
        fx: document.documentElement.getAttribute('data-fx'),
        storedFx: localStorage.getItem('fx'),
        storedPerf: localStorage.getItem('perf')
      }));
      if (afterFooterClick.tier !== 'rich' || afterFooterClick.fx !== '3' || afterFooterClick.storedFx !== '3') {
        throw new Error(`Footer FX switcher failed: ${JSON.stringify(afterFooterClick)}`);
      }
      await cleanPage.evaluate(() => {
        localStorage.removeItem('fx');
        localStorage.removeItem('perf');
      });

      // Verify ?fx=1 URL override does not write localStorage.fx and ?fx-debug=1 mounts HUD
      await cleanPage.goto(idUrl + '?perf=rich&fx=1&fx-debug=1', { waitUntil: 'networkidle0' });
      await cleanPage.waitForFunction(() => Boolean(document.getElementById('fx-debug-hud')), { timeout: 4000 });
      const fxUrlHudState = await cleanPage.evaluate(() => ({
        fx: document.documentElement.getAttribute('data-fx'),
        storedFx: localStorage.getItem('fx'),
        hudText: document.getElementById('fx-debug-hud')?.textContent || ''
      }));
      if (fxUrlHudState.fx !== '1' || fxUrlHudState.storedFx !== null || !fxUrlHudState.hudText.includes('fx=1')) {
        throw new Error(`URL ?fx=1 & ?fx-debug=1 HUD check failed: ${JSON.stringify(fxUrlHudState)}`);
      }
      await cleanPage.goto(idUrl, { waitUntil: 'networkidle0' });

      // W4.4: 3x open/close cycles of ProjectModal, CommandPalette, and mobile drawer -> scrollLockCount === 0 & focus restored
      for (let cycle = 0; cycle < 3; cycle++) {
        await cleanPage.focus('#cmd-palette-open');
        await cleanPage.click('#cmd-palette-open');
        await cleanPage.waitForSelector('#cmd-palette-dialog[open]', { timeout: 3000 });
        await cleanPage.click('#cmd-palette-close');
        await cleanPage.waitForFunction(() => !document.getElementById('cmd-palette-dialog')?.hasAttribute('open'), { timeout: 2000 });

        await cleanPage.evaluate(() => document.querySelector('#projects [data-project-trigger]')?.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await cleanPage.click('#projects [data-project-trigger]');
        await cleanPage.waitForSelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)', { timeout: 3000 });
        await cleanPage.keyboard.press('Escape');
        await cleanPage.waitForFunction(() => !document.querySelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)'), { timeout: 2000 });

        await cleanPage.click('#mobile-drawer-open');
        await cleanPage.waitForFunction(() => !document.getElementById('mobile-drawer')?.classList.contains('hidden'), { timeout: 2000 });
        await cleanPage.click('#mobile-drawer-close');
        await cleanPage.waitForFunction(() => document.getElementById('mobile-drawer')?.classList.contains('hidden'), { timeout: 2000 });
      }
      const lockState = await cleanPage.evaluate(() => ({
        debug: window.__smoothScroll?.getDebugInfo?.(),
        activeId: document.activeElement?.id || null,
        modalLockedClass: document.documentElement.classList.contains('modal-scroll-locked')
      }));
      if (lockState.debug?.scrollLockCount !== 0 || lockState.modalLockedClass || lockState.activeId !== 'mobile-drawer-open') {
        throw new Error(`W4 scrollLockCount/focus restore failed: ${JSON.stringify(lockState)}`);
      }
      await cleanPage.close();
      console.log('  ✓ W4 tier robustness (IO fallback, 1440->390 teardown, pageshow bfcache, 3x scrollLockCount=0) passed');
    } finally {
      await browser.close();
    }
    console.log('ALL FUNCTIONAL TESTS PASSED!');
  } finally {
    srv.close();
  }
}

run().catch(err => {
  console.error('Functional test failed:', err);
  process.exit(1);
});
