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
      resolve({ srv, port: typeof addr === 'object' && addr ? addr.port : 4194 });
    });
  });
}

async function runCase(browser, baseUrl, tc) {
  const page = await browser.newPage();
  try {
    await page.setViewport(tc.viewport);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: tc.osReduce ? 'reduce' : 'no-preference' }]);

    await page.evaluateOnNewDocument((setup) => {
      if (setup.clearStorage) {
        localStorage.clear();
        sessionStorage.clear();
      }
      if (setup.localStorage) {
        for (const [k, v] of Object.entries(setup.localStorage)) localStorage.setItem(k, v);
      }
      if (setup.sessionStorage) {
        for (const [k, v] of Object.entries(setup.sessionStorage)) sessionStorage.setItem(k, v);
      }
      if (setup.connProp) {
        Object.defineProperty(Navigator.prototype, setup.connProp, {
          configurable: true,
          get() {
            return { saveData: true };
          }
        });
      }
      if (typeof setup.cores === 'number') {
        Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { configurable: true, get: () => setup.cores });
      }
      if (typeof setup.mem === 'number') {
        Object.defineProperty(Navigator.prototype, 'deviceMemory', { configurable: true, get: () => setup.mem });
      }

      window.__tierFlashes = [];
      const obs = new MutationObserver((list) => {
        for (const m of list) {
          if (m.attributeName === 'data-perf' || m.attributeName === 'data-fx') {
            window.__tierFlashes.push({
              attr: m.attributeName,
              val: document.documentElement.getAttribute(m.attributeName)
            });
          }
        }
      });
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-perf', 'data-fx'] });
    }, tc.setup || {});

    await page.goto(`${baseUrl}${tc.query || ''}`, { waitUntil: 'networkidle0' });
    await new Promise((r) => setTimeout(r, 150));

    const snap = () =>
      page.evaluate(() => {
        const d = document.documentElement;
        return {
          tier: d.getAttribute('data-perf'),
          fx: d.getAttribute('data-fx'),
          motion: d.getAttribute('data-motion'),
          reduceAuto: d.getAttribute('data-reduce-auto'),
          saveDataAuto: d.getAttribute('data-save-data'),
          noblur: d.getAttribute('data-rich-noblur'),
          noparallax: d.getAttribute('data-rich-noparallax'),
          govDowngraded: d.getAttribute('data-gov-downgraded'),
          state: window.__motion?.getState?.() || null,
          flashes: window.__tierFlashes,
          ls: {
            motion: localStorage.getItem('motion'),
            perf: localStorage.getItem('perf'),
            fx: localStorage.getItem('fx')
          },
          ss: {
            perf_gov_fx: sessionStorage.getItem('perf_gov_fx'),
            perf_gov_level: sessionStorage.getItem('perf_gov_level')
          }
        };
      });

    const before = await snap();
    await page.evaluate(() => {
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('orientationchange'));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      window.__motion?.reconcile?.();
    });
    await new Promise((r) => setTimeout(r, 80));
    const after = await snap();

    const perfChanges = before.flashes.filter((f) => f.attr === 'data-perf').map((f) => f.val);
    if (new Set(perfChanges).size > 1) {
      throw new Error(`[${tc.name}] Tier flash detected pre-paint -> runtime: ${JSON.stringify(before.flashes)}`);
    }
    if (
      before.tier !== after.tier ||
      before.fx !== after.fx ||
      before.noblur !== after.noblur ||
      before.noparallax !== after.noparallax ||
      before.govDowngraded !== after.govDowngraded
    ) {
      throw new Error(`[${tc.name}] Reconcile drift! before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);
    }

    tc.assert(before);
    console.log(`  ✓ ${tc.name}: tier=${before.tier} fx=${before.fx || '-'} reason=${before.state?.reason}`);
  } finally {
    await page.close();
  }
}

async function run() {
  console.log('=== RUNNING ADAPTIVE MOTION MATRIX TESTS ===');
  const { srv, port } = await startDistServer();
  const baseUrl = `http://127.0.0.1:${port}/`;

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--blink-settings=primaryPointerType=4,primaryHoverType=2']
  });

  const mobileVp = { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 };
  const desktopVp = { width: 1280, height: 900, isMobile: false, hasTouch: false, deviceScaleFactor: 1 };

  const matrix = [
    {
      name: 'Default mobile (no prefs, low hardware)',
      viewport: mobileVp,
      osReduce: false,
      setup: { clearStorage: true, cores: 2, mem: 2 },
      assert: (r) => {
        if (r.tier !== 'rich' || r.fx !== '2' || !r.state?.govActive) throw new Error(JSON.stringify(r));
      }
    },
    {
      name: 'Default desktop (no prefs, fine pointer)',
      viewport: desktopVp,
      osReduce: false,
      setup: { clearStorage: true },
      assert: (r) => {
        if (r.tier !== 'rich' || r.fx !== '2' || !r.state?.govActive) throw new Error(JSON.stringify(r));
      }
    },
    {
      name: 'OS prefers-reduced-motion: reduce',
      viewport: desktopVp,
      osReduce: true,
      setup: { clearStorage: true },
      assert: (r) => {
        if (r.tier !== 'lite' || r.reduceAuto !== 'true' || r.state?.govActive) throw new Error(JSON.stringify(r));
      }
    },
    {
      name: 'OS reduce + explicit normal switch (user wins, governor off)',
      viewport: mobileVp,
      osReduce: true,
      setup: { clearStorage: true, localStorage: { motion: 'normal' } },
      assert: (r) => {
        if (r.tier !== 'rich' || r.fx !== '2' || r.reduceAuto !== null || r.state?.govActive) {
          throw new Error(JSON.stringify(r));
        }
      }
    },
    {
      name: 'Save-Data via navigator.connection',
      viewport: mobileVp,
      osReduce: false,
      setup: { clearStorage: true, connProp: 'connection' },
      assert: (r) => {
        if (r.tier !== 'lite' || r.saveDataAuto !== 'true' || r.state?.govActive) throw new Error(JSON.stringify(r));
      }
    },
    {
      name: 'Save-Data via navigator.mozConnection (vendor prefix parity)',
      viewport: mobileVp,
      osReduce: false,
      setup: { clearStorage: true, connProp: 'mozConnection' },
      assert: (r) => {
        if (r.tier !== 'lite' || r.saveDataAuto !== 'true') throw new Error(JSON.stringify(r));
      }
    },
    {
      name: 'Save-Data + explicit normal switch (user wins)',
      viewport: mobileVp,
      osReduce: false,
      setup: { clearStorage: true, connProp: 'connection', localStorage: { motion: 'normal' } },
      assert: (r) => {
        if (r.tier !== 'rich' || r.fx !== '2' || r.state?.govActive) throw new Error(JSON.stringify(r));
      }
    },
    {
      name: 'Explicit reduced switch',
      viewport: desktopVp,
      osReduce: false,
      setup: { clearStorage: true, localStorage: { motion: 'reduced' } },
      assert: (r) => {
        if (r.tier !== 'lite' || r.motion !== 'reduced' || r.state?.govActive) throw new Error(JSON.stringify(r));
      }
    },
    {
      name: 'Storage migration: legacy perf=lite -> motion=reduced & clears perf/fx',
      viewport: mobileVp,
      osReduce: false,
      setup: { clearStorage: true, localStorage: { perf: 'lite', fx: '3' } },
      assert: (r) => {
        if (r.tier !== 'lite' || r.motion !== 'reduced' || r.ls.motion !== 'reduced' || r.ls.perf !== null || r.ls.fx !== null) {
          throw new Error(JSON.stringify(r));
        }
      }
    },
    {
      name: 'Storage migration: legacy perf=full & fx=3 ignored and cleaned',
      viewport: desktopVp,
      osReduce: false,
      setup: { clearStorage: true, localStorage: { perf: 'full', fx: '3' } },
      assert: (r) => {
        if (r.tier !== 'rich' || r.fx !== '2' || r.ls.perf !== null || r.ls.fx !== null) {
          throw new Error(JSON.stringify(r));
        }
      }
    },
    {
      name: 'Storage migration: legacy perf=rich -> cleaned, motion=full -> normal',
      viewport: desktopVp,
      osReduce: false,
      setup: { clearStorage: true, localStorage: { perf: 'rich', motion: 'full' } },
      assert: (r) => {
        if (r.tier !== 'rich' || r.fx !== '2' || r.ls.perf !== null || r.ls.motion !== 'normal') {
          throw new Error(JSON.stringify(r));
        }
      }
    },
    {
      name: 'Legacy sessionStorage perf_gov_fx=3 clamped cleanly to fx=2 and removed',
      viewport: mobileVp,
      osReduce: false,
      setup: { clearStorage: true, sessionStorage: { perf_gov_fx: '3', perf_gov_level: '0' } },
      assert: (r) => {
        const govFxAfter = r.ss?.perf_gov_fx ?? null;
        if (r.tier !== 'rich' || r.fx !== '2' || govFxAfter !== null) {
          throw new Error(JSON.stringify(r));
        }
      }
    },
    {
      name: 'Removed ?perf=full URL param silently ignored (falls back to OS reduce -> lite, non-persisted)',
      viewport: desktopVp,
      osReduce: true,
      query: '?perf=full',
      setup: { clearStorage: true },
      assert: (r) => {
        if (r.tier !== 'lite' || r.ls.perf !== null || r.ls.motion !== null || r.state?.govActive) {
          throw new Error(JSON.stringify(r));
        }
      }
    },
    {
      name: 'Removed ?fx=3 URL param ignored (?perf=rich&fx=3 resolves to fx=2, non-persisted)',
      viewport: mobileVp,
      osReduce: false,
      query: '?perf=rich&fx=3',
      setup: { clearStorage: true },
      assert: (r) => {
        if (r.tier !== 'rich' || r.fx !== '2' || r.ls.fx !== null || r.state?.govActive) {
          throw new Error(JSON.stringify(r));
        }
      }
    },
    {
      name: 'Governor sessionStorage step 1 (fx=1, noblur, noparallax)',
      viewport: mobileVp,
      osReduce: false,
      setup: { clearStorage: true, sessionStorage: { perf_gov_fx: '1', perf_gov_level: '2' } },
      assert: (r) => {
        if (r.tier !== 'rich' || r.fx !== '1' || r.noblur !== '1' || r.noparallax !== '1' || r.govDowngraded !== '1') {
          throw new Error(JSON.stringify(r));
        }
      }
    },
    {
      name: 'Governor sessionStorage step 3 (lite)',
      viewport: mobileVp,
      osReduce: false,
      setup: { clearStorage: true, sessionStorage: { perf_gov_fx: 'lite', perf_gov_level: '3' } },
      assert: (r) => {
        if (r.tier !== 'lite' || r.noblur !== '1' || r.noparallax !== '1' || r.govDowngraded !== '1') {
          throw new Error(JSON.stringify(r));
        }
      }
    }
  ];

  try {
    for (const tc of matrix) {
      await runCase(browser, baseUrl, tc);
    }

    // Live OS prefers-reduced-motion toggle reconcile test
    const livePage = await browser.newPage();
    await livePage.setViewport(desktopVp);
    await livePage.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await livePage.goto(baseUrl, { waitUntil: 'networkidle0' });
    const t1 = await livePage.evaluate(() => document.documentElement.getAttribute('data-perf'));
    await livePage.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await livePage.waitForFunction(() => document.documentElement.getAttribute('data-perf') === 'lite', { timeout: 2000 });
    await livePage.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await livePage.waitForFunction(() => document.documentElement.getAttribute('data-perf') === 'rich', { timeout: 2000 });
    await livePage.close();
    if (t1 !== 'rich') throw new Error(`Expected initial rich, got ${t1}`);
    console.log('  ✓ Live matchMedia prefers-reduced-motion toggle reconciled rich -> lite -> rich');

    console.log('ALL ADAPTIVE MOTION MATRIX TESTS PASSED!');
  } finally {
    await browser.close();
    srv.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
