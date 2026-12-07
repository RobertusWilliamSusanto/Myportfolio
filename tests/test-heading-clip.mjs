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
      resolve({ srv, port: typeof addr === 'object' && addr ? addr.port : 4195 });
    });
  });
}

const VIEWPORTS = [
  { width: 360, height: 800, isMobile: true, hasTouch: true, dpr: 3 },
  { width: 390, height: 844, isMobile: true, hasTouch: true, dpr: 3 },
  { width: 390, height: 1380, isMobile: true, hasTouch: true, dpr: 3 },
  { width: 768, height: 1024, isMobile: true, hasTouch: true, dpr: 2 },
  { width: 1280, height: 900, isMobile: false, hasTouch: false, dpr: 1 },
  { width: 1280, height: 1380, isMobile: false, hasTouch: false, dpr: 1 },
  { width: 1440, height: 900, isMobile: false, hasTouch: false, dpr: 1 }
];

const LOCALES = ['/', '/en'];
const THEMES = ['dark', 'light'];
const MODES = ['', '?perf=rich&fx=1', '?perf=rich&fx=2', '?perf=lite'];

async function inspectHeadingsInPage(page, phaseLabel) {
  return page.evaluate((phase) => {
    const parseInset = (clipStr, ir) => {
      if (!clipStr || clipStr === 'none') return null;
      const m = clipStr.match(/^inset\(([^)]+)\)/i);
      if (!m) return null;
      const raw = m[1].split(/\bround\b/i)[0].trim().split(/\s+/);
      const toPx = (tok, dim) => {
        if (tok.endsWith('%')) return (parseFloat(tok) / 100) * dim;
        return parseFloat(tok) || 0;
      };
      const t = toPx(raw[0] ?? '0', ir.height);
      const r = toPx(raw[1] ?? raw[0] ?? '0', ir.width);
      const b = toPx(raw[2] ?? raw[0] ?? '0', ir.height);
      const l = toPx(raw[3] ?? raw[1] ?? raw[0] ?? '0', ir.width);
      return {
        top: ir.top + t,
        right: ir.right - r,
        bottom: ir.bottom - b,
        left: ir.left + l
      };
    };

    const failures = [];
    const checked = [];

    const checkNode = (mask, kind) => {
      const inner = mask.firstElementChild;
      if (!inner) return;
      const sec = mask.closest('section')?.id || 'none';
      const heading = mask.closest('h1, h2, h3');
      const hcs = heading ? getComputedStyle(heading) : null;
      const fontSize = hcs ? parseFloat(hcs.fontSize) : 0;
      const lineHeight = hcs ? parseFloat(hcs.lineHeight) : 0;

      if (kind === 'fx' && heading && fontSize > 0) {
        const lhRatio = lineHeight / fontSize;
        if (lhRatio < 1.15) {
          failures.push(`[${phase}] ${sec} lineHeight ratio ${lhRatio.toFixed(3)} < 1.15 (${lineHeight}/${fontSize})`);
        }
      }

      // Check ancestor overflow chain for fx-heading-inner
      let clipBox = { top: -Infinity, right: Infinity, bottom: Infinity, left: -Infinity };
      let cur = inner.parentElement;
      while (cur && cur !== document.documentElement) {
        const cs = getComputedStyle(cur);
        const ovX = cs.overflowX;
        const ovY = cs.overflowY;
        if (kind === 'fx' && (['hidden', 'auto', 'scroll'].includes(ovX) || ['hidden', 'auto', 'scroll'].includes(ovY))) {
          failures.push(`[${phase}] ${sec} ancestor <${cur.tagName.toLowerCase()} class="${cur.className}"> has overflow ${ovX}/${ovY}`);
        }
        if (ovX !== 'visible' || ovY !== 'visible') {
          const cr = cur.getBoundingClientRect();
          if (ovY !== 'visible') {
            clipBox.top = Math.max(clipBox.top, cr.top);
            clipBox.bottom = Math.min(clipBox.bottom, cr.bottom);
          }
          if (ovX !== 'visible') {
            clipBox.left = Math.max(clipBox.left, cr.left);
            clipBox.right = Math.min(clipBox.right, cr.right);
          }
        }
        cur = cur.parentElement;
      }

      const ir = inner.getBoundingClientRect();
      const ics = getComputedStyle(inner);
      const insetBox = parseInset(ics.clipPath, ir);
      if (insetBox) {
        clipBox.top = Math.max(clipBox.top, insetBox.top);
        clipBox.right = Math.min(clipBox.right, insetBox.right);
        clipBox.bottom = Math.min(clipBox.bottom, insetBox.bottom);
        clipBox.left = Math.max(clipBox.left, insetBox.left);
      }

      const anims = inner.getAnimations ? inner.getAnimations() : [];
      for (const a of anims) {
        if (a.playState === 'idle') continue;
        const timing = a.effect?.getComputedTiming?.();
        const prog = typeof timing?.progress === 'number' ? timing.progress : 1;
        if (prog < 0.999) {
          failures.push(`[${phase}] ${sec} (${kind}) anim "${a.animationName}" progress=${prog.toFixed(4)} < 0.999`);
        }
      }

      const range = document.createRange();
      range.selectNodeContents(inner);
      const rr = range.getBoundingClientRect();

      const marginTop = rr.top - clipBox.top;
      const marginBottom = clipBox.bottom - rr.bottom;
      const marginLeft = rr.left - clipBox.left;
      const marginRight = clipBox.right - rr.right;

      if (marginTop < 0 || marginBottom < 0 || marginLeft < 0 || marginRight < 0) {
        failures.push(
          `[${phase}] ${sec} (${kind}) "${inner.textContent.trim()}" clipped: ` +
            `mTop=${marginTop.toFixed(2)} mBot=${marginBottom.toFixed(2)} mLeft=${marginLeft.toFixed(2)} mRight=${marginRight.toFixed(2)} ` +
            `clipPath=${ics.clipPath}`
        );
      }

      checked.push({ sec, kind, marginTop, marginBottom });
    };

    document.querySelectorAll('.fx-heading-mask').forEach((m) => checkNode(m, 'fx'));
    document.querySelectorAll('.hero-word').forEach((m) => checkNode(m, 'hero'));

    return {
      tier: document.documentElement.getAttribute('data-perf'),
      fx: document.documentElement.getAttribute('data-fx'),
      checkedCount: checked.length,
      failures
    };
  }, phaseLabel);
}

async function waitForHeroAnimations(page) {
  await page.waitForFunction(
    () => {
      const words = Array.from(document.querySelectorAll('.hero-word-inner'));
      return words.every((el) => {
        const anims = el.getAnimations ? el.getAnimations() : [];
        return anims.every((a) => {
          if (a.playState === 'idle' || a.playState === 'finished') return true;
          const p = a.effect?.getComputedTiming?.().progress;
          return typeof p !== 'number' || p >= 0.999;
        });
      });
    },
    { timeout: 6000, polling: 50 }
  );
}

async function run() {
  console.log('=== RUNNING HEADING CLIP GEOMETRY REGRESSION TEST ===');
  const { srv, port } = await startDistServer();
  const baseUrl = `http://127.0.0.1:${port}`;
  const shotDir = path.resolve('screenshots/heading-clip');
  fs.mkdirSync(shotDir, { recursive: true });

  const launchBrowser = () =>
    puppeteer.launch({
      executablePath: CHROME_PATH,
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

  const cases = [];
  for (const vp of VIEWPORTS) {
    for (const locale of LOCALES) {
      for (const theme of THEMES) {
        for (const mode of MODES) {
          cases.push({ vp, locale, theme, mode });
        }
      }
    }
  }

  const totalCases = cases.length;
  const allFailures = [];
  const WORKERS = 3;
  let nextIdx = 0;

  async function runWorker() {
    const browser = await launchBrowser();
    try {
      const page = await browser.newPage();
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });

      while (true) {
        const myIdx = nextIdx++;
        if (myIdx >= cases.length) break;
        const { vp, locale, theme, mode } = cases[myIdx];

        await page.setViewport({
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.dpr,
          isMobile: vp.isMobile,
          hasTouch: vp.hasTouch
        });
        await page.evaluate((t) => localStorage.setItem('theme', t), theme);
        await page.goto(`${baseUrl}${locale}${mode}`, { waitUntil: 'load' });
        await page.evaluate(() => document.fonts.ready);
        await waitForHeroAnimations(page);

        await page.evaluate(() => window.scrollTo(0, 0));
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

        const maskCount = await page.evaluate(() => document.querySelectorAll('.fx-heading-mask').length);
        for (let idx = 0; idx < maskCount; idx += 1) {
          await page.evaluate((i) => {
            const el = document.querySelectorAll('.fx-heading-mask')[i];
            el?.scrollIntoView({ block: 'center', behavior: 'instant' });
          }, idx);
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

          const centerCheck = await page.evaluate((i) => {
            const mask = document.querySelectorAll('.fx-heading-mask')[i];
            const inner = mask?.firstElementChild;
            if (!mask || !inner) return null;
            const sec = mask.closest('section')?.id || 'none';
            const anims = inner.getAnimations ? inner.getAnimations() : [];
            const badAnim = anims.find((a) => {
              if (a.playState === 'idle') return false;
              const p = a.effect?.getComputedTiming?.().progress;
              return typeof p === 'number' && p < 0.999;
            });
            const ir = inner.getBoundingClientRect();
            const ics = getComputedStyle(inner);
            const m = ics.clipPath?.match(/^inset\(([^)]+)\)/i);
            let clipBox = { top: -Infinity, right: Infinity, bottom: Infinity, left: -Infinity };
            if (m) {
              const raw = m[1].split(/\bround\b/i)[0].trim().split(/\s+/);
              const toPx = (tok, dim) => (tok.endsWith('%') ? (parseFloat(tok) / 100) * dim : parseFloat(tok) || 0);
              clipBox = {
                top: ir.top + toPx(raw[0] ?? '0', ir.height),
                right: ir.right - toPx(raw[1] ?? raw[0] ?? '0', ir.width),
                bottom: ir.bottom - toPx(raw[2] ?? raw[0] ?? '0', ir.height),
                left: ir.left + toPx(raw[3] ?? raw[1] ?? raw[0] ?? '0', ir.width)
              };
            }
            const range = document.createRange();
            range.selectNodeContents(inner);
            const rr = range.getBoundingClientRect();
            return {
              sec,
              badAnim: badAnim ? { name: badAnim.animationName, prog: badAnim.effect?.getComputedTiming?.().progress } : null,
              mTop: rr.top - clipBox.top,
              mBot: clipBox.bottom - rr.bottom,
              mLeft: rr.left - clipBox.left,
              mRight: clipBox.right - rr.right
            };
          }, idx);

          if (centerCheck) {
            const tag = `${vp.width}x${vp.height} ${locale} ${theme} ${mode || 'default'} center #${centerCheck.sec}`;
            if (centerCheck.badAnim) {
              allFailures.push(`[${tag}] anim incomplete: ${JSON.stringify(centerCheck.badAnim)}`);
            }
            if (centerCheck.mTop < 0 || centerCheck.mBot < 0 || centerCheck.mLeft < 0 || centerCheck.mRight < 0) {
              allFailures.push(`[${tag}] clipped: ${JSON.stringify(centerCheck)}`);
            }
          }
        }

        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight - window.innerHeight));
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

        const bottomRes = await inspectHeadingsInPage(
          page,
          `${vp.width}x${vp.height} ${locale} ${theme} ${mode || 'default'} bottom`
        );
        if (bottomRes.checkedCount < 8) {
          allFailures.push(`Expected >= 8 masked/hero spans, got ${bottomRes.checkedCount}`);
        }
        allFailures.push(...bottomRes.failures);
      }
      await page.close();
    } finally {
      await browser.close();
    }
  }

  try {
    await Promise.all(Array.from({ length: WORKERS }, () => runWorker()));

    const browser = await launchBrowser();
    try {
      const page = await browser.newPage();
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });

      // 4. Descender probe ("g j p q y") & screenshot verification at 390 & 1280
      for (const vp of [
        { width: 390, height: 844, isMobile: true, hasTouch: true, dpr: 3 },
        { width: 1280, height: 900, isMobile: false, hasTouch: false, dpr: 1 }
      ]) {
        await page.setViewport({
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.dpr,
          isMobile: vp.isMobile,
          hasTouch: vp.hasTouch
        });
        for (const fxMode of ['?perf=rich&fx=2']) {
          await page.evaluate(() => localStorage.setItem('theme', 'dark'));
          await page.goto(`${baseUrl}/${fxMode}`, { waitUntil: 'load' });
          await page.evaluate(() => document.fonts.ready);
          await waitForHeroAnimations(page);

          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight - window.innerHeight));
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

          if (fxMode === '?perf=rich&fx=2') {
            const contactEl = await page.$('#contact h2');
            await contactEl?.screenshot({ path: path.join(shotDir, `contact-${vp.width}-fx2.png`) });
          }

          // Inject descenders into #contact heading and hero word 1, then verify geometry + screenshot
          await page.evaluate(() => {
            const contactInner = document.querySelector('#contact .fx-heading-inner');
            if (contactInner) contactInner.textContent = 'Mari jg pqy bangun sesuatu yang bermakna.';
            const heroInner = document.querySelector('.hero-word-inner');
            if (heroInner) heroInner.textContent = 'gjpqy';
          });
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

          const probeBottom = await inspectHeadingsInPage(page, `descender-probe ${vp.width} ${fxMode} bottom`);
          allFailures.push(...probeBottom.failures);

          if (fxMode === '?perf=rich&fx=2') {
            const contactEl = await page.$('#contact h2');
            await contactEl?.screenshot({ path: path.join(shotDir, `descender-${vp.width}-fx2.png`) });
          }
        }
      }
    } finally {
      await browser.close();
    }

    if (allFailures.length > 0) {
      throw new Error(`Heading clip regression failures (${allFailures.length}):\n` + allFailures.slice(0, 20).join('\n'));
    }
    console.log(`ALL ${totalCases} MATRIX CASES + DESCENDER PROBES PASSED!`);
  } finally {
    srv.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
