import http from 'http';
import fs from 'fs';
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
  '.html': 'text/html; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml'
};

function startDistServer() {
  const distDir = path.resolve('dist');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('dist/index.html missing — run `npm run build` first.');
  }
  return new Promise((resolve) => {
    const srv = http.createServer((reqMsg, res) => {
      let p = decodeURI((reqMsg.url || '/').split('?')[0]);
      if (p === '/' || p === '') p = '/index.html';
      else if (p === '/en' || p === '/en/') p = '/en/index.html';
      const fp = path.join(distDir, p.replace(/^\//, ''));
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
        fs.createReadStream(fp).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ srv, port: typeof addr === 'object' && addr ? addr.port : 4193 });
    });
  });
}

async function assertComputedStyles(page, vpWidth, mode) {
  const checks = await page.evaluate((m) => {
    const read = (sel, pseudo) => {
      const el = document.querySelector(sel);
      if (!el) return { missing: true };
      const cs = getComputedStyle(el, pseudo || null);
      return { name: cs.animationName, timeline: cs.animationTimeline };
    };

    const specs = [
      { key: '#scroll-progress', sel: '#scroll-progress', expectActive: true }
    ];

    if (m.includes('perf=lite')) {
      specs.push(
        { key: 'lite .scroll-reveal', sel: '#about .scroll-reveal', expectActive: true },
        { key: 'lite .timeline-progress-fill', sel: '#experience .timeline-progress-fill', expectActive: true }
      );
    } else if (m.includes('fx=1')) {
      specs.push(
        { key: 'fx1 .scroll-reveal', sel: '#about .scroll-reveal', expectActive: true },
        { key: 'fx1 .timeline-progress-fill', sel: '#experience .timeline-progress-fill', expectActive: true },
        { key: 'fx1 [data-parallax-media]', sel: '#projects [data-parallax-media]', expectActive: true },
        { key: 'fx1 [data-hero-text]', sel: '#hero [data-hero-text]', expectActive: true },
        { key: 'fx1 [data-hero-portrait]', sel: '#hero [data-hero-portrait]', expectActive: true }
      );
    } else {
      specs.push(
        { key: 'fx2 .scroll-reveal:not(section)', sel: '#about .scroll-reveal', expectActive: true },
        { key: 'fx2 section#contact.scroll-reveal', sel: 'section#contact.scroll-reveal', expectActive: true },
        { key: 'fx2 stagger:nth-child(odd)', sel: '#experience .stagger-group > .scroll-reveal:nth-child(odd)', expectActive: true },
        { key: 'fx2 stagger:nth-child(even)', sel: '#experience .stagger-group > .scroll-reveal:nth-child(even)', expectActive: true },
        { key: 'fx2 .fx-heading-inner', sel: '.fx-heading-inner', expectActive: true },
        { key: 'fx2 .fx-kicker-line::after', sel: '.fx-kicker-line', pseudo: '::after', expectActive: true },
        { key: 'fx2 .timeline-progress-fill', sel: '#experience .timeline-progress-fill', expectActive: true },
        { key: 'fx2 [data-parallax-media]', sel: '#projects [data-parallax-media]', expectActive: true },
        { key: 'fx2 [data-hero-text]', sel: '#hero [data-hero-text]', expectActive: true },
        { key: 'fx2 [data-hero-portrait]', sel: '#hero [data-hero-portrait]', expectActive: true }
      );
    }

    return specs.map((s) => ({ ...s, actual: read(s.sel, s.pseudo) }));
  }, mode);

  const failures = [];
  for (const item of checks) {
    if (item.actual.missing) {
      failures.push(`[${vpWidth} ${mode}] Missing selector: ${item.sel}`);
      continue;
    }
    if (item.expectActive) {
      if (item.actual.name === 'none' || item.actual.timeline === 'auto') {
        failures.push(
          `[${vpWidth} ${mode}] ${item.key} dropped! animationName=${item.actual.name}, animationTimeline=${item.actual.timeline}`
        );
      }
    }
  }
  return failures;
}

async function main() {
  console.log('=== RUNNING SCROLL-TIMELINE REGRESSION TEST ===');
  const { srv, port } = await startDistServer();
  const baseUrl = `http://127.0.0.1:${port}/`;
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const failures = [];

  try {
    // (i) Computed styles across 390 & 1280 on rich fx=2, rich fx=1, lite
    for (const vp of [
      { width: 390, height: 844, isMobile: true, hasTouch: true, dpr: 3 },
      { width: 1280, height: 900, isMobile: false, hasTouch: false, dpr: 1 }
    ]) {
      for (const mode of ['?perf=rich&fx=2', '?perf=rich&fx=1', '?perf=lite']) {
        const page = await browser.newPage();
        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
        await page.setViewport({
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.dpr,
          isMobile: vp.isMobile,
          hasTouch: vp.hasTouch
        });
        await page.goto(`${baseUrl}${mode}`, { waitUntil: 'networkidle0' });
        // Open AI room so YoloDemo [data-parallax-media] is visible for view() inspection
        if (!mode.includes('perf=lite')) {
          await page.waitForFunction(() => Boolean(window.__projectDoors), { timeout: 4000 });
          await page.click('#door-ai');
          await page.waitForFunction(() => document.documentElement.getAttribute('data-active-room') === 'ai', { timeout: 2000 });
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        }
        failures.push(...(await assertComputedStyles(page, vp.width, mode)));
        await page.close();
      }
    }

    // (ii) Behavioral scroll progression (rich fx=2, 390 & 1280)
    for (const vp of [
      { width: 390, height: 844, isMobile: true, hasTouch: true, dpr: 3 },
      { width: 1280, height: 900, isMobile: false, hasTouch: false, dpr: 1 }
    ]) {
      const page = await browser.newPage();
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await page.setViewport({
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: vp.dpr,
        isMobile: vp.isMobile,
        hasTouch: vp.hasTouch
      });
      await page.goto(`${baseUrl}?perf=rich&fx=2`, { waitUntil: 'networkidle0' });
      await page.evaluate(() => document.fonts.ready);
      await new Promise((r) => setTimeout(r, 800));

      const readScrollState = async (y) => {
        await page.evaluate((yy) => window.scrollTo({ top: yy, behavior: 'instant' }), y);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        return page.evaluate(() => {
          const parseTy = (tr) => {
            if (!tr || tr === 'none') return 0;
            const m3 = tr.match(/^matrix3d\(([^)]+)\)/);
            if (m3) return Number.parseFloat(m3[1].split(',')[13]);
            const m = tr.match(/^matrix\(([^)]+)\)/);
            return m ? Number.parseFloat(m[1].split(',')[5]) : 0;
          };
          const parseSx = (tr) => {
            if (!tr || tr === 'none') return 1;
            const m = tr.match(/^matrix\(([^)]+)\)/);
            return m ? Number.parseFloat(m[1].split(',')[0]) : 1;
          };
          const ht = document.querySelector('#hero [data-hero-text]');
          const hp = document.querySelector('#hero [data-hero-portrait]');
          const sp = document.getElementById('scroll-progress');
          const pm = document.querySelector('#projects [data-parallax-media]');
          const tl = document.querySelector('#experience .timeline-progress-fill');
          const tlParent = tl?.parentElement;
          const aboveFoldHidden = Array.from(document.querySelectorAll('#hero .scroll-reveal, #hero h1, #hero p')).filter(
            (el) => Number.parseFloat(getComputedStyle(el).opacity) < 0.99
          ).length;
          return {
            y: window.scrollY,
            aboveFoldHidden,
            heroTextOp: ht ? Number.parseFloat(getComputedStyle(ht).opacity) : 1,
            heroTextY: ht ? parseTy(getComputedStyle(ht).transform) : 0,
            heroPortraitY: hp ? parseTy(getComputedStyle(hp).transform) : 0,
            progressScaleX: sp ? parseSx(getComputedStyle(sp).transform) : 0,
            parallaxY: pm ? parseTy(getComputedStyle(pm).transform) : 0,
            timelineRatio:
              tl && tlParent && tlParent.getBoundingClientRect().height > 0
                ? tl.getBoundingClientRect().height / tlParent.getBoundingClientRect().height
                : 0
          };
        });
      };

      const s0 = await readScrollState(0);
      const s200 = await readScrollState(200);
      const s400 = await readScrollState(400);
      const s600 = await readScrollState(600);
      const maxY = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      const sBot = await readScrollState(maxY);

      if (s0.aboveFoldHidden > 0) failures.push(`[${vp.width}] Above-fold elements stuck hidden at scrollY=0 (${s0.aboveFoldHidden})`);
      if (!(s0.heroTextOp > s200.heroTextOp && s200.heroTextOp > s400.heroTextOp && s400.heroTextOp > s600.heroTextOp)) {
        failures.push(
          `[${vp.width}] Hero text opacity did not decrease monotonically: ${JSON.stringify([s0.heroTextOp, s200.heroTextOp, s400.heroTextOp, s600.heroTextOp])}`
        );
      }
      if (!(s0.heroTextY >= s200.heroTextY && s200.heroTextY > s400.heroTextY && s400.heroTextY > s600.heroTextY)) {
        failures.push(
          `[${vp.width}] Hero text translateY did not move negative monotonically: ${JSON.stringify([s0.heroTextY, s200.heroTextY, s400.heroTextY, s600.heroTextY])}`
        );
      }
      if (!(s0.heroPortraitY >= s200.heroPortraitY && s200.heroPortraitY > s400.heroPortraitY && s400.heroPortraitY > s600.heroPortraitY)) {
        failures.push(
          `[${vp.width}] Hero portrait translateY did not move negative monotonically: ${JSON.stringify([s0.heroPortraitY, s200.heroPortraitY, s400.heroPortraitY, s600.heroPortraitY])}`
        );
      }
      if (!(s0.progressScaleX < 0.05 && s0.progressScaleX < s200.progressScaleX && s200.progressScaleX < s400.progressScaleX && s400.progressScaleX < s600.progressScaleX && sBot.progressScaleX >= 0.99)) {
        failures.push(
          `[${vp.width}] #scroll-progress scaleX did not track scroll: ${JSON.stringify([s0.progressScaleX, s200.progressScaleX, s400.progressScaleX, s600.progressScaleX, sBot.progressScaleX])}`
        );
      }

      // Open AI room to verify parallax media view() progresses normally after unhide
      await page.waitForFunction(() => Boolean(window.__projectDoors), { timeout: 4000 });
      await page.click('#door-ai');
      await page.waitForFunction(() => document.documentElement.getAttribute('data-active-room') === 'ai', { timeout: 2000 });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

      // Parallax media entry vs exit
      const pmBounds = await page.evaluate(() => {
        const pm = document.querySelector('#projects [data-parallax-media]');
        if (!pm) return null;
        const r = pm.getBoundingClientRect();
        return { top: r.top + window.scrollY, height: r.height, vh: window.innerHeight };
      });
      if (pmBounds) {
        const pEntry = await readScrollState(Math.max(0, Math.round(pmBounds.top - pmBounds.vh + 40)));
        const pMid = await readScrollState(Math.max(0, Math.round(pmBounds.top - pmBounds.vh * 0.5 + pmBounds.height * 0.5)));
        const pExit = await readScrollState(Math.max(0, Math.round(pmBounds.top + pmBounds.height - 40)));
        if (!(pEntry.parallaxY < pMid.parallaxY && pMid.parallaxY < pExit.parallaxY)) {
          failures.push(`[${vp.width}] Parallax translateY did not progress monotonically: ${JSON.stringify([pEntry.parallaxY, pMid.parallaxY, pExit.parallaxY])}`);
        }
      }

      // Experience timeline progress fill ratio
      const expBounds = await page.evaluate(() => {
        const g = document.querySelector('#experience .stagger-group');
        if (!g) return null;
        const r = g.getBoundingClientRect();
        return { top: r.top + window.scrollY, bottom: r.bottom + window.scrollY, vh: window.innerHeight };
      });
      if (expBounds) {
        const tBefore = await readScrollState(Math.max(0, Math.round(expBounds.top - expBounds.vh - 50)));
        const tMid = await readScrollState(Math.max(0, Math.round(expBounds.top - expBounds.vh * 0.35)));
        const tAfter = await readScrollState(Math.max(0, Math.round(expBounds.bottom - expBounds.vh * 0.1)));
        if (!(tBefore.timelineRatio < 0.05 && tMid.timelineRatio > tBefore.timelineRatio && tMid.timelineRatio < tAfter.timelineRatio && tAfter.timelineRatio >= 0.99)) {
          failures.push(`[${vp.width}] .timeline-progress-fill ratio invalid: ${JSON.stringify([tBefore.timelineRatio, tMid.timelineRatio, tAfter.timelineRatio])}`);
        }
      }
      await page.close();
    }

    // (iii) Explicit data-motion="reduced" disables ALL scroll animations & keeps content + timeline fill visible
    {
      const page = await browser.newPage();
      await page.evaluateOnNewDocument(() => {
        localStorage.setItem('motion', 'reduced');
      });
      await page.setViewport({ width: 1280, height: 900 });
      await page.goto(baseUrl, { waitUntil: 'networkidle0' });
      await page.waitForFunction(() => Boolean(window.__projectDoors), { timeout: 4000 });
      await page.click('#door-ai');
      await page.waitForFunction(() => document.documentElement.getAttribute('data-active-room') === 'ai', { timeout: 2000 });
      const red = await page.evaluate(() => {
        const tl = document.querySelector('#experience .timeline-progress-fill');
        const tlParent = tl?.parentElement;
        return {
          motion: document.documentElement.getAttribute('data-motion'),
          heroTextAnim: getComputedStyle(document.querySelector('#hero [data-hero-text]')).animationName,
          parallaxAnim: getComputedStyle(document.querySelector('#projects [data-parallax-media]')).animationName,
          progressAnim: getComputedStyle(document.getElementById('scroll-progress')).animationName,
          timelineAnim: tl ? getComputedStyle(tl).animationName : '',
          timelineRatio: tl && tlParent ? tl.getBoundingClientRect().height / tlParent.getBoundingClientRect().height : 0,
          hiddenCount: Array.from(document.querySelectorAll('.scroll-reveal')).filter((el) => Number.parseFloat(getComputedStyle(el).opacity) < 0.99).length
        };
      });
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
      if (
        red.motion !== 'reduced' ||
        red.heroTextAnim !== 'none' ||
        red.parallaxAnim !== 'none' ||
        red.progressAnim !== 'none' ||
        red.timelineAnim !== 'none' ||
        red.timelineRatio < 0.99 ||
        red.hiddenCount > 0
      ) {
        failures.push(`(iii) Reduced-motion check failed: ${JSON.stringify(red)}`);
      }
      await page.close();
    }

    // (iv) Governor flags data-rich-noparallax="1" & data-rich-noblur="1"
    {
      const page = await browser.newPage();
      await page.evaluateOnNewDocument(() => {
        localStorage.clear();
        sessionStorage.clear();
      });
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
      await page.goto(baseUrl, { waitUntil: 'networkidle0' });
      await page.waitForFunction(() => Boolean(window.__smoothScroll?.applyGovernorLevel && window.__aliveReadyMs && window.__projectDoors), { timeout: 5000 });
      await page.click('#door-ai');
      await page.waitForFunction(() => document.documentElement.getAttribute('data-active-room') === 'ai', { timeout: 2000 });
      await page.evaluate(() => window.__smoothScroll.applyGovernorLevel(2));
      await page.waitForFunction(() => document.documentElement.getAttribute('data-rich-noparallax') === '1', { timeout: 2000 });
      const gov = await page.evaluate(() => {
        const tl = document.querySelector('#experience .timeline-progress-fill');
        const tlParent = tl?.parentElement;
        return {
          noblur: document.documentElement.getAttribute('data-rich-noblur'),
          noparallax: document.documentElement.getAttribute('data-rich-noparallax'),
          heroTextAnim: getComputedStyle(document.querySelector('#hero [data-hero-text]')).animationName,
          parallaxAnim: getComputedStyle(document.querySelector('#projects [data-parallax-media]')).animationName,
          timelineAnim: tl ? getComputedStyle(tl).animationName : '',
          timelineRatio: tl && tlParent ? tl.getBoundingClientRect().height / tlParent.getBoundingClientRect().height : 0
        };
      });
      if (
        gov.noblur !== '1' ||
        gov.noparallax !== '1' ||
        gov.heroTextAnim !== 'none' ||
        gov.parallaxAnim !== 'none' ||
        gov.timelineAnim !== 'none' ||
        gov.timelineRatio < 0.99
      ) {
        failures.push(`(iv) Governor noparallax/noblur check failed: ${JSON.stringify(gov)}`);
      }
      await page.close();
    }

    // (v) Lite tier reveals all .scroll-reveal and fills .timeline-progress-fill on scroll
    {
      const page = await browser.newPage();
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
      await page.goto(`${baseUrl}?perf=lite`, { waitUntil: 'networkidle0' });
      const maxY = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
      for (let y = 0; y <= maxY; y += 350) {
        await page.evaluate((yy) => window.scrollTo({ top: yy, behavior: 'instant' }), y);
        await new Promise((r) => setTimeout(r, 30));
      }
      const liteRes = await page.evaluate(() => {
        const hidden = Array.from(document.querySelectorAll('.scroll-reveal')).filter((el) => Number.parseFloat(getComputedStyle(el).opacity) < 0.99).length;
        const tl = document.querySelector('#experience .timeline-progress-fill');
        const tlParent = tl?.parentElement;
        const tlRatio = tl && tlParent ? tl.getBoundingClientRect().height / tlParent.getBoundingClientRect().height : 0;
        return { hidden, tlRatio };
      });
      if (liteRes.hidden > 0 || liteRes.tlRatio < 0.99) {
        failures.push(`(v) Lite tier scroll reveal failed: ${JSON.stringify(liteRes)}`);
      }
      await page.close();
    }

    if (failures.length > 0) {
      console.error(`Scroll-timeline test FAILED (${failures.length}):\n  - ` + failures.join('\n  - '));
      process.exit(1);
    }
    console.log('ALL SCROLL-TIMELINE COMPUTED & BEHAVIORAL CHECKS PASSED!');
  } finally {
    await browser.close();
    srv.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
