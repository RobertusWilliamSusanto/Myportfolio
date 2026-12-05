/**
 * Slow-4G + 4x CPU loading filmstrip capture (W4 loading proof).
 * Captures 21 PNG frames every 100ms (0..2000ms) under Slow-4G (1.6 Mbps / 750 Kbps / 150ms RTT)
 * and 4x CPU throttling to prove hero content paints cleanly before aliveMotion.ts arrives, with CLS <= 0.05.
 *
 * Usage: node scripts/capture-slow4g.mjs [--dist dist] [--out screenshots/motion/slow4g] [--query ?perf=rich&fx=2]
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const req = createRequire(path.join(process.cwd(), 'package.json'));
const puppeteer = req('puppeteer-core');

const DEFAULT_CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PATH = process.env.CHROME_PATH || DEFAULT_CHROME_PATH;
const FRAME_COUNT = 21;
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
  const args = { dist: 'dist', out: 'screenshots/motion/slow4g', query: '?perf=rich&fx=2' };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dist' && argv[i + 1]) args.dist = argv[++i];
    else if (a === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (a === '--query' && argv[i + 1]) args.query = argv[++i];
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
      resolve({ srv, port: typeof addr === 'object' && addr ? addr.port : 4194 });
    });
  });
}

async function main() {
  const args = parseArgs(process.argv);
  const { srv, port } = await serveDir(args.dist);
  const q = args.query ? (args.query.startsWith('?') ? args.query : `?${args.query}`) : '';
  const url = `http://127.0.0.1:${port}/${q}`;

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.emulate({
      viewport: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
      userAgent:
        'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'
    });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);

    const cdp = await page.createCDPSession();
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      downloadThroughput: 200 * 1024, // 1.6 Mbps Slow 4G
      uploadThroughput: 93.75 * 1024,
      latency: 150
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    await page.evaluateOnNewDocument(() => {
      window.__s4g = { fcp: 0, lcp: 0, cls: 0 };
      try {
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) {
            if (e.name === 'first-contentful-paint') window.__s4g.fcp = Math.round(e.startTime);
          }
        }).observe({ type: 'paint', buffered: true });
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) window.__s4g.lcp = Math.round(e.startTime);
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((l) => {
          for (const e of l.getEntries()) {
            if (!e.hadRecentInput) window.__s4g.cls += e.value;
          }
        }).observe({ type: 'layout-shift', buffered: true });
      } catch {}
    });

    fs.mkdirSync(args.out, { recursive: true });
    const navDone = page.goto(url, { waitUntil: 'load', timeout: 30000 });

    const timelineSamples = [];
    const navStart = Date.now();
    for (let i = 0; i < FRAME_COUNT; i++) {
      const targetAt = navStart + i * INTERVAL_MS;
      const waitMs = targetAt - Date.now();
      if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
      const frameFile = `frame-${String(i).padStart(2, '0')}.png`;
      await page.screenshot({ path: path.join(args.out, frameFile), fullPage: false }).catch(() => {});
      const snap = await page
        .evaluate(() => ({
          dataPerf: document.documentElement.getAttribute('data-perf'),
          dataFx: document.documentElement.getAttribute('data-fx'),
          aliveReadyMs: window.__aliveReadyMs ?? null,
          h1Text: Boolean(document.querySelector('h1')?.textContent?.trim()),
          fcp: window.__s4g?.fcp || 0,
          lcp: window.__s4g?.lcp || 0
        }))
        .catch(() => ({}));
      timelineSamples.push({ frame: frameFile, targetMs: i * INTERVAL_MS, ...snap });
    }

    await navDone;
    await page.waitForFunction(() => Boolean(window.__aliveReadyMs), { timeout: 6000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 300));

    const metrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const resources = performance
        .getEntriesByType('resource')
        .filter((r) => r.name.includes('/_astro/') && r.name.endsWith('.js'))
        .map((r) => ({
          name: r.name.split('/').pop(),
          startMs: Math.round(r.startTime),
          responseEndMs: Math.round(r.responseEnd)
        }));
      const aliveEntry = resources.find((r) => /aliveMotion/i.test(r.name || ''));
      const loadEnd = nav ? Math.round(nav.loadEventEnd) : 0;
      const aliveReady = window.__aliveReadyMs ?? null;
      return {
        dataPerf: document.documentElement.getAttribute('data-perf'),
        dataFx: document.documentElement.getAttribute('data-fx'),
        fcpMs: window.__s4g?.fcp || 0,
        lcpMs: window.__s4g?.lcp || 0,
        cls: Number((window.__s4g?.cls || 0).toFixed(4)),
        loadEventEndMs: loadEnd,
        aliveReadyMs: aliveReady,
        aliveAfterLoadMs: aliveReady !== null && loadEnd > 0 ? Math.max(0, aliveReady - loadEnd) : null,
        aliveFetchStartMs: aliveEntry?.startMs ?? null,
        jsResources: resources
      };
    });

    // Verify JS-disabled zero invisible content check
    const jsOffPage = await browser.newPage();
    await jsOffPage.setJavaScriptEnabled(false);
    await jsOffPage.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await jsOffPage.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
    const hiddenWithJsOff = await jsOffPage.evaluate(
      () => Array.from(document.querySelectorAll('.scroll-reveal')).filter((el) => Number.parseFloat(getComputedStyle(el).opacity) < 0.99).length
    );
    await jsOffPage.close();

    const outMetrics = {
      url,
      capturedAt: new Date().toISOString(),
      network: 'Slow-4G (200KB/s down, 150ms RTT)',
      cpuThrottle: '4x',
      ...metrics,
      hiddenWithJsOff,
      samples: timelineSamples.filter((_, idx) => idx % 4 === 0 || idx === FRAME_COUNT - 1)
    };
    fs.writeFileSync(path.join(args.out, 'metrics.json'), JSON.stringify(outMetrics, null, 2));

    console.log(
      `Slow-4G + 4x CPU Proof -> FCP=${metrics.fcpMs}ms | LCP=${metrics.lcpMs}ms | CLS=${metrics.cls} | ` +
        `load=${metrics.loadEventEndMs}ms | aliveFetch=${metrics.aliveFetchStartMs}ms | aliveReady=${metrics.aliveReadyMs}ms (+${metrics.aliveAfterLoadMs}ms post-load) | hiddenJsOff=${hiddenWithJsOff}`
    );

    if (metrics.cls > 0.05) throw new Error(`Slow-4G CLS ${metrics.cls} > 0.05`);
    if (hiddenWithJsOff > 0) throw new Error(`Found ${hiddenWithJsOff} invisible .scroll-reveal elements with JS disabled`);

    await cdp.detach();
    await page.close();
  } finally {
    await browser.close();
    srv.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
