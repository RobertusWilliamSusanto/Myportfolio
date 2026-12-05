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
const MOBILE_JS_GZ_CAP = 30500; // 27,728 B lite baseline + 10%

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
    await page.goto(url, { waitUntil: 'networkidle0' });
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
    const page = await browser.newPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await page.goto(url, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => Boolean(window.__smoothScroll?.applyGovernorLevel), { timeout: 5000 });

    await page.evaluate(() => window.__smoothScroll.applyGovernorLevel(1));
    const s1 = await page.evaluate(() => document.documentElement.getAttribute('data-rich-noblur'));
    await page.evaluate(() => window.__smoothScroll.applyGovernorLevel(2));
    const s2 = await page.evaluate(() => document.documentElement.getAttribute('data-rich-noparallax'));
    await page.evaluate(() => window.__smoothScroll.applyGovernorLevel(3));
    const s3 = await page.evaluate(() => document.documentElement.getAttribute('data-perf'));

    await page.reload({ waitUntil: 'networkidle0' });
    const persisted = await page.evaluate(() => ({
      tier: document.documentElement.getAttribute('data-perf'),
      gov: sessionStorage.getItem('perf_gov_level')
    }));

    if (s1 !== '1' || s2 !== '1' || s3 !== 'lite' || persisted.tier !== 'lite' || persisted.gov !== '3') {
      throw new Error(`Governor downgrade assertion failed: s1=${s1}, s2=${s2}, s3=${s3}, persisted=${JSON.stringify(persisted)}`);
    }
    console.log('Governor downgrade [1 -> 2 -> 3 -> sessionStorage persisted lite]: ✓');
  } finally {
    await browser.close();
  }
}

async function main() {
  console.log('=== RUNNING PERFORMANCE REGRESSION GUARD (`npm run test:perf`) ===');
  const { srv, port } = await startDistServer();
  const baseUrl = `http://127.0.0.1:${port}/`;
  const tmpReportPath = path.join(os.tmpdir(), `myportfolio-test-perf-${process.pid}.json`);

  try {
    await assertDesktopFullTier(baseUrl);
    await assertGovernorDowngrade(baseUrl);
  } finally {
    srv.close();
  }

  try {
    execFileSync(
      process.execPath,
      [path.resolve('scripts/measure-scroll.mjs'), '--out', tmpReportPath],
      { stdio: 'inherit', env: { ...process.env, CHROME_PATH } }
    );

    const report = JSON.parse(fs.readFileSync(tmpReportPath, 'utf8'));
    const m = report.cpu4x;
    const m6 = report.cpu6x;
    const failures = [];

    if (m.env?.postScrollDebug?.tier !== 'rich') {
      failures.push(`Expected mobile tier=rich, got ${m.env?.postScrollDebug?.tier}`);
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
    if ((m.scrollFrames?.p95Ms ?? Infinity) > 16.7) {
      failures.push(`4x CPU scroll p95 ${m.scrollFrames?.p95Ms} ms > 16.7 ms`);
    }
    if ((m6?.scrollFrames?.p95Ms ?? Infinity) > 25) {
      failures.push(`6x CPU scroll p95 ${m6?.scrollFrames?.p95Ms} ms > 25 ms`);
    }
    if ((m.mainThread?.scrollLoafCount ?? Infinity) > 5) {
      failures.push(`4x CPU scroll LoAF count ${m.mainThread?.scrollLoafCount} > 5`);
    }
    if ((m.mainThread?.cls ?? 0) >= 0.05) {
      failures.push(`Mobile CLS ${m.mainThread?.cls} >= 0.05`);
    }

    if (failures.length > 0) {
      throw new Error('Performance guard assertions failed:\n  - ' + failures.join('\n  - '));
    }

    console.log(
      `Mobile [390x844 @4x]: tier=${m.env.postScrollDebug.tier} | ScrollTriggers=${m.env.postScrollDebug.scrollTriggers} | ` +
        `Idle rAF/s=${m.scrollFrames.idleRafPerSec} | JS=${m.resources.loadedJsGz} B (<= ${MOBILE_JS_GZ_CAP}) | ` +
        `4x p95=${m.scrollFrames.p95Ms} ms | 6x p95=${m6.scrollFrames.p95Ms} ms | scrollLoAF=${m.mainThread.scrollLoafCount} ✓`
    );
    console.log('ALL PERF REGRESSION GUARDS PASSED!');
  } finally {
    if (fs.existsSync(tmpReportPath)) {
      fs.unlinkSync(tmpReportPath);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
