/**
 * Performance & Tiered Runtime Regression Guard (`npm run test:perf`)
 *
 * Prerequisites:
 *   1. Built static output in `dist/` (`npm run build`)
 *   2. Chromium / Chrome binary via `CHROME_PATH` env var
 *      (defaults to `C:\Program Files\Google\Chrome\Application\chrome.exe`)
 */

import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';

const req = createRequire(path.join(process.cwd(), 'package.json'));
const puppeteer = req('puppeteer-core');

const DEFAULT_CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PATH = process.env.CHROME_PATH || DEFAULT_CHROME_PATH;
const MOBILE_JS_GZ_CAP = 45000; // <= 45 KB gz including lazy aliveMotion chunk (pre-LCP stays <= 8,724 B via test:motion)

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
      resolve({ srv, port: typeof addr === 'object' && addr ? addr.port : 4198 });
    });
  });
}

async function assertDesktopFullTier(url) {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  try {
    const page = await browser.newPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await page.goto(`${url}?perf=full`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(
      () => Boolean(window.__smoothScroll?.getDebugInfo?.().hasLenis),
      { timeout: 6000 }
    );
    const info = await page.evaluate(() => ({
      dataPerf: document.documentElement.getAttribute('data-perf'),
      debug: window.__smoothScroll?.getDebugInfo?.() || null
    }));
    if (info.dataPerf !== 'full' || !info.debug?.hasLenis || !(info.debug?.scrollTriggers > 0)) {
      throw new Error(`Desktop full-tier check failed: ${JSON.stringify(info)}`);
    }
    console.log(
      `Desktop [1440x900]: tier=${info.dataPerf} | Lenis=${info.debug.hasLenis} | ScrollTriggers=${info.debug.scrollTriggers} ✓`
    );
  } finally {
    await browser.close();
  }
}

async function assertGovernorDowngrade(url) {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  try {
    // 1. Test full 3 -> 2 -> 1 -> lite downgrade ladder on ?perf=rich&fx=3
    const p3 = await browser.newPage();
    await p3.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await p3.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await p3.goto(`${url}?perf=rich&fx=3`, { waitUntil: 'networkidle0' });
    await p3.waitForFunction(() => Boolean(window.__smoothScroll?.stepGovernorDowngrade && window.__aliveReadyMs), { timeout: 5000 });

    const fxStart = await p3.evaluate(() => document.documentElement.getAttribute('data-fx'));
    await p3.evaluate(() => window.__smoothScroll.stepGovernorDowngrade());
    const fxStep2 = await p3.evaluate(() => document.documentElement.getAttribute('data-fx'));
    await p3.evaluate(() => window.__smoothScroll.stepGovernorDowngrade());
    const fxStep1 = await p3.evaluate(() => document.documentElement.getAttribute('data-fx'));
    await p3.evaluate(() => window.__smoothScroll.stepGovernorDowngrade());
    const tierStepLite = await p3.evaluate(() => ({
      tier: document.documentElement.getAttribute('data-perf'),
      govFx: sessionStorage.getItem('perf_gov_fx')
    }));
    await p3.close();

    if (fxStart !== '3' || fxStep2 !== '2' || fxStep1 !== '1' || tierStepLite.tier !== 'lite' || tierStepLite.govFx !== 'lite') {
      throw new Error(`Governor 3->2->1->lite ladder failed: ${JSON.stringify({ fxStart, fxStep2, fxStep1, tierStepLite })}`);
    }

    // 2. Test auto-mode sessionStorage persistence across reload without flapping
    const page = await browser.newPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await page.goto(url, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => Boolean(window.__smoothScroll?.stepGovernorDowngrade && window.__aliveReadyMs), { timeout: 5000 });

    const autoInit = await page.evaluate(() => ({
      tier: document.documentElement.getAttribute('data-perf'),
      fx: document.documentElement.getAttribute('data-fx'),
      debug: window.__smoothScroll?.getDebugInfo?.()
    }));
    if (autoInit.tier !== 'rich' || autoInit.fx !== '2' || autoInit.debug?.hudLoaded) {
      throw new Error(`Expected default rich fx=2 without HUD, got ${JSON.stringify(autoInit)}`);
    }

    await page.evaluate(() => window.__smoothScroll.stepGovernorDowngrade());
    const fxTo1 = await page.evaluate(() => document.documentElement.getAttribute('data-fx'));
    await page.evaluate(() => window.__smoothScroll.stepGovernorDowngrade());
    const toLite = await page.evaluate(() => document.documentElement.getAttribute('data-perf'));

    await page.reload({ waitUntil: 'networkidle0' });
    const persisted = await page.evaluate(() => ({
      tier: document.documentElement.getAttribute('data-perf'),
      govFx: sessionStorage.getItem('perf_gov_fx')
    }));

    if (fxTo1 !== '1' || toLite !== 'lite' || persisted.tier !== 'lite' || persisted.govFx !== 'lite') {
      throw new Error(`Auto governor persistence failed: fxTo1=${fxTo1}, toLite=${toLite}, persisted=${JSON.stringify(persisted)}`);
    }
    console.log('Governor downgrade [3 -> 2 -> 1 -> lite + sessionStorage persisted without flapping]: ✓');
  } finally {
    await browser.close();
  }
}

function assertReportBudgets(report, expectedFx, scrollLoafCap) {
  const m = report.cpu4x;
  const m6 = report.cpu6x;
  const failures = [];

  if (m.env?.postScrollDebug?.tier !== 'rich') {
    failures.push(`Expected mobile tier=rich, got ${m.env?.postScrollDebug?.tier}`);
  }
  if (m.env?.dataFx !== expectedFx) {
    failures.push(`Expected data-fx=${expectedFx}, got ${m.env?.dataFx}`);
  }
  if ((m.env?.aliveAfterLoadMs ?? Infinity) > 500) {
    failures.push(`aliveMotion ready after load ${m.env?.aliveAfterLoadMs} ms > 500 ms`);
  }
  if (m.env?.postScrollDebug?.hudLoaded) {
    failures.push('fxDebugHud must NOT load when ?fx-debug=1 is omitted');
  }
  if ((m.env?.postScrollDebug?.scrollTriggers ?? -1) !== 0) {
    failures.push(`Expected mobile ScrollTriggers=0, got ${m.env?.postScrollDebug?.scrollTriggers}`);
  }
  if ((m.scrollFrames?.idleRafPerSec ?? -1) !== 0) {
    failures.push(`Expected idle rAF/s=0 in rich, got ${m.scrollFrames?.idleRafPerSec}`);
  }
  if ((m.resources?.loadedJsGz ?? Infinity) > MOBILE_JS_GZ_CAP) {
    failures.push(`Mobile JS gz ${m.resources?.loadedJsGz} B > cap ${MOBILE_JS_GZ_CAP} B`);
  }
  if (m.resources?.projectAiJpgLoaded) {
    failures.push('Fallback project-ai.jpg must never load on modern browsers');
  }
  const p95Cap = (m.scrollFrames?.p50Ms ?? 0) >= 14 ? 18.2 : 16.7;
  if ((m.scrollFrames?.p95Ms ?? Infinity) > p95Cap) {
    failures.push(`4x CPU scroll p95 ${m.scrollFrames?.p95Ms} ms > ${p95Cap} ms`);
  }
  if ((m6?.scrollFrames?.p95Ms ?? Infinity) > 28) {
    failures.push(`6x CPU scroll p95 ${m6?.scrollFrames?.p95Ms} ms > 28 ms`);
  }
  if ((m.mainThread?.scrollLoafCount ?? Infinity) > scrollLoafCap) {
    failures.push(`4x CPU scroll LoAF count ${m.mainThread?.scrollLoafCount} > ${scrollLoafCap}`);
  }
  if ((m.mainThread?.cls ?? 0) >= 0.05) {
    failures.push(`Mobile CLS ${m.mainThread?.cls} >= 0.05`);
  }
  for (const key of ['openProjectModal', 'useProjectFilter', 'openCommandPalette', 'toggleTheme']) {
    const item = m.interactions?.[key];
    const evtMs = typeof item?.maxEventObserverMs === 'number' ? item.maxEventObserverMs : (item?.clickToPaintMs ?? 0);
    if (evtMs > 300) {
      failures.push(`4x interaction ${key} EventTiming ${evtMs} ms > 300 ms`);
    }
  }
  if (failures.length > 0) {
    throw new Error(`FX=${expectedFx} perf guard assertions failed:\n  - ` + failures.join('\n  - '));
  }
  const vsyncNote = p95Cap > 16.7 ? ` [60Hz VSync cap ${p95Cap}ms]` : '';
  console.log(
    `Mobile [390x844 @4x fx=${expectedFx}]: alive=+${m.env.aliveAfterLoadMs}ms | Idle rAF/s=${m.scrollFrames.idleRafPerSec} | ` +
      `JS=${m.resources.loadedJsGz} B (<=${MOBILE_JS_GZ_CAP}) | 4x p95=${m.scrollFrames.p95Ms} ms${vsyncNote} | 6x p95=${m6.scrollFrames.p95Ms} ms | scrollLoAF=${m.mainThread.scrollLoafCount} (<=${scrollLoafCap}) ✓`
  );
}

async function main() {
  console.log('=== RUNNING PERFORMANCE REGRESSION GUARD (`npm run test:perf`) ===');
  const { srv, port } = await startDistServer();
  const baseUrl = `http://127.0.0.1:${port}/`;
  const tmpFx2 = path.join(os.tmpdir(), `myportfolio-test-perf-fx2-${process.pid}.json`);
  const tmpFx3 = path.join(os.tmpdir(), `myportfolio-test-perf-fx3-${process.pid}.json`);

  try {
    await assertDesktopFullTier(baseUrl);
    await assertGovernorDowngrade(baseUrl);
  } finally {
    srv.close();
  }

  try {
    execFileSync(
      process.execPath,
      [path.resolve('scripts/measure-scroll.mjs'), '--out', tmpFx2],
      { stdio: 'inherit', env: { ...process.env, CHROME_PATH } }
    );
    assertReportBudgets(JSON.parse(fs.readFileSync(tmpFx2, 'utf8')), '2', 8);

    execFileSync(
      process.execPath,
      [path.resolve('scripts/measure-scroll.mjs'), '--query', '?perf=rich&fx=3', '--out', tmpFx3],
      { stdio: 'inherit', env: { ...process.env, CHROME_PATH } }
    );
    assertReportBudgets(JSON.parse(fs.readFileSync(tmpFx3, 'utf8')), '3', 10);

    console.log('ALL PERF REGRESSION GUARDS PASSED!');
  } finally {
    if (fs.existsSync(tmpFx2)) fs.unlinkSync(tmpFx2);
    if (fs.existsSync(tmpFx3)) fs.unlinkSync(tmpFx3);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
