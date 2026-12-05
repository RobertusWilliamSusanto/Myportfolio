/**
 * Captures 15-frame (100 ms intervals over 1.5 s) mobile filmstrips (390x844, DPR 3, touch)
 * across key entrance and scroll choreography scenes for visual motion inspection.
 *
 * Prerequisites: `CHROME_PATH` env var (defaults to Chrome install path).
 * Usage:
 *   node scripts/capture-motion-frames.mjs --dist dist --out screenshots/motion/current
 *   node scripts/capture-motion-frames.mjs --url https://sibarista-disbudpar.vercel.app --mode reference --out screenshots/motion/reference
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const req = createRequire(path.join(process.cwd(), 'package.json'));
const puppeteer = req('puppeteer-core');

const DEFAULT_CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PATH = process.env.CHROME_PATH || DEFAULT_CHROME_PATH;
const FRAME_COUNT = 15;
const INTERVAL_MS = 100;

const MIME = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml'
};

function parseArgs(argv) {
  const args = { dist: 'dist', url: null, out: 'screenshots/motion/current', mode: 'portfolio' };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dist' && argv[i + 1]) args.dist = argv[++i];
    else if (a === '--url' && argv[i + 1]) args.url = argv[++i];
    else if (a === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (a === '--mode' && argv[i + 1]) args.mode = argv[++i];
  }
  return args;
}

function serveDir(dirPath) {
  const abs = path.resolve(dirPath);
  if (!fs.existsSync(path.join(abs, 'index.html'))) {
    throw new Error(`index.html not found in ${abs}`);
  }
  return new Promise((resolve) => {
    const srv = http.createServer((reqMsg, res) => {
      let p = decodeURI((reqMsg.url || '/').split('?')[0]);
      if (p === '/' || p === '') p = '/index.html';
      else if (p === '/en' || p === '/en/') p = '/en/index.html';
      const fp = path.join(abs, p.replace(/^\//, ''));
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
      resolve({ srv, url: `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 4195}/` });
    });
  });
}

async function createMobilePage(browser) {
  const page = await browser.newPage();
  await page.emulate({
    viewport: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
    userAgent:
      'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'
  });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  return page;
}

async function captureFrames(page, outDir, sampleFn, sampleArg = null, scrollStepFn = null) {
  fs.mkdirSync(outDir, { recursive: true });
  const cdp = await page.createCDPSession();
  await cdp.send('Animation.enable');
  const samples = [];

  for (let i = 0; i < FRAME_COUNT; i++) {
    if (scrollStepFn) {
      await scrollStepFn(i, FRAME_COUNT);
    }

    // Wait one 100ms animation slice before advancing after frame 0
    if (i > 0) {
      await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
      await new Promise((r) => setTimeout(r, INTERVAL_MS));
    }

    // Freeze CSS/WAAPI + GSAP timelines during PNG encode so every frame captures exact t = i * 100ms
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
    const sample = sampleFn ? await page.evaluate(sampleFn, sampleArg) : {};
    const frameName = `frame-${String(i).padStart(2, '0')}.png`;
    await page.screenshot({ path: path.join(outDir, frameName), fullPage: false });
    samples.push({ frame: frameName, elapsedMs: i * INTERVAL_MS, ...sample });
  }

  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
  await cdp.detach();
  return samples;
}

async function runPortfolioCapture(browser, baseUrl, outRoot) {
  const summary = { target: baseUrl, scenes: {} };

  // 1. Hero Entrance (from navigation domcontentloaded)
  {
    const page = await createMobilePage(browser);
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    const samples = await captureFrames(
      page,
      path.join(outRoot, 'hero-entrance'),
      () => {
        const word = document.querySelector('.hero-word-inner');
        const settle = document.querySelector('.hero-settle');
        return {
          tier: document.documentElement.getAttribute('data-perf'),
          fx: document.documentElement.getAttribute('data-fx'),
          wordOpacity: word ? Number.parseFloat(getComputedStyle(word).opacity) : null,
          wordTransform: word ? getComputedStyle(word).transform : null,
          settleOpacity: settle ? Number.parseFloat(getComputedStyle(settle).opacity) : null
        };
      }
    );
    summary.scenes['hero-entrance'] = { tier: samples[0]?.tier, fx: samples[0]?.fx, samples: [samples[0], samples[4], samples[8], samples[14]] };
    await page.close();
  }

  // Shared settled page for scroll-triggered scenes
  const page = await createMobilePage(browser);
  await page.goto(baseUrl, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 900));

  const env = await page.evaluate(() => ({
    tier: document.documentElement.getAttribute('data-perf'),
    fx: document.documentElement.getAttribute('data-fx'),
    gsapReady: document.documentElement.dataset.gsapReady === '1',
    hasLenis: document.documentElement.classList.contains('lenis')
  }));
  summary.env = env;

  // 2. Hero Scroll-Out (0 -> 650 px across 1.5s)
  {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await new Promise((r) => setTimeout(r, 150));
    const samples = await captureFrames(
      page,
      path.join(outRoot, 'hero-scroll-out'),
      () => {
        const text = document.querySelector('[data-hero-text]');
        const portrait = document.querySelector('[data-hero-portrait]');
        const header = document.getElementById('site-header');
        return {
          scrollY: Math.round(window.scrollY),
          textOpacity: text ? Number.parseFloat(getComputedStyle(text).opacity) : null,
          textTransform: text ? getComputedStyle(text).transform : null,
          textFilter: text ? getComputedStyle(text).filter : null,
          portraitTransform: portrait ? getComputedStyle(portrait).transform : null,
          headerScrolled: Boolean(header?.classList.contains('is-scrolled')),
          headerBackdrop: header ? getComputedStyle(header).backdropFilter : null
        };
      },
      null,
      async (i, n) => {
        const y = Math.round((i / (n - 1)) * 650);
        await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
      }
    );
    summary.scenes['hero-scroll-out'] = { samples: [samples[0], samples[5], samples[10], samples[14]] };
  }

  // Fresh page so one-shot below-fold reveals haven't already triggered
  await page.close();

  const captureRevealScene = async (sceneName, selector, scrollSpanPx, targetSelector) => {
    const p = await createMobilePage(browser);
    await p.goto(baseUrl, { waitUntil: 'networkidle0' });
    await new Promise((r) => setTimeout(r, 900));

    const startY = await p.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return 600;
      const top = el.getBoundingClientRect().top + window.scrollY;
      return Math.max(0, Math.round(top - window.innerHeight + 20));
    }, selector);

    await p.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), startY);
    await new Promise((r) => setTimeout(r, 60));

    const samples = await captureFrames(
      p,
      path.join(outRoot, sceneName),
      (sel) => {
        const el = document.querySelector(sel);
        const st = el ? getComputedStyle(el) : null;
        const media = document.querySelector('#projects [data-parallax-media]');
        const expItem = document.querySelector('#experience .stagger-group > .scroll-reveal');
        return {
          scrollY: Math.round(window.scrollY),
          opacity: st ? Number.parseFloat(st.opacity) : null,
          transform: st ? st.transform : null,
          filter: st ? st.filter : null,
          mediaTransform: media ? getComputedStyle(media).transform : null,
          expItemOpacity: expItem ? Number.parseFloat(getComputedStyle(expItem).opacity) : null
        };
      },
      targetSelector,
      async (i, n) => {
        const y = startY + Math.round((i / (n - 1)) * scrollSpanPx);
        await p.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
      }
    );
    summary.scenes[sceneName] = { startY, samples: [samples[0], samples[4], samples[9], samples[14]] };
    await p.close();
  };

  // 3. About Reveal
  await captureRevealScene('about-reveal', '#about', 360, '#about .stagger-group > .scroll-reveal:nth-child(2)');

  // 4. Projects Card Reveal
  await captureRevealScene('projects-card-reveal', '#projects-grid article', 420, '#projects-grid article:nth-child(2)');

  // 5. Experience Timeline
  await captureRevealScene('experience-timeline', '#experience .stagger-group', 680, '#experience .timeline-progress-fill');

  fs.mkdirSync(outRoot, { recursive: true });
  fs.writeFileSync(path.join(outRoot, 'summary.json'), JSON.stringify(summary, null, 2));
  console.log(`Captured portfolio filmstrips into ${outRoot} (tier=${summary.env?.tier || summary.scenes['hero-entrance']?.tier})`);
}

async function runReferenceCapture(browser, targetUrl, outRoot) {
  const summary = { target: targetUrl, scenes: {} };
  const page = await createMobilePage(browser);
  try {
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForSelector('h1', { timeout: 10000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 900));

    // Dismiss Sibarista blocking SplashScreen (click or Enter key) so Hero & sections are visible
    const dismissedSplash = await page.evaluate(() => {
      const splash = document.querySelector('div[class*="z-[9999]"]');
      if (splash instanceof HTMLElement) {
        splash.click();
        return true;
      }
      return false;
    });
    if (!dismissedSplash) {
      await page.keyboard.press('Enter');
    }

    // 1. Capture Hero entrance right as Splash exits (100ms intervals for 1.5s)
    const heroSamples = await captureFrames(page, path.join(outRoot, 'hero-entrance'), () => ({
      scrollY: Math.round(window.scrollY),
      overflow: getComputedStyle(document.body).overflow,
      h1Opacity: document.querySelector('h1') ? Number.parseFloat(getComputedStyle(document.querySelector('h1')).opacity) : null
    }));
    summary.scenes['hero-entrance'] = { dismissedSplash, samples: [heroSamples[0], heroSamples[5], heroSamples[10], heroSamples[14]] };

    await new Promise((r) => setTimeout(r, 900));

    // 2. Hero scroll-out parallax/blur
    const scrollOutSamples = await captureFrames(
      page,
      path.join(outRoot, 'hero-scroll-out'),
      () => {
        const h1 = document.querySelector('h1');
        return {
          scrollY: Math.round(window.scrollY),
          h1RectTop: h1 ? Math.round(h1.getBoundingClientRect().top) : null
        };
      },
      null,
      async (i, n) => {
        const y = Math.round((i / (n - 1)) * 700);
        await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
      }
    );
    summary.scenes['hero-scroll-out'] = { samples: [scrollOutSamples[0], scrollOutSamples[5], scrollOutSamples[10], scrollOutSamples[14]] };

    // 3. Below-fold section reveals (#jelajah coverflow + #kalender-event)
    const captureRefSection = async (sceneName, selector, spanPx) => {
      const startY = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        return Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY - window.innerHeight + 60));
      }, selector);
      if (startY === null) return;
      await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), startY);
      await new Promise((r) => setTimeout(r, 60));
      const samples = await captureFrames(
        page,
        path.join(outRoot, sceneName),
        (sel) => {
          const el = document.querySelector(sel);
          const st = el ? getComputedStyle(el) : null;
          return {
            scrollY: Math.round(window.scrollY),
            opacity: st ? Number.parseFloat(st.opacity) : null,
            filter: st ? st.filter : null,
            transform: st ? st.transform : null
          };
        },
        selector,
        async (i, n) => {
          const y = startY + Math.round((i / (n - 1)) * spanPx);
          await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
        }
      );
      summary.scenes[sceneName] = { startY, samples: [samples[0], samples[5], samples[10], samples[14]] };
    };

    await captureRefSection('section-jelajah', '#jelajah', 420);
    await captureRefSection('section-kalender', '#kalender-event', 420);

    fs.mkdirSync(outRoot, { recursive: true });
    fs.writeFileSync(
      path.join(outRoot, 'summary.json'),
      JSON.stringify({ target: targetUrl, capturedAt: new Date().toISOString(), sceneCount: Object.keys(summary.scenes).length, scenes: summary.scenes }, null, 2)
    );
    console.log(`Captured reference filmstrips into ${outRoot} (${Object.keys(summary.scenes).length} scenes)`);
  } catch (err) {
    fs.mkdirSync(outRoot, { recursive: true });
    fs.writeFileSync(path.join(outRoot, 'summary.json'), JSON.stringify({ target: targetUrl, error: String(err) }, null, 2));
    console.warn(`Reference capture skipped/partial (${targetUrl}): ${err.message}`);
  } finally {
    await page.close();
  }
}

async function main() {
  const args = parseArgs(process.argv);
  let srvInfo = null;
  let targetUrl = args.url;

  if (!targetUrl) {
    srvInfo = await serveDir(args.dist);
    targetUrl = srvInfo.url;
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    if (args.mode === 'reference') {
      await runReferenceCapture(browser, targetUrl, args.out);
    } else {
      await runPortfolioCapture(browser, targetUrl, args.out);
    }
  } finally {
    await browser.close();
    if (srvInfo) srvInfo.srv.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
