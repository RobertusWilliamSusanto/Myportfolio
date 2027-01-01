import fs from 'fs';
import http from 'http';
import path from 'path';
import { createRequire } from 'module';

const req = createRequire(path.join(process.cwd(), 'package.json'));
const puppeteer = req('puppeteer-core');
function resolveChromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (process.platform === 'win32') return 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium']) {
    if (fs.existsSync(p)) return p;
  }
  return 'google-chrome';
}

const CHROME_PATH = resolveChromePath();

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
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--blink-settings=primaryPointerType=4,primaryHoverType=2']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  // Default adaptive desktop visitor resolves to rich fx=2 with zero Lenis/GSAP
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  await page.goto(pageUrl, { waitUntil: 'networkidle0' });
  await page.waitForFunction(
    () => {
      const modal = document.querySelector('#project-dialog-title, dialog.project-dialog')?.closest('astro-island');
      const cmd = document.querySelector('astro-island[component-url*="CommandPalette"]');
      const dbg = window.__smoothScroll?.getDebugInfo?.();
      return (
        modal &&
        !modal.hasAttribute('ssr') &&
        (!cmd || !cmd.hasAttribute('ssr')) &&
        Boolean(dbg) &&
        dbg.tier === 'rich' &&
        dbg.fx === '2' &&
        !dbg.hasLenis &&
        dbg.scrollTriggers === 0
      );
    },
    { timeout: 6000 }
  );

  // 0. Editorial Full-Viewport Hero, Native Anchor Smooth Scroll, Header Scroll Elevation, Scrub-Out & CSS view() Reveal Check
  const heroCue = await page.$('#hero-scroll-cue a');
  if (!heroCue) {
    throw new Error(`[${lang}] Editorial #hero-scroll-cue missing`);
  }
  const aboutTopDesktop = await page.$eval('#about', (el) => Math.round(el.getBoundingClientRect().top));
  if (aboutTopDesktop < 880) {
    throw new Error(`[${lang}] Expected #about below first 1440x900 fold (top >= 880), got ${aboutTopDesktop}`);
  }

  // Test anchor click smooth glide (native smooth scroll reaches #projects cleanly)
  const projectsTop = await page.$eval('#projects', (el) => el.offsetTop);
  await page.click('#hero a[href="#projects"]');
  await page.waitForFunction((targetY) => window.scrollY >= targetY - 120, { timeout: 3000 }, projectsTop);
  await new Promise((r) => setTimeout(r, 120));
  await page.evaluate(() => window.scrollTo(0, 420));
  await page.waitForFunction(
    () => {
      const header = document.getElementById('site-header');
      const cue = document.getElementById('hero-scroll-cue');
      return Boolean(header && header.classList.contains('is-scrolled') && cue && cue.classList.contains('is-hidden'));
    },
    { timeout: 2500 }
  );
  await page.evaluate(() => document.getElementById('about')?.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForFunction(
    () => {
      const els = Array.from(document.querySelectorAll('#about, #about .scroll-reveal'));
      return els.length > 0 && els.every((el) => {
        const st = getComputedStyle(el);
        return st.opacity === '1' && (st.filter === 'none' || st.filter === 'blur(0px)');
      });
    },
    { timeout: 2500 }
  );
  const aboutReveal = await page.$eval('#about', (el) => ({
    opacity: getComputedStyle(el).opacity,
    filter: getComputedStyle(el).filter
  }));
  if (aboutReveal.opacity !== '1' || (aboutReveal.filter !== 'none' && aboutReveal.filter !== 'blur(0px)')) {
    throw new Error(`[${lang}] #about reveal failed: ${JSON.stringify(aboutReveal)}`);
  }
  console.log(`  ✓ [${lang}] Native Anchor Scroll, Adaptive Rich Tier, Navbar Glass, Cue Hide & CSS Reveal verified`);

  // 1. Language switcher exists and has correct href
  const langLink = await page.$('a[data-lang-switch], a[href*="/en"], a[href="/"]');
  if (!langLink) {
    throw new Error(`[${lang}] Language switcher link not found`);
  }
  console.log(`  ✓ [${lang}] Language switcher present`);

  // 2. Three Architectural Doors (strict WAI-ARIA tablist, zero aria-expanded on role="tab", deep links, Back, keyboard & interruptibility)
  await page.evaluate(() => document.getElementById('projects')?.scrollIntoView({ behavior: 'instant' }));
  await page.waitForFunction(() => Boolean(window.__projectDoors), { timeout: 5000 });
  const doorMeta = await page.evaluate(() => {
    const tabs = Array.from(document.querySelectorAll('#projects-doors [role="tab"]'));
    return {
      count: tabs.length,
      hasAriaExpanded: tabs.some((t) => t.hasAttribute('aria-expanded')),
      activeRoom: document.documentElement.getAttribute('data-active-room'),
      webCards: document.querySelectorAll('#room-web [data-project-card]').length,
      webHidden: document.getElementById('room-web')?.hidden,
      desktopHidden: document.getElementById('room-desktop')?.hidden,
      desktopInert: Boolean(document.getElementById('room-desktop')?.inert),
      aiHidden: document.getElementById('room-ai')?.hidden,
      aiInert: Boolean(document.getElementById('room-ai')?.inert)
    };
  });
  if (
    doorMeta.count !== 3 ||
    doorMeta.hasAriaExpanded ||
    doorMeta.activeRoom !== 'web' ||
    doorMeta.webCards !== 7 ||
    doorMeta.webHidden ||
    !doorMeta.desktopHidden ||
    !doorMeta.desktopInert ||
    !doorMeta.aiHidden ||
    !doorMeta.aiInert
  ) {
    throw new Error(`[${lang}] Initial Doors state invalid: ${JSON.stringify(doorMeta)}`);
  }

  // Click Desktop door -> 3 cards with release metadata + GitHub Releases links
  const doorPreviewCheck = await page.evaluate(() => ({
    webText: document.getElementById('door-web')?.textContent || '',
    desktopText: document.getElementById('door-desktop')?.textContent || ''
  }));
  if (doorPreviewCheck.webText.includes('AI Flagship')) {
    throw new Error(`[${lang}] #door-web must not include "AI Flagship": ${doorPreviewCheck.webText}`);
  }
  if (!doorPreviewCheck.desktopText.includes('Robi (Windows & Android)')) {
    throw new Error(`[${lang}] #door-desktop must include "Robi (Windows & Android)": ${doorPreviewCheck.desktopText}`);
  }

  await page.click('#door-desktop');
  await page.waitForFunction(
    () => document.documentElement.getAttribute('data-active-room') === 'desktop' && !document.getElementById('room-desktop')?.hidden,
    { timeout: 2000 }
  );
  const desktopState = await page.evaluate(() => ({
    hash: window.location.hash,
    cards: document.querySelectorAll('#room-desktop [data-project-card]').length,
    releaseMeta: document.querySelectorAll('#room-desktop [data-release-meta]').length,
    releaseLinks: document.querySelectorAll('#room-desktop a[href*="/releases"]').length,
    unduhinMeta: document.querySelector('#room-desktop [data-project-id="unduhin"] [data-release-meta]')?.textContent || '',
    cutroomMeta: document.querySelector('#room-desktop [data-project-id="cutroom"] [data-release-meta]')?.textContent || '',
    robiMeta: document.querySelector('#room-desktop [data-project-id="robi"] [data-release-meta]')?.textContent || ''
  }));
  if (
    desktopState.hash !== '#projects-desktop' ||
    desktopState.cards !== 3 ||
    desktopState.releaseMeta !== 3 ||
    desktopState.releaseLinks !== 3 ||
    !desktopState.unduhinMeta.includes('v1.1.0') ||
    !desktopState.cutroomMeta.includes('v1.0.1') ||
    !desktopState.robiMeta.includes('v0.6.0') ||
    !desktopState.robiMeta.includes('Windows + Android')
  ) {
    throw new Error(`[${lang}] Desktop room invalid: ${JSON.stringify(desktopState)}`);
  }

  // Click AI door -> 1 flagship card + YoloDemo
  await page.click('#door-ai');
  await page.waitForFunction(
    () => document.documentElement.getAttribute('data-active-room') === 'ai' && !document.getElementById('room-ai')?.hidden,
    { timeout: 2000 }
  );
  const aiState = await page.evaluate(() => ({
    hash: window.location.hash,
    cards: document.querySelectorAll('#room-ai [data-project-card]').length,
    hasParallax: Boolean(document.querySelector('#room-ai [data-parallax-media]'))
  }));
  if (aiState.hash !== '#projects-ai' || aiState.cards !== 1 || !aiState.hasParallax) {
    throw new Error(`[${lang}] AI room invalid: ${JSON.stringify(aiState)}`);
  }

  // Browser Back restores #projects-desktop
  await page.goBack();
  await page.waitForFunction(
    () => window.location.hash === '#projects-desktop' && document.documentElement.getAttribute('data-active-room') === 'desktop',
    { timeout: 2500 }
  );

  // Keyboard navigation: Home -> web, ArrowRight -> desktop, Escape inside panel -> focus back to #door-desktop
  await page.focus('#door-desktop');
  await page.keyboard.press('Home');
  await page.waitForFunction(() => document.documentElement.getAttribute('data-active-room') === 'web', { timeout: 1500 });
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.documentElement.getAttribute('data-active-room') === 'desktop', { timeout: 1500 });
  await page.focus('#room-desktop [data-project-trigger]');
  await page.keyboard.press('Escape');
  const focusedAfterEsc = await page.evaluate(() => document.activeElement?.id);
  if (focusedAfterEsc !== 'door-desktop') {
    throw new Error(`[${lang}] Expected Escape inside panel to focus #door-desktop, got "${focusedAfterEsc}"`);
  }

  // Rapid back-and-forth clicking (interruptible WAAPI)
  await page.click('#door-ai');
  await page.click('#door-desktop');
  await page.click('#door-web');
  await page.waitForFunction(
    () => {
      if (document.documentElement.getAttribute('data-active-room') !== 'web') return false;
      const cards = Array.from(document.querySelectorAll('#room-web [data-project-card]'));
      return cards.length === 7 && cards.every((c) => Number.parseFloat(getComputedStyle(c).opacity) >= 0.99);
    },
    { timeout: 1500 }
  );
  console.log(`  ✓ [${lang}] Three Architectural Doors (ARIA, Back, keyboard, Escape, rapid clicks) verified`);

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

  const rgraphTrigger = await page.$('#projects [data-project-trigger="rgraph"]');
  if (!rgraphTrigger) {
    throw new Error(`[${lang}] rgraph modal trigger not found`);
  }
  await rgraphTrigger.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await rgraphTrigger.click();
  await page.waitForSelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)', { timeout: 3000 });
  const rgraphDialogState = await page.evaluate(() => {
    const dlg = document.querySelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)');
    const title = dlg?.querySelector('#project-dialog-title')?.textContent?.trim() || '';
    const anchors = Array.from(dlg?.querySelectorAll('a[href]') || []).map((a) => ({
      href: a.getAttribute('href'),
      target: a.getAttribute('target'),
      rel: a.getAttribute('rel')
    }));
    return { title, anchors };
  });
  const hasRgraphDemo = rgraphDialogState.anchors.some(
    (a) =>
      a.href === 'https://rgraph-nypst2a29-robertuswilliamsusantos-projects.vercel.app/' &&
      a.target === '_blank' &&
      a.rel === 'noopener noreferrer'
  );
  const hasRgraphRepo = rgraphDialogState.anchors.some(
    (a) =>
      a.href === 'https://github.com/RobertusWilliamSusanto/rgraph' &&
      a.target === '_blank' &&
      a.rel === 'noopener noreferrer'
  );
  if (!rgraphDialogState.title.includes('Rgraph') || !hasRgraphDemo || !hasRgraphRepo) {
    throw new Error(`[${lang}] rgraph ProjectModal verification failed: ${JSON.stringify(rgraphDialogState)}`);
  }
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, 250));
  console.log(`  ✓ [${lang}] rgraph ProjectModal links & trigger verified`);

  await page.click('#door-desktop');
  await page.waitForFunction(() => document.documentElement.getAttribute('data-active-room') === 'desktop', { timeout: 2000 });
  const unduhinTrigger = await page.$('#projects [data-project-trigger="unduhin"]');
  if (!unduhinTrigger) {
    throw new Error(`[${lang}] unduhin modal trigger not found`);
  }
  await unduhinTrigger.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await unduhinTrigger.click();
  await page.waitForSelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)', { timeout: 3000 });
  const unduhinDialogState = await page.evaluate(() => {
    const dlg = document.querySelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)');
    const title = dlg?.querySelector('#project-dialog-title')?.textContent?.trim() || '';
    const anchors = Array.from(dlg?.querySelectorAll('a[href]') || []).map((a) => ({
      href: a.getAttribute('href'),
      target: a.getAttribute('target'),
      rel: a.getAttribute('rel')
    }));
    return { title, anchors };
  });
  const hasUnduhinRepo = unduhinDialogState.anchors.some(
    (a) =>
      a.href === 'https://github.com/RobertusWilliamSusanto/unduhin' &&
      a.target === '_blank' &&
      a.rel === 'noopener noreferrer'
  );
  const hasUnduhinRelease = unduhinDialogState.anchors.some(
    (a) =>
      a.href === 'https://github.com/RobertusWilliamSusanto/unduhin/releases/latest' &&
      a.target === '_blank' &&
      a.rel === 'noopener noreferrer'
  );
  if (!unduhinDialogState.title.includes('unduhin') || !hasUnduhinRepo || !hasUnduhinRelease) {
    throw new Error(`[${lang}] unduhin ProjectModal verification failed: ${JSON.stringify(unduhinDialogState)}`);
  }
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, 250));
  console.log(`  ✓ [${lang}] unduhin ProjectModal links & trigger verified`);

  const cutroomTrigger = await page.$('#projects [data-project-trigger="cutroom"]');
  if (!cutroomTrigger) {
    throw new Error(`[${lang}] cutroom modal trigger not found`);
  }
  await cutroomTrigger.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await cutroomTrigger.click();
  await page.waitForSelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)', { timeout: 3000 });
  const cutroomDialogState = await page.evaluate(() => {
    const dlg = document.querySelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)');
    const title = dlg?.querySelector('#project-dialog-title')?.textContent?.trim() || '';
    const anchors = Array.from(dlg?.querySelectorAll('a[href]') || []).map((a) => ({
      href: a.getAttribute('href'),
      target: a.getAttribute('target'),
      rel: a.getAttribute('rel')
    }));
    return { title, anchors };
  });
  const hasCutroomRepo = cutroomDialogState.anchors.some(
    (a) =>
      a.href === 'https://github.com/RobertusWilliamSusanto/Cutroom' &&
      a.target === '_blank' &&
      a.rel === 'noopener noreferrer'
  );
  const hasCutroomRelease = cutroomDialogState.anchors.some(
    (a) =>
      a.href === 'https://github.com/RobertusWilliamSusanto/Cutroom/releases/latest' &&
      a.target === '_blank' &&
      a.rel === 'noopener noreferrer'
  );
  if (!cutroomDialogState.title.includes('Cutroom') || !hasCutroomRepo || !hasCutroomRelease) {
    throw new Error(`[${lang}] cutroom ProjectModal verification failed: ${JSON.stringify(cutroomDialogState)}`);
  }
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, 250));
  console.log(`  ✓ [${lang}] cutroom ProjectModal links & trigger verified`);

  const robiTrigger = await page.$('#projects [data-project-trigger="robi"]');
  if (!robiTrigger) {
    throw new Error(`[${lang}] robi modal trigger not found`);
  }
  await robiTrigger.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await robiTrigger.click();
  await page.waitForSelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)', { timeout: 3000 });
  const robiDialogState = await page.evaluate(() => {
    const dlg = document.querySelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)');
    const title = dlg?.querySelector('#project-dialog-title')?.textContent?.trim() || '';
    const anchors = Array.from(dlg?.querySelectorAll('a[href]') || []).map((a) => ({
      href: a.getAttribute('href'),
      target: a.getAttribute('target'),
      rel: a.getAttribute('rel')
    }));
    return { title, anchors };
  });
  const hasRobiRepo = robiDialogState.anchors.some(
    (a) =>
      a.href === 'https://github.com/RobertusWilliamSusanto/Robi' &&
      a.target === '_blank' &&
      a.rel === 'noopener noreferrer'
  );
  const hasRobiRelease = robiDialogState.anchors.some(
    (a) =>
      a.href === 'https://github.com/RobertusWilliamSusanto/Robi/releases/latest' &&
      a.target === '_blank' &&
      a.rel === 'noopener noreferrer'
  );
  if (!robiDialogState.title.includes('Robi') || !hasRobiRepo || !hasRobiRelease) {
    throw new Error(`[${lang}] robi ProjectModal verification failed: ${JSON.stringify(robiDialogState)}`);
  }
  await page.click('#modal-tab-architecture');
  await new Promise(r => setTimeout(r, 220));
  const robiModalLayout = await page.evaluate(() => {
    const dlg = document.querySelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)');
    const panel = document.getElementById('project-modal-tabpanel');
    const footer = dlg?.querySelector('[data-modal-footer]');
    if (!dlg || !panel || !footer) return { ok: false, reason: 'missing dlg/panel/footer' };
    const dlgRect = dlg.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const footerRect = footer.getBoundingClientRect();
    const panelStyle = getComputedStyle(panel);
    const footerStyle = getComputedStyle(footer);
    return {
      ok: true,
      overflowY: panelStyle.overflowY,
      footerBg: footerStyle.backgroundColor,
      panelBottom: Math.round(panelRect.bottom),
      footerTop: Math.round(footerRect.top),
      footerBottom: Math.round(footerRect.bottom),
      dlgBottom: Math.round(dlgRect.bottom),
      panelScrollHeight: panel.scrollHeight,
      panelClientHeight: panel.clientHeight
    };
  });
  if (
    !robiModalLayout.ok ||
    (robiModalLayout.overflowY !== 'auto' && robiModalLayout.overflowY !== 'scroll') ||
    robiModalLayout.footerBg === 'rgba(0, 0, 0, 0)' ||
    robiModalLayout.footerBg === 'transparent' ||
    robiModalLayout.panelBottom > robiModalLayout.footerTop + 1 ||
    robiModalLayout.footerBottom > robiModalLayout.dlgBottom + 1
  ) {
    throw new Error(`[${lang}] robi modal 3-part layout/scroll invalid: ${JSON.stringify(robiModalLayout)}`);
  }
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, 250));
  console.log(`  ✓ [${lang}] robi ProjectModal links, trigger & 3-part scroll layout verified`);

  // 4. Copy email button functional
  const emailBtn = await page.$('button[data-action="copy-email"]');
  if (!emailBtn) throw new Error(`[${lang}] Copy email button missing`);
  await emailBtn.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await emailBtn.click();
  await page.waitForFunction(
    () => Boolean(document.getElementById('clipboard-live')?.textContent?.includes('robertuswilliamsusanto@gmail.com')),
    { timeout: 2500 }
  );
  console.log(`  ✓ [${lang}] Copy email button functional`);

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
  await page.focus('#cmd-palette-input');
  for (const kw of ['Next.js', 'AI', 'PDF', 'IndexedDB', 'Web Worker', lang === 'id' ? 'semantik' : 'Semantic Search']) {
    await page.$eval('#cmd-palette-input', (el) => {
      el.select();
    });
    await page.keyboard.press('Backspace');
    await page.type('#cmd-palette-input', kw);
    const rgraphVisible = await page.evaluate(() => {
      const opt = document.getElementById('cmd-opt-proj-rgraph');
      return Boolean(opt && !opt.hidden);
    });
    if (!rgraphVisible) {
      throw new Error(`[${lang}] Command Palette search for "${kw}" did not surface Rgraph`);
    }
  }
  await page.$eval('#cmd-palette-input', (el) => {
    el.select();
  });
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Escape');
  console.log(`  ✓ [${lang}] Lazy Command Palette (button + Ctrl+K + Rgraph keyword search + Esc) verified`);

  // Verify deep link loads directly into room AND scrolls to #projects, plus language switch hash preservation
  await page.goto(`${pageUrl}#projects-ai`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => Boolean(window.__projectDoors && document.documentElement.getAttribute('data-active-room') === 'ai'), { timeout: 4000 });
  await new Promise((r) => setTimeout(r, 150));
  const deepAi = await page.evaluate(() => {
    const r = document.getElementById('projects')?.getBoundingClientRect();
    return { room: document.documentElement.getAttribute('data-active-room'), projTop: r ? Math.round(r.top) : 9999 };
  });
  if (deepAi.room !== 'ai' || deepAi.projTop > 220) {
    throw new Error(`[${lang}] Deep link #projects-ai failed to open/scroll: ${JSON.stringify(deepAi)}`);
  }
  console.log(`  ✓ [${lang}] Deep link #projects-ai scroll verified (top=${deepAi.projTop}px)`);

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.goto(`${pageUrl}#projects-desktop`, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => document.documentElement.getAttribute('data-active-room') === 'desktop', { timeout: 3000 });
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 8000 }),
    page.click('header [data-action="lang-switch"]')
  ]);
  const afterLangSwitch = await page.evaluate(() => ({
    hash: window.location.hash,
    room: document.documentElement.getAttribute('data-active-room')
  }));
  if (afterLangSwitch.hash !== '#projects-desktop' || afterLangSwitch.room !== 'desktop') {
    throw new Error(`[${lang}] Language switch lost room/hash: ${JSON.stringify(afterLangSwitch)}`);
  }
  console.log(`  ✓ [${lang}] Language switch preserved #projects-desktop and active room`);

  await browser.close();
}

async function run() {
  console.log('=== RUNNING FUNCTIONAL INTERACTIVITY TESTS ===');
  const urlIdx = process.argv.indexOf('--url');
  const externalUrl = urlIdx !== -1 && process.argv[urlIdx + 1] ? process.argv[urlIdx + 1].replace(/\/$/, '') : null;
  const srv = externalUrl ? null : await startServer(4177);
  const idUrl = `${externalUrl || 'http://127.0.0.1:4177'}/`;
  const enUrl = `${externalUrl || 'http://127.0.0.1:4177'}/en`;

  try {
    await testPage(idUrl, 'id');
    await testPage(enUrl, 'en');

    // Verify no-JS SSR fallback + dark/light + 360/390/768/1440 responsive bounds
    const browser = await puppeteer.launch({
      executablePath: CHROME_PATH,
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--blink-settings=primaryPointerType=4,primaryHoverType=2']
    });
    try {
      const p = await browser.newPage();
      await p.setJavaScriptEnabled(false);
      await p.goto(idUrl, { waitUntil: 'load' });
      const noJsState = await p.evaluate(() => {
        const about = document.getElementById('about');
        const h1 = document.querySelector('#hero h1');
        const noJsCards = document.querySelectorAll('#projects [data-project-card]').length;
        const hiddenRooms = Array.from(document.querySelectorAll('[data-room-panel]')).filter(
          (el) => el.hidden || getComputedStyle(el).display === 'none'
        ).length;
        const hiddenScrollEls = Array.from(document.querySelectorAll('.scroll-reveal')).filter(
          (el) => Number.parseFloat(getComputedStyle(el).opacity) < 0.99
        ).length;
        return {
          hasRevealReady: document.documentElement.classList.contains('js-reveal-ready'),
          h1Len: h1?.textContent?.trim().length || 0,
          noJsCards,
          hiddenRooms,
          aboutOpacity: about ? getComputedStyle(about).opacity : '0',
          aboutFilter: about ? getComputedStyle(about).filter : 'blur(10px)',
          hiddenScrollEls
        };
      });
      if (
        noJsState.hasRevealReady ||
        noJsState.h1Len < 10 ||
        noJsState.noJsCards !== 11 ||
        noJsState.hiddenRooms !== 0 ||
        noJsState.aboutOpacity !== '1' ||
        noJsState.aboutFilter !== 'none' ||
        noJsState.hiddenScrollEls !== 0
      ) {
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
      // Verify mobile 390x844 Robi Architecture tab scrolls internally without overlapping footer
      await p.click('#door-desktop');
      await p.waitForFunction(() => document.documentElement.getAttribute('data-active-room') === 'desktop', { timeout: 2000 });
      await p.click('#projects [data-project-trigger="robi"]');
      await p.waitForSelector('dialog.project-dialog[open]', { timeout: 3000 });
      await p.click('#modal-tab-architecture');
      await new Promise((r) => setTimeout(r, 220));
      const mobileRobiModal = await p.evaluate(() => {
        const dlg = document.querySelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)');
        const panel = document.getElementById('project-modal-tabpanel');
        const footer = dlg?.querySelector('[data-modal-footer]');
        if (!dlg || !panel || !footer) return { ok: false };
        const dlgRect = dlg.getBoundingClientRect();
        const panelRect = panel.getBoundingClientRect();
        const footerRect = footer.getBoundingClientRect();
        return {
          ok: true,
          scrollHeight: panel.scrollHeight,
          clientHeight: panel.clientHeight,
          panelBottom: Math.round(panelRect.bottom),
          footerTop: Math.round(footerRect.top),
          footerBottom: Math.round(footerRect.bottom),
          dlgBottom: Math.round(dlgRect.bottom)
        };
      });
      if (
        !mobileRobiModal.ok ||
        mobileRobiModal.scrollHeight <= mobileRobiModal.clientHeight ||
        mobileRobiModal.panelBottom > mobileRobiModal.footerTop + 1 ||
        mobileRobiModal.footerBottom > mobileRobiModal.dlgBottom + 1
      ) {
        throw new Error(`Mobile 390x844 Robi Architecture modal scroll/overlap check failed: ${JSON.stringify(mobileRobiModal)}`);
      }
      await p.keyboard.press('Escape');
      await p.waitForFunction(() => !document.documentElement.classList.contains('modal-scroll-locked'), { timeout: 2000 });
      console.log('  ✓ [mobile 390x844] Robi Architecture modal internal scroll & non-overlapping footer verified');
      await p.setViewport({ width: 1440, height: 900, isMobile: false, hasTouch: false });
      await p.goto(idUrl, { waitUntil: 'load' });
      for (const w of [360, 390, 768, 1440]) {
        await p.setViewport({ width: w, height: 844 });
        await p.goto(idUrl, { waitUntil: 'load' });
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
        if (overflow) throw new Error(`Horizontal overflow detected on ID at width ${w}px`);
        const brandHeight = await p.$eval('header a[href="#about"] span', (el) => el.getBoundingClientRect().height);
        if (brandHeight > 26) throw new Error(`Navbar brand wrapped onto multiple lines at width ${w}px (${brandHeight}px)`);
      }
      await p.setViewport({ width: 390, height: 844 });
      await p.goto(enUrl, { waitUntil: 'load' });
      const enMobileOverflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      if (enMobileOverflow) throw new Error('Horizontal overflow detected on EN at width 390px');
      // Verify adaptive default + OS prefers-reduced-motion: reduce => lite + paused infinite animations, single Command Palette toggle, and ?perf= URL overrides
      await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      await p.setViewport({ width: 1440, height: 844, isMobile: false, hasTouch: false });
      await p.goto(idUrl, { waitUntil: 'networkidle0' });
      const autoReduceState = await p.evaluate(() => {
        const dot = document.querySelector('.status-dot-pulse');
        const cueSvg = document.querySelector('#hero-scroll-cue svg');
        const ovBtn = document.getElementById('motion-override-enable');
        return {
          dataPerf: document.documentElement.getAttribute('data-perf'),
          dataReduceAuto: document.documentElement.getAttribute('data-reduce-auto'),
          statusText: document.getElementById('motion-status-label')?.textContent || '',
          switchChecked: document.getElementById('motion-reduce-switch')?.getAttribute('aria-checked'),
          overrideVisible: Boolean(ovBtn && !ovBtn.classList.contains('hidden')),
          hasLenis: document.documentElement.classList.contains('lenis'),
          hasGsap: document.documentElement.dataset.gsapReady === '1',
          dotPlayState: dot ? getComputedStyle(dot, '::after').animationPlayState : '',
          cuePlayState: cueSvg ? getComputedStyle(cueSvg).animationPlayState : ''
        };
      });
      if (
        autoReduceState.dataPerf !== 'lite' ||
        autoReduceState.dataReduceAuto !== 'true' ||
        !autoReduceState.statusText.includes('preferensi sistem') ||
        autoReduceState.switchChecked !== 'true' ||
        !autoReduceState.overrideVisible ||
        autoReduceState.hasLenis ||
        autoReduceState.hasGsap ||
        autoReduceState.dotPlayState !== 'paused' ||
        autoReduceState.cuePlayState !== 'paused'
      ) {
        throw new Error(`Expected adaptive + OS reduce => lite & paused infinite animations, got ${JSON.stringify(autoReduceState)}`);
      }
      await p.click('#cmd-palette-open');
      await p.waitForSelector('#cmd-opt-act-motion', { timeout: 3000 });
      const cmdPerfState = await p.evaluate(() => ({
        hasMotionToggle: Boolean(document.getElementById('cmd-opt-act-motion')),
        hasOldPerfCmds: Boolean(
          document.getElementById('cmd-opt-act-perf-auto') ||
          document.getElementById('cmd-opt-act-perf-rich') ||
          document.getElementById('cmd-opt-act-perf-full') ||
          document.getElementById('cmd-opt-act-perf-lite') ||
          document.getElementById('cmd-opt-act-fx-1') ||
          document.getElementById('cmd-opt-act-fx-2') ||
          document.getElementById('cmd-opt-act-fx-3')
        )
      }));
      if (!cmdPerfState.hasMotionToggle || cmdPerfState.hasOldPerfCmds) {
        throw new Error(`Expected single Motion toggle without legacy perf/fx entries in Command Palette, got ${JSON.stringify(cmdPerfState)}`);
      }
      await p.keyboard.press('Escape');

      // Verify ?perf=rich / lite overrides work and ?perf=full is silently ignored without persisting to localStorage
      await p.goto(idUrl + '?perf=rich', { waitUntil: 'networkidle0' });
      const urlRichStored = await p.evaluate(() => ({
        perfAttr: document.documentElement.getAttribute('data-perf'),
        storedPerf: localStorage.getItem('perf'),
        storedMotion: localStorage.getItem('motion')
      }));
      if (urlRichStored.perfAttr !== 'rich' || urlRichStored.storedPerf !== null || urlRichStored.storedMotion !== null) {
        throw new Error(`Expected ?perf=rich override without persisting localStorage, got ${JSON.stringify(urlRichStored)}`);
      }
      await p.goto(idUrl + '?perf=lite', { waitUntil: 'networkidle0' });
      const urlLiteStored = await p.evaluate(() => ({
        perfAttr: document.documentElement.getAttribute('data-perf'),
        storedPerf: localStorage.getItem('perf')
      }));
      if (urlLiteStored.perfAttr !== 'lite' || urlLiteStored.storedPerf !== null) {
        throw new Error(`Expected ?perf=lite override without persisting localStorage, got ${JSON.stringify(urlLiteStored)}`);
      }
      await p.goto(idUrl + '?perf=full', { waitUntil: 'networkidle0' });
      const urlOverrideStored = await p.evaluate(() => ({
        perfAttr: document.documentElement.getAttribute('data-perf'),
        storedPerf: localStorage.getItem('perf'),
        storedMotion: localStorage.getItem('motion')
      }));
      if (urlOverrideStored.perfAttr !== 'lite' || urlOverrideStored.storedPerf !== null || urlOverrideStored.storedMotion !== null) {
        throw new Error(`Expected ?perf=full to be ignored (resolving to lite under OS reduce) without persisting localStorage, got ${JSON.stringify(urlOverrideStored)}`);
      }

      // Verify desktop rich (explicit normal over OS reduce) enables capability-gated sibling spotlight (:has()) without Lenis, and toggles cleanly via Command Palette
      await p.evaluate(() => localStorage.setItem('motion', 'normal'));
      await p.goto(idUrl, { waitUntil: 'networkidle0' });
      const richDesktop = await p.evaluate(() => ({
        tier: document.documentElement.getAttribute('data-perf'),
        fx: document.documentElement.getAttribute('data-fx'),
        hasLenis: document.documentElement.classList.contains('lenis')
      }));
      if (richDesktop.tier !== 'rich' || richDesktop.fx !== '2' || richDesktop.hasLenis) {
        throw new Error(`Expected desktop rich fx=2 without Lenis, got ${JSON.stringify(richDesktop)}`);
      }
      const cards = await p.$$('#room-web .card-interactive');
      if (cards.length < 2) throw new Error('Expected at least 2 project cards for sibling spotlight check');
      await p.evaluate(() => document.querySelectorAll('#room-web .card-interactive')[0].scrollIntoView({ block: 'center', behavior: 'instant' }));
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await cards[0].hover();
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await p.waitForFunction(() => {
        const list = document.querySelectorAll('#room-web .card-interactive');
        const target = list[1]?.firstElementChild || list[1];
        return Boolean(target && Number.parseFloat(getComputedStyle(target).opacity) <= 0.85);
      }, { timeout: 3000 });

      // Opt into reduced motion via Command Palette toggle
      await p.click('#cmd-palette-open');
      await p.waitForSelector('#cmd-opt-act-motion', { timeout: 3000 });
      await p.click('#cmd-opt-act-motion');
      await new Promise((r) => setTimeout(r, 150));
      const optInState = await p.evaluate(() => {
        const list = document.querySelectorAll('#room-web .card-interactive');
        const target = list[1]?.firstElementChild || list[1];
        return {
          dataPerf: document.documentElement.getAttribute('data-perf'),
          dataMotion: document.documentElement.getAttribute('data-motion'),
          hasLenis: document.documentElement.classList.contains('lenis'),
          stored: localStorage.getItem('motion'),
          siblingOpacity: target ? Number.parseFloat(getComputedStyle(target).opacity) : 0
        };
      });
      if (optInState.dataPerf !== 'lite' || optInState.dataMotion !== 'reduced' || optInState.hasLenis || optInState.stored !== 'reduced' || optInState.siblingOpacity < 0.99) {
        throw new Error(`Expected opt-in reduced motion via Command Palette, got ${JSON.stringify(optInState)}`);
      }
      // Restore adaptive rich motion cleanly via Command Palette
      await p.click('#cmd-palette-open');
      await p.waitForSelector('#cmd-opt-act-motion', { timeout: 3000 });
      await p.click('#cmd-opt-act-motion');
      await p.waitForFunction(() => document.documentElement.getAttribute('data-perf') === 'rich' && document.documentElement.getAttribute('data-motion') !== 'reduced', { timeout: 3000 });
      console.log('  ✓ No-JS SSR fallback, 360/390/768/1440 responsive checks, sibling spotlight & single motion toggle passed');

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

      // W4.2 + W4.3: Adaptive 1440->390 + rich teardown on reduced-motion toggle + pageshow bfcache restore
      const cleanPage = await browser.newPage();
      await cleanPage.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await cleanPage.setViewport({ width: 1440, height: 900, isMobile: false, hasTouch: false });
      await cleanPage.goto(idUrl, { waitUntil: 'networkidle0' });
      await cleanPage.waitForFunction(() => document.documentElement.getAttribute('data-perf') === 'rich' && Boolean(window.__smoothScroll?.getDebugInfo?.()), { timeout: 5000 });
      await cleanPage.click('#motion-reduce-switch');
      await cleanPage.waitForFunction(
        () => document.documentElement.getAttribute('data-perf') === 'lite' && document.documentElement.getAttribute('data-motion') === 'reduced' && !window.__smoothScroll?.getDebugInfo?.().hasLenis,
        { timeout: 3000 }
      );
      await cleanPage.evaluate(() => localStorage.removeItem('motion'));
      await cleanPage.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      await cleanPage.goto(idUrl, { waitUntil: 'networkidle0' });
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

      // Verify governor downgrade persistence (1 -> 2 -> 3) in sessionStorage + live Footer status label
      await cleanPage.waitForFunction(() => Boolean(window.__smoothScroll?.applyGovernorLevel && window.__aliveReadyMs), { timeout: 5000 });
      await cleanPage.evaluate(() => {
        window.__smoothScroll?.applyGovernorLevel?.(1);
        window.__smoothScroll?.applyGovernorLevel?.(2);
        window.__smoothScroll?.applyGovernorLevel?.(3);
      });
      const govLiveText = await cleanPage.$eval('#motion-status-label', (el) => el.textContent || '');
      if (!govLiveText.includes('disederhanakan otomatis')) {
        throw new Error(`Expected live Governor status label, got "${govLiveText}"`);
      }
      await cleanPage.reload({ waitUntil: 'networkidle0' });
      const govReload = await cleanPage.evaluate(() => ({
        tier: document.documentElement.getAttribute('data-perf'),
        storedGov: sessionStorage.getItem('perf_gov_level'),
        statusText: document.getElementById('motion-status-label')?.textContent || ''
      }));
      if (govReload.tier !== 'lite' || govReload.storedGov !== '3' || !govReload.statusText.includes('disederhanakan otomatis')) {
        throw new Error(`Expected governor downgrade persistence across reload, got ${JSON.stringify(govReload)}`);
      }
      await cleanPage.evaluate(() => {
        sessionStorage.removeItem('perf_gov_fx');
        sessionStorage.removeItem('perf_gov_level');
      });
      await cleanPage.reload({ waitUntil: 'networkidle0' });

      // Footer single reduced-motion switch, aria-live, contrast, OS-reduce override, and ?fx-debug=1 HUD checks
      const footerCtrl = await cleanPage.evaluate(() => {
        const reg = document.getElementById('footer-motion-control');
        const sw = document.getElementById('motion-reduce-switch');
        const st = document.getElementById('motion-status-label');
        const btns = Array.from(document.querySelectorAll('#footer-motion-control button'));
        const minH = sw ? sw.getBoundingClientRect().height : 0;

        const parseRgb = (s) => {
          const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
        };
        const lum = ([r, g, b]) => {
          const f = (c) => {
            const v = c / 255;
            return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
          };
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const ratio = (c1, c2) => {
          const l1 = lum(c1);
          const l2 = lum(c2);
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        };
        const swCs = sw ? getComputedStyle(sw) : null;
        const stCs = st ? getComputedStyle(st) : null;
        const footerCs = reg?.closest('footer') ? getComputedStyle(reg.closest('footer')) : null;
        return {
          exists: Boolean(reg),
          hasSwitch: Boolean(sw && sw.getAttribute('role') === 'switch'),
          ariaChecked: sw?.getAttribute('aria-checked'),
          ariaLive: st?.getAttribute('aria-live'),
          btnCount: btns.length,
          minH: Math.round(minH),
          hudAbsentByDefault: !document.getElementById('fx-debug-hud'),
          swContrast: swCs ? Number(ratio(parseRgb(swCs.color), parseRgb(swCs.backgroundColor)).toFixed(2)) : 0,
          stContrast: stCs && footerCs ? Number(ratio(parseRgb(stCs.color), parseRgb(footerCs.backgroundColor)).toFixed(2)) : 0
        };
      });
      if (
        !footerCtrl.exists ||
        !footerCtrl.hasSwitch ||
        footerCtrl.ariaChecked !== 'false' ||
        footerCtrl.ariaLive !== 'polite' ||
        footerCtrl.btnCount !== 2 ||
        footerCtrl.minH < 44 ||
        !footerCtrl.hudAbsentByDefault ||
        footerCtrl.swContrast < 4.5 ||
        footerCtrl.stContrast < 4.5
      ) {
        throw new Error(`Footer single switch / contrast / HUD default check failed: ${JSON.stringify(footerCtrl)}`);
      }

      // Live toggle OFF -> ON -> OFF without reload
      await cleanPage.click('#motion-reduce-switch');
      const afterSwitchOn = await cleanPage.evaluate(() => ({
        ariaChecked: document.getElementById('motion-reduce-switch')?.getAttribute('aria-checked'),
        tier: document.documentElement.getAttribute('data-perf'),
        motion: document.documentElement.getAttribute('data-motion'),
        status: document.getElementById('motion-status-label')?.textContent,
        storedMotion: localStorage.getItem('motion')
      }));
      if (
        afterSwitchOn.ariaChecked !== 'true' ||
        afterSwitchOn.tier !== 'lite' ||
        afterSwitchOn.motion !== 'reduced' ||
        afterSwitchOn.storedMotion !== 'reduced' ||
        !afterSwitchOn.status?.includes('dikurangi')
      ) {
        throw new Error(`Footer switch ON failed: ${JSON.stringify(afterSwitchOn)}`);
      }

      await cleanPage.click('#motion-reduce-switch');
      const afterSwitchOff = await cleanPage.evaluate(() => ({
        ariaChecked: document.getElementById('motion-reduce-switch')?.getAttribute('aria-checked'),
        tier: document.documentElement.getAttribute('data-perf'),
        motion: document.documentElement.getAttribute('data-motion'),
        status: document.getElementById('motion-status-label')?.textContent,
        storedMotion: localStorage.getItem('motion')
      }));
      if (
        afterSwitchOff.ariaChecked !== 'false' ||
        afterSwitchOff.tier !== 'rich' ||
        afterSwitchOff.motion !== null ||
        afterSwitchOff.storedMotion !== 'normal' ||
        !afterSwitchOff.status?.includes('adaptif')
      ) {
        throw new Error(`Footer switch OFF failed: ${JSON.stringify(afterSwitchOff)}`);
      }

      // Verify OS reduce override button ("Aktifkan animasi") in Footer
      await cleanPage.evaluate(() => localStorage.removeItem('motion'));
      await cleanPage.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      await cleanPage.goto(idUrl, { waitUntil: 'networkidle0' });
      const osOverridePre = await cleanPage.evaluate(() => ({
        tier: document.documentElement.getAttribute('data-perf'),
        overrideVisible: !document.getElementById('motion-override-enable')?.classList.contains('hidden')
      }));
      if (osOverridePre.tier !== 'lite' || !osOverridePre.overrideVisible) {
        throw new Error(`Expected OS reduce override button visible, got ${JSON.stringify(osOverridePre)}`);
      }
      await cleanPage.click('#motion-override-enable');
      const osOverridePost = await cleanPage.evaluate(() => ({
        tier: document.documentElement.getAttribute('data-perf'),
        overrideVisible: !document.getElementById('motion-override-enable')?.classList.contains('hidden'),
        storedMotion: localStorage.getItem('motion')
      }));
      if (osOverridePost.tier !== 'rich' || osOverridePost.overrideVisible || osOverridePost.storedMotion !== 'normal') {
        throw new Error(`OS reduce override button failed: ${JSON.stringify(osOverridePost)}`);
      }
      await cleanPage.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await cleanPage.evaluate(() => localStorage.removeItem('motion'));

      // Verify ?fx=1 URL override does not write localStorage.fx and ?fx-debug=1 mounts HUD
      await cleanPage.goto(idUrl + '?perf=rich&fx=1&fx-debug=1', { waitUntil: 'networkidle0' });
      await cleanPage.waitForFunction(() => Boolean(document.getElementById('fx-debug-hud')), { timeout: 4000 });
      const fxUrlHudState = await cleanPage.evaluate(() => ({
        fx: document.documentElement.getAttribute('data-fx'),
        storedFx: localStorage.getItem('fx'),
        storedPerf: localStorage.getItem('perf'),
        hudText: document.getElementById('fx-debug-hud')?.textContent || ''
      }));
      if (fxUrlHudState.fx !== '1' || fxUrlHudState.storedFx !== null || fxUrlHudState.storedPerf !== null || !fxUrlHudState.hudText.includes('fx=1')) {
        throw new Error(`URL ?fx=1 & ?fx-debug=1 HUD check failed: ${JSON.stringify(fxUrlHudState)}`);
      }
      await cleanPage.goto(idUrl, { waitUntil: 'networkidle0' });

      // W4.4: Verify mobile floating pill & tablist doors layout + 3x open/close cycles of CommandPalette & ProjectModal -> scrollLockCount === 0
      const mobileLayoutState = await cleanPage.evaluate(() => {
        const drawerBtn = document.getElementById('mobile-drawer-open');
        const cmdBtn = document.getElementById('cmd-palette-open');
        const bottomNav = document.getElementById('bottom-nav');
        const tablist = document.getElementById('projects-doors');
        const tabs = Array.from(document.querySelectorAll('#projects-doors [role="tab"]'));
        const bnCs = bottomNav ? getComputedStyle(bottomNav) : null;
        return {
          hasDrawerBtn: Boolean(drawerBtn),
          cmdDisplay: cmdBtn ? getComputedStyle(cmdBtn).display : 'missing',
          bottomBackdrop: bnCs ? bnCs.backdropFilter : 'missing',
          bottomRadius: bnCs ? Number.parseFloat(bnCs.borderRadius) : 0,
          hasTablist: Boolean(tablist && tablist.getAttribute('role') === 'tablist'),
          tabCount: tabs.length,
          anyAriaExpanded: tabs.some((t) => t.hasAttribute('aria-expanded'))
        };
      });
      if (
        mobileLayoutState.hasDrawerBtn ||
        mobileLayoutState.cmdDisplay !== 'none' ||
        mobileLayoutState.bottomBackdrop !== 'none' ||
        mobileLayoutState.bottomRadius < 100 ||
        !mobileLayoutState.hasTablist ||
        mobileLayoutState.tabCount !== 3 ||
        mobileLayoutState.anyAriaExpanded
      ) {
        throw new Error(`Mobile layout state verification failed: ${JSON.stringify(mobileLayoutState)}`);
      }

      for (let cycle = 0; cycle < 3; cycle++) {
        await cleanPage.keyboard.down('Control');
        await cleanPage.keyboard.press('KeyK');
        await cleanPage.keyboard.up('Control');
        await cleanPage.waitForSelector('#cmd-palette-dialog[open]', { timeout: 3000 });
        await cleanPage.click('#cmd-palette-close');
        await cleanPage.waitForFunction(() => !document.getElementById('cmd-palette-dialog')?.hasAttribute('open'), { timeout: 2000 });

        await cleanPage.evaluate(() => document.querySelector('#projects [data-project-trigger]')?.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await cleanPage.click('#projects [data-project-trigger]');
        await cleanPage.waitForSelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)', { timeout: 3000 });
        await cleanPage.keyboard.press('Escape');
        await cleanPage.waitForFunction(() => !document.querySelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)'), { timeout: 2000 });
      }
      await cleanPage
        .waitForFunction(
          () =>
            window.__smoothScroll?.getDebugInfo?.().scrollLockCount === 0 &&
            !document.documentElement.classList.contains('modal-scroll-locked') &&
            Boolean(document.activeElement?.hasAttribute('data-project-trigger')),
          { timeout: 2000 }
        )
        .catch(() => {});
      const lockState = await cleanPage.evaluate(() => ({
        debug: window.__smoothScroll?.getDebugInfo?.(),
        restoredTrigger: Boolean(document.activeElement?.hasAttribute('data-project-trigger')),
        modalLockedClass: document.documentElement.classList.contains('modal-scroll-locked')
      }));
      if (lockState.debug?.scrollLockCount !== 0 || lockState.modalLockedClass || !lockState.restoredTrigger) {
        throw new Error(`W4 scrollLockCount/focus restore failed: ${JSON.stringify(lockState)}`);
      }
      await cleanPage.close();
      console.log('  ✓ W4 tier robustness (IO fallback, 1440->390 teardown, pageshow bfcache, 3x scrollLockCount=0) passed');
    } finally {
      await browser.close();
    }
    console.log('ALL FUNCTIONAL TESTS PASSED!');
  } finally {
    srv?.close();
  }
}

run().catch(err => {
  console.error('Functional test failed:', err);
  process.exit(1);
});
