import http from 'http';
import fs from 'fs';
import os from 'os';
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

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

function patchHtmlNoTimeline(htmlPath) {
  let html = fs.readFileSync(htmlPath, 'utf8');
  html = html
    .replace(/animation-timeline:\s*view\(\)/gi, 'animation-timeline:__unsupported__')
    .replace(/animation-timeline:\s*scroll\(\)/gi, 'animation-timeline:__unsupported__');
  fs.writeFileSync(htmlPath, html, 'utf8');
}

function startServer(rootDir) {
  return new Promise((resolve) => {
    const srv = http.createServer((reqMsg, res) => {
      let p = decodeURI((reqMsg.url || '/').split('?')[0]);
      if (p === '/' || p === '') p = '/index.html';
      else if (p === '/en' || p === '/en/') p = '/en/index.html';
      const fp = path.join(rootDir, p.replace(/^\//, ''));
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

async function run() {
  console.log('=== RUNNING NO-ANIMATION-TIMELINE FALLBACK TEST ===');
  const distSrc = path.resolve('dist');
  if (!fs.existsSync(path.join(distSrc, 'index.html'))) {
    throw new Error('dist/index.html missing — run `npm run build` first.');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'no-timeline-dist-'));
  copyDirSync(distSrc, tmpDir);
  patchHtmlNoTimeline(path.join(tmpDir, 'index.html'));
  patchHtmlNoTimeline(path.join(tmpDir, 'en', 'index.html'));

  const { srv, port } = await startServer(tmpDir);
  const baseUrl = `http://127.0.0.1:${port}`;
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const viewports = [
      { name: '390', width: 390, height: 844, isMobile: true, hasTouch: true, dpr: 3 },
      { name: '1280', width: 1280, height: 900, isMobile: false, hasTouch: false, dpr: 1 }
    ];
    const locales = ['/', '/en'];
    const failures = [];

    for (const vp of viewports) {
      for (const locale of locales) {
        const page = await browser.newPage();
        const errors = [];
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(m.text());
        });
        page.on('pageerror', (e) => errors.push(e.message));

        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
        await page.setViewport({
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.dpr,
          isMobile: vp.isMobile,
          hasTouch: vp.hasTouch
        });
        await page.evaluateOnNewDocument(() => {
          const origSupports = CSS.supports.bind(CSS);
          CSS.supports = function (...args) {
            if (args.some((a) => String(a).includes('animation-timeline'))) return false;
            return origSupports(...args);
          };
        });

        await page.goto(`${baseUrl}${locale}`, { waitUntil: 'networkidle0' });
        await page.waitForFunction(() => Boolean(window.__smoothScroll), { timeout: 4000 });
        await page.evaluate(() => document.fonts.ready);
        await new Promise((r) => setTimeout(r, 500));

        const maxY = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
        for (let y = 0; y <= maxY; y += 300) {
          await page.evaluate((yy) => window.scrollTo(0, yy), y);
          await new Promise((r) => setTimeout(r, 80));
        }
        await page.evaluate((yy) => window.scrollTo(0, yy), maxY);
        await page.waitForFunction(() => {
          const el = document.querySelector('.timeline-progress-fill');
          const p = el?.parentElement;
          return el && p && p.getBoundingClientRect().height > 0 && el.getBoundingClientRect().height / p.getBoundingClientRect().height >= 0.99;
        }, { timeout: 1500 }).catch(() => {});

        const res = await page.evaluate(() => {
          const hiddenReveals = Array.from(document.querySelectorAll('.scroll-reveal')).filter(
            (el) => Number.parseFloat(getComputedStyle(el).opacity) < 0.99
          ).length;

          const timelineEl = document.querySelector('.timeline-progress-fill');
          const tlCs = timelineEl ? getComputedStyle(timelineEl) : null;
          const tlRect = timelineEl ? timelineEl.getBoundingClientRect() : null;
          const tlParentRect = timelineEl?.parentElement ? timelineEl.parentElement.getBoundingClientRect() : null;
          const timelineHeightRatio =
            tlRect && tlParentRect && tlParentRect.height > 0 ? Number((tlRect.height / tlParentRect.height).toFixed(3)) : 0;
          const tlScale = tlCs ? tlCs.scale : 'none';
          const tlTransform = tlCs ? tlCs.transform : 'none';

          const progressEl = document.getElementById('scroll-progress');
          const progTransform = progressEl ? getComputedStyle(progressEl).transform : 'none';
          let progressScaleX = 0;
          if (progTransform && progTransform !== 'none') {
            const m = progTransform.match(/^matrix\(([^)]+)\)/);
            if (m) progressScaleX = Number.parseFloat(m[1].split(',')[0]);
          }

          const invisibleHeadings = Array.from(document.querySelectorAll('.fx-heading-inner, .hero-word-inner')).filter(
            (el) => Number.parseFloat(getComputedStyle(el).opacity) < 0.99
          ).length;

          return {
            tier: document.documentElement.getAttribute('data-perf'),
            hiddenReveals,
            timelineHeightRatio,
            tlScale,
            tlTransform,
            progressScaleX,
            progTransform,
            invisibleHeadings
          };
        });

        await page.close();
        const tag = `${vp.name} ${locale} (tier=${res.tier})`;
        if (errors.length > 0) failures.push(`[${tag}] console/page errors: ${JSON.stringify(errors)}`);
        if (res.hiddenReveals > 0) failures.push(`[${tag}] ${res.hiddenReveals} .scroll-reveal elements hidden`);
        if (res.timelineHeightRatio < 0.99) {
          failures.push(
            `[${tag}] .timeline-progress-fill rendered height ratio=${res.timelineHeightRatio} < 0.99 (scale=${res.tlScale}, transform=${res.tlTransform})`
          );
        }
        if (res.progressScaleX < 0.8) {
          failures.push(`[${tag}] #scroll-progress scaleX=${res.progressScaleX} < 0.8 (${res.progTransform})`);
        }
        if (res.invisibleHeadings > 0) {
          failures.push(`[${tag}] ${res.invisibleHeadings} masked/hero headings not visible`);
        }
        console.log(
          `  [${tag}] hiddenReveals=${res.hiddenReveals} timelineRatio=${res.timelineHeightRatio} (scale=${res.tlScale}) progressScaleX=${res.progressScaleX.toFixed(2)} errors=${errors.length}`
        );
      }
    }

    if (failures.length > 0) {
      throw new Error(`No-timeline fallback test FAILED (${failures.length}):\n  - ` + failures.join('\n  - '));
    }
    console.log('ALL NO-ANIMATION-TIMELINE FALLBACK CHECKS PASSED!');
  } finally {
    await browser.close();
    srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
