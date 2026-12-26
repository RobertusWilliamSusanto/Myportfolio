import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { createRequire } from 'module';

const req = createRequire(path.join(process.cwd(), 'package.json'));
const puppeteer = req('puppeteer-core');

const DEFAULT_CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PATH = process.env.CHROME_PATH || DEFAULT_CHROME_PATH;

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
  '.pdf': 'application/pdf',
  '.svg': 'image/svg+xml'
};

const BUDGETS = {
  p95FrameTime4xMs: 16.7,
  p95FrameTime6xMs: 28,
  scrollLoafCount4xMax: 8,
  totalLoafCount4xMax: 14,
  clsMax: 0.05,
  tbt4xMaxMs: 500,
  interactionMaxMs: 300,
  idleRafPerSecMax: 0
};

function parseArgs(argv) {
  const args = {
    out: 'perf/baseline.json',
    url: null,
    query: '',
    trace: null,
    check: false,
    desktopShots: null
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out' && argv[i + 1]) args.out = argv[++i];
    else if (a === '--url' && argv[i + 1]) args.url = argv[++i];
    else if (a === '--query' && argv[i + 1]) args.query = argv[++i];
    else if (a === '--trace' && argv[i + 1]) args.trace = argv[++i];
    else if (a === '--check') args.check = true;
    else if (a === '--desktop-shots' && argv[i + 1]) args.desktopShots = argv[++i];
  }
  return args;
}

function createDistServer() {
  const distDir = path.resolve('dist');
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
      resolve({ srv, port: typeof addr === 'object' && addr ? addr.port : 4199 });
    });
  });
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function measureDiskJsGz() {
  const result = { astroFiles: {}, publicJsFiles: {}, astroTotalGz: 0, publicTotalGz: 0, totalDiskGz: 0 };
  const astroDir = path.resolve('dist/_astro');
  if (fs.existsSync(astroDir)) {
    for (const f of fs.readdirSync(astroDir).filter((x) => x.endsWith('.js'))) {
      const gz = zlib.gzipSync(fs.readFileSync(path.join(astroDir, f))).length;
      result.astroFiles[f] = gz;
      result.astroTotalGz += gz;
    }
  }
  const pubJsDir = path.resolve('public/js');
  if (fs.existsSync(pubJsDir)) {
    for (const f of fs.readdirSync(pubJsDir).filter((x) => x.endsWith('.js'))) {
      const gz = zlib.gzipSync(fs.readFileSync(path.join(pubJsDir, f))).length;
      result.publicJsFiles[f] = gz;
      result.publicTotalGz += gz;
    }
  }
  result.totalDiskGz = result.astroTotalGz + result.publicTotalGz;
  return result;
}

async function setupMobilePage(browser, cpuRate, url) {
  const page = await browser.newPage();
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
  await page.setViewport({
    width: 390,
    height: 844,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true
  });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);

  const jsResponses = [];
  const fontResponses = [];
  const imageResponses = [];
  page.on('response', async (res) => {
    try {
      const rUrl = res.url();
      const status = res.status();
      if (status >= 400) return;
      const pathname = new URL(rUrl).pathname;
      const headers = res.headers();
      if (pathname.endsWith('.js') || headers['content-type']?.includes('javascript')) {
        let gzSize = 0;
        try {
          const buf = await res.buffer();
          gzSize = zlib.gzipSync(buf).length;
        } catch {
          gzSize = Number(headers['content-length'] || 0);
        }
        jsResponses.push({ url: pathname, gzBytes: gzSize });
      } else if (/\.(woff2?|ttf|otf)$/i.test(pathname)) {
        fontResponses.push({ url: pathname, bytes: Number(headers['content-length'] || 0) });
      } else if (/\.(avif|webp|png|jpe?g|svg)$/i.test(pathname)) {
        imageResponses.push({ url: pathname, bytes: Number(headers['content-length'] || 0) });
      }
    } catch {}
  });

  await page.evaluateOnNewDocument(() => {
    window.__perfData = {
      loafs: [],
      longTasks: [],
      cls: 0,
      events: [],
      rafCounts: { active: false, count: 0 },
      frameSamples: []
    };

    const origRaf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => {
      if (window.__perfData.rafCounts.active) {
        window.__perfData.rafCounts.count += 1;
      }
      return origRaf(cb);
    };

    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          const scripts = Array.isArray(e.scripts)
            ? e.scripts.map((s) => ({
                invoker: s.invoker || '',
                sourceURL: s.sourceURL || '',
                duration: Math.round(s.duration || 0)
              }))
            : [];
          window.__perfData.loafs.push({
            startTime: Math.round(e.startTime),
            duration: Math.round(e.duration),
            blockingDuration: Math.round(e.blockingDuration || 0),
            scripts
          });
        }
      }).observe({ type: 'long-animation-frame', buffered: true });
    } catch {}

    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__perfData.longTasks.push({
            startTime: Math.round(e.startTime),
            duration: Math.round(e.duration)
          });
        }
      }).observe({ type: 'longtask', buffered: true });
    } catch {}

    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput) {
            window.__perfData.cls += e.value;
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {}

    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__perfData.events.push({
            name: e.name,
            startTime: Math.round(e.startTime),
            duration: Math.round(e.duration)
          });
        }
      }).observe({ type: 'event', durationThreshold: 16, buffered: true });
    } catch {}
  });

  await page.goto(url, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 1200));

  return { page, cdp, jsResponses, fontResponses, imageResponses };
}

async function performScrollStep(page, cdp, targetDistance) {
  const beforeY = await page.evaluate(() => window.scrollY);
  try {
    await cdp.send('Input.synthesizeScrollGesture', {
      x: 195,
      y: 620,
      yDistance: -targetDistance,
      speed: 900,
      gestureSourceType: 'touch',
      preventFling: true
    });
  } catch {
    await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: 'auto' }), targetDistance);
  }
  await new Promise((r) => setTimeout(r, 180));
  const afterY = await page.evaluate(() => window.scrollY);
  if (Math.abs(afterY - beforeY) < 10) {
    await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: 'auto' }), targetDistance);
    await new Promise((r) => setTimeout(r, 180));
  }
}

async function runSingleCpuPass(browser, cpuRate, url) {
  const { page, cdp, jsResponses, fontResponses, imageResponses } = await setupMobilePage(browser, cpuRate, url);

  const envInfo = await page.evaluate(() => {
    let gpu = { webglVendor: 'unavailable', webglRenderer: 'unavailable' };
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        gpu = {
          webglVendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
          webglRenderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
        };
      }
    } catch {}
    const nav = performance.getEntriesByType('navigation')[0];
    const loadEnd = nav ? Math.round(nav.loadEventEnd) : null;
    const aliveReady = window.__aliveReadyMs ?? null;
    return {
      dataPerf: document.documentElement.getAttribute('data-perf'),
      dataFx: document.documentElement.getAttribute('data-fx'),
      dataFxPref: document.documentElement.getAttribute('data-fx-pref'),
      dataMotion: document.documentElement.getAttribute('data-motion'),
      fineHover: Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches),
      hasLenisClass: document.documentElement.classList.contains('lenis'),
      hasGsapReady: document.documentElement.dataset.gsapReady === '1',
      loadEventEndMs: loadEnd,
      aliveReadyMs: aliveReady,
      aliveAfterLoadMs: loadEnd !== null && aliveReady !== null ? Math.max(0, aliveReady - loadEnd) : null,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      gpu,
      smoothScrollDebug: window.__smoothScroll?.getDebugInfo ? window.__smoothScroll.getDebugInfo() : null
    };
  });

  const maxScroll = Math.max(800, envInfo.scrollHeight - envInfo.innerHeight);
  const numSteps = Math.min(18, Math.max(12, Math.ceil(maxScroll / 380)));
  const stepSize = Math.ceil(maxScroll / numSteps);

  const windows = [];
  const allFrameDeltas = [];

  for (let i = 0; i < numSteps; i++) {
    const startY = await page.evaluate(() => Math.round(window.scrollY));
    const loafBefore = await page.evaluate(() => window.__perfData.loafs.length);

    await page.evaluate(() => {
      window.__stepDeltas = [];
      window.__stepRecActive = true;
      let lastTs = performance.now();
      function tick(now) {
        if (!window.__stepRecActive) return;
        const dt = now - lastTs;
        lastTs = now;
        if (dt > 0 && dt < 2000) {
          window.__stepDeltas.push(Number(dt.toFixed(2)));
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });

    await performScrollStep(page, cdp, stepSize);

    const stepResult = await page.evaluate(() => {
      window.__stepRecActive = false;
      const y = Math.round(window.scrollY);
      const sections = Array.from(document.querySelectorAll('main section[id]'));
      let sectionName = 'top';
      for (const s of sections) {
        const rect = s.getBoundingClientRect();
        if (rect.top <= window.innerHeight * 0.6 && rect.bottom >= 0) {
          sectionName = s.id;
        }
      }
      return {
        endY: y,
        deltas: window.__stepDeltas.slice(),
        loafAfter: window.__perfData.loafs.length,
        section: sectionName
      };
    });

    const sorted = [...stepResult.deltas].sort((a, b) => a - b);
    allFrameDeltas.push(...stepResult.deltas);
    windows.push({
      step: i + 1,
      startY,
      endY: stepResult.endY,
      section: stepResult.section,
      sampleCount: sorted.length,
      p50Ms: percentile(sorted, 50),
      p95Ms: percentile(sorted, 95),
      maxMs: sorted.length ? sorted[sorted.length - 1] : 0,
      loafDelta: stepResult.loafAfter - loafBefore
    });
  }

  await new Promise((r) => setTimeout(r, 350));
  const idleRafPerSec = await page.evaluate(async () => {
    window.__perfData.rafCounts.count = 0;
    window.__perfData.rafCounts.active = true;
    await new Promise((r) => setTimeout(r, 1000));
    window.__perfData.rafCounts.active = false;
    return window.__perfData.rafCounts.count;
  });

  const postScrollDebug = await page.evaluate(() => ({
    smoothScrollDebug: window.__smoothScroll?.getDebugInfo ? window.__smoothScroll.getDebugInfo() : null
  }));

  // Capture load+scroll performance metrics BEFORE running modal/filter/nav interactions
  const scrollPerfRaw = await page.evaluate((loadEndMs) => {
    const loafs = window.__perfData.loafs;
    const longTasks = window.__perfData.longTasks;
    const tbtMs = Math.round(longTasks.reduce((a, t) => a + Math.max(0, t.duration - 50), 0));
    const cutoff = typeof loadEndMs === 'number' ? loadEndMs : 0;
    const postLoadTbtMs = Math.round(
      longTasks
        .filter((t) => t.startTime >= cutoff)
        .reduce((a, t) => a + Math.max(0, t.duration - 50), 0)
    );
    const maxLongTaskMs = longTasks.reduce((m, t) => Math.max(m, t.duration), 0);
    const maxLoafMs = loafs.reduce((m, l) => Math.max(m, l.duration), 0);
    const totalLoafBlockingMs = loafs.reduce((a, l) => a + (l.blockingDuration || 0), 0);
    const worstLoafs = [...loafs].sort((a, b) => b.duration - a.duration).slice(0, 5);
    return {
      loafCount: loafs.length,
      maxLoafMs,
      totalLoafBlockingMs,
      worstLoafs,
      longTaskCount: longTasks.length,
      maxLongTaskMs,
      tbtMs,
      postLoadTbtMs,
      cls: Number(window.__perfData.cls.toFixed(4))
    };
  }, envInfo.loadEventEndMs);

  // Measure INP-style interactions
  const interactions = {};
  const measureClickToPaint = async (name, setupFn, actionFn, cleanupFn) => {
    if (setupFn) await setupFn();
    await new Promise((r) => setTimeout(r, 120));
    const eventsBefore = await page.evaluate(() => window.__perfData.events.length);
    const t0 = await page.evaluate(() => performance.now());
    await actionFn();
    const t1 = await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now())));
        })
    );
    const eventsAfter = await page.evaluate((idx) => window.__perfData.events.slice(idx), eventsBefore);
    const maxEventDur = eventsAfter.reduce((m, e) => Math.max(m, e.duration || 0), 0);
    interactions[name] = {
      clickToPaintMs: Number((t1 - t0).toFixed(1)),
      maxEventObserverMs: maxEventDur
    };
    if (cleanupFn) await cleanupFn();
    await new Promise((r) => setTimeout(r, 180));
  };

  await measureClickToPaint(
    'switchProjectDoor',
    async () => {
      await page.evaluate(() => document.getElementById('projects')?.scrollIntoView({ behavior: 'instant' }));
      await page.waitForSelector('#door-desktop', { timeout: 5000 });
      await page.waitForFunction(() => Boolean(window.__projectDoors), { timeout: 5000 });
    },
    async () => {
      await page.click('#door-desktop');
      await page.waitForFunction(
        () => document.documentElement.getAttribute('data-active-room') === 'desktop' && !document.getElementById('room-desktop')?.hidden,
        { timeout: 3000 }
      );
    },
    async () => {
      await page.click('#door-ai');
      await page.waitForFunction(
        () => document.documentElement.getAttribute('data-active-room') === 'ai',
        { timeout: 2000 }
      );
      await page.click('#door-web');
    }
  );

  await measureClickToPaint(
    'openProjectModal',
    async () => {
      await page.evaluate(() => document.getElementById('projects')?.scrollIntoView({ behavior: 'instant' }));
      await new Promise((r) => setTimeout(r, 100));
    },
    async () => {
      await page.click('#projects [data-project-trigger]');
      await page.waitForSelector('dialog.project-dialog[open]', { timeout: 4000 });
    },
    async () => {
      await page.keyboard.press('Escape');
    }
  );

  await measureClickToPaint(
    'openCommandPalette',
    async () => {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    },
    async () => {
      const hasVisibleCmdBtn = await page.$eval('#cmd-palette-open', (el) => getComputedStyle(el).display !== 'none').catch(() => false);
      if (hasVisibleCmdBtn) {
        await page.click('#cmd-palette-open');
      } else {
        await page.keyboard.down('Control');
        await page.keyboard.press('KeyK');
        await page.keyboard.up('Control');
      }
      await page.waitForSelector('#cmd-palette-dialog[open]', { timeout: 4000 });
    },
    async () => {
      await page.keyboard.press('Escape');
    }
  );

  await measureClickToPaint(
    'toggleTheme',
    null,
    async () => {
      const wasDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
      await page.click('.theme-toggle-btn');
      await page.waitForFunction(
        (prev) => document.documentElement.classList.contains('dark') !== prev,
        { timeout: 2000 },
        wasDark
      );
    },
    async () => {
      await page.click('.theme-toggle-btn');
    }
  );

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await new Promise((r) => setTimeout(r, 120));
  const langStart = Date.now();
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load', timeout: 10000 }),
    page.click('header a[href="/en"]')
  ]);
  interactions.switchLanguage = { navigationLoadMs: Date.now() - langStart };

  const uniqueJsMap = new Map();
  for (const r of jsResponses) {
    uniqueJsMap.set(r.url, r.gzBytes);
  }
  const uniqueJs = Array.from(uniqueJsMap.entries()).map(([file, gzBytes]) => ({ file, gzBytes }));
  const totalLoadedJsGz = uniqueJs.reduce((a, b) => a + b.gzBytes, 0);

  const uniqueImages = Array.from(new Set(imageResponses.map((i) => i.url)));
  const uniqueFonts = Array.from(new Set(fontResponses.map((f) => f.url)));

  const sortedAll = [...allFrameDeltas].sort((a, b) => a - b);
  const worstWindow = [...windows].sort((a, b) => b.p95Ms - a.p95Ms || b.maxMs - a.maxMs)[0] || null;
  const scrollLoafCount = windows.reduce((sum, w) => sum + (w.loafDelta || 0), 0);

  await page.close();

  return {
    cpuRate,
    env: {
      ...envInfo,
      postScrollDebug: postScrollDebug.smoothScrollDebug
    },
    scrollFrames: {
      sampleCount: sortedAll.length,
      p50Ms: percentile(sortedAll, 50),
      p95Ms: percentile(sortedAll, 95),
      p99Ms: percentile(sortedAll, 99),
      maxMs: sortedAll.length ? sortedAll[sortedAll.length - 1] : 0,
      framesOver20ms: sortedAll.filter((d) => d > 20).length,
      framesOver50ms: sortedAll.filter((d) => d > 50).length,
      idleRafPerSec,
      worstWindow,
      windows
    },
    mainThread: {
      ...scrollPerfRaw,
      scrollLoafCount
    },
    interactions,
    resources: {
      loadedJsGz: totalLoadedJsGz,
      loadedJsFiles: uniqueJs,
      loadedFonts: uniqueFonts,
      loadedImages: uniqueImages,
      projectAiJpgLoaded: uniqueImages.some((u) => u.includes('project-ai.jpg')),
      profilePngLoaded: uniqueImages.some((u) => u.includes('profile.png'))
    }
  };
}

async function captureWorstScrollTrace(browser, url, worstWindow, tracePath) {
  if (!worstWindow) return null;
  const traceDir = path.dirname(tracePath);
  fs.mkdirSync(traceDir, { recursive: true });

  const { page, cdp } = await setupMobilePage(browser, 4, url);
  const startY = Math.max(0, worstWindow.startY - 60);
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), startY);
  await new Promise((r) => setTimeout(r, 250));

  await page.tracing.start({
    path: tracePath,
    categories: [
      'devtools.timeline',
      'v8.execute',
      'blink.user_timing',
      'disabled-by-default-devtools.timeline.frame'
    ]
  });

  const deltaY = Math.max(320, worstWindow.endY - worstWindow.startY);
  await performScrollStep(page, cdp, deltaY);
  await new Promise((r) => setTimeout(r, 250));
  await page.tracing.stop();
  await page.close();

  try {
    const raw = JSON.parse(fs.readFileSync(tracePath, 'utf8'));
    const events = Array.isArray(raw.traceEvents) ? raw.traceEvents : [];
    const tracked = new Set([
      'Layout',
      'UpdateLayoutTree',
      'Paint',
      'CompositeLayers',
      'FunctionCall',
      'EvaluateScript',
      'FireAnimationFrame',
      'RunTask',
      'HitTest'
    ]);
    const summary = {};
    for (const ev of events) {
      if (ev.ph === 'X' && typeof ev.dur === 'number' && tracked.has(ev.name)) {
        if (!summary[ev.name]) summary[ev.name] = { count: 0, totalMs: 0, maxMs: 0 };
        const ms = ev.dur / 1000;
        summary[ev.name].count += 1;
        summary[ev.name].totalMs += ms;
        if (ms > summary[ev.name].maxMs) summary[ev.name].maxMs = ms;
      }
    }
    for (const k of Object.keys(summary)) {
      summary[k].totalMs = Number(summary[k].totalMs.toFixed(2));
      summary[k].maxMs = Number(summary[k].maxMs.toFixed(2));
    }
    return {
      traceFile: tracePath.replace(/\\/g, '/'),
      window: { startY: worstWindow.startY, endY: worstWindow.endY, section: worstWindow.section },
      topCategories: summary
    };
  } catch (err) {
    return { traceFile: tracePath, error: String(err) };
  }
}

async function captureDesktopScreenshots(browser, url, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const page = await browser.newPage();
  for (const w of [1280, 1440]) {
    await page.setViewport({ width: w, height: 900, deviceScaleFactor: 1 });
    await page.goto(url, { waitUntil: 'networkidle0' });
    await new Promise((r) => setTimeout(r, 900));
    await page.screenshot({ path: path.join(outDir, `desktop-${w}-fold.png`), fullPage: false });
    await page.screenshot({ path: path.join(outDir, `desktop-${w}-full.png`), fullPage: true });
  }
  await page.close();
}

async function main() {
  const args = parseArgs(process.argv);
  let serverInfo = null;
  let targetUrl = args.url;

  if (!targetUrl) {
    serverInfo = await createDistServer();
    const q = args.query ? (args.query.startsWith('?') ? args.query : `?${args.query}`) : '';
    targetUrl = `http://127.0.0.1:${serverInfo.port}/${q}`;
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    if (args.desktopShots) {
      await captureDesktopScreenshots(browser, targetUrl, args.desktopShots);
    }

    const diskJs = args.url ? null : measureDiskJsGz();
    const cpu4x = await runSingleCpuPass(browser, 4, targetUrl);
    const cpu6x = await runSingleCpuPass(browser, 6, targetUrl);

    let traceSummary = null;
    if (args.trace && cpu4x.scrollFrames.worstWindow) {
      traceSummary = await captureWorstScrollTrace(browser, targetUrl, cpu4x.scrollFrames.worstWindow, args.trace);
    }

    const report = {
      timestamp: new Date().toISOString(),
      targetUrl: args.url || 'dist/',
      emulation: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
      budgets: BUDGETS,
      diskJs,
      cpu4x,
      cpu6x,
      traceSummary
    };

    const outPath = path.resolve(args.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

    console.log(`\n=== SCROLL & PERF BENCHMARK (${args.out}) ===`);
    console.log(
      `Tier: data-perf=${cpu4x.env.dataPerf} fx=${cpu4x.env.dataFx ?? 'n/a'} | Lenis=${cpu4x.env.hasLenisClass} | ` +
      `ScrollTriggers=${cpu4x.env.smoothScrollDebug?.scrollTriggers ?? 'n/a'} | Idle rAF/s=${cpu4x.scrollFrames.idleRafPerSec} | ` +
      `aliveAfterLoad=${cpu4x.env.aliveAfterLoadMs ?? 'n/a'}ms | GPU=${cpu4x.env.gpu?.webglRenderer || 'unknown'}`
    );
    const loafMaxAllowed = BUDGETS.scrollLoafCount4xMax;
    const totalLoafMaxAllowed = BUDGETS.totalLoafCount4xMax;
    console.log(
      `4x CPU: p50=${cpu4x.scrollFrames.p50Ms}ms | p95=${cpu4x.scrollFrames.p95Ms}ms (<=${BUDGETS.p95FrameTime4xMs}) | max=${cpu4x.scrollFrames.maxMs}ms | ` +
      `scrollLoAF=${cpu4x.mainThread.scrollLoafCount} (<=${loafMaxAllowed}) | totalLoAF=${cpu4x.mainThread.loafCount} (<=${totalLoafMaxAllowed}, max ${cpu4x.mainThread.maxLoafMs}ms) | TBT=${cpu4x.mainThread.tbtMs}ms (postLoad=${cpu4x.mainThread.postLoadTbtMs}ms) | CLS=${cpu4x.mainThread.cls}`
    );
    console.log(
      `6x CPU: p50=${cpu6x.scrollFrames.p50Ms}ms | p95=${cpu6x.scrollFrames.p95Ms}ms (<=${BUDGETS.p95FrameTime6xMs}) | max=${cpu6x.scrollFrames.maxMs}ms | ` +
      `scrollLoAF=${cpu6x.mainThread.scrollLoafCount} | totalLoAF=${cpu6x.mainThread.loafCount} (max ${cpu6x.mainThread.maxLoafMs}ms) | TBT=${cpu6x.mainThread.tbtMs}ms | CLS=${cpu6x.mainThread.cls}`
    );
    console.log(
      `JS gz: disk=${diskJs ? diskJs.totalDiskGz : 'remote'} B | mobile-loaded=${cpu4x.resources.loadedJsGz} B | ` +
      `project-ai.jpg=${cpu4x.resources.projectAiJpgLoaded}`
    );
    console.log(
      `4x INP-style: modal=${cpu4x.interactions.openProjectModal.clickToPaintMs}ms (evt ${cpu4x.interactions.openProjectModal.maxEventObserverMs}ms) | ` +
      `door=${cpu4x.interactions.switchProjectDoor.clickToPaintMs}ms (evt ${cpu4x.interactions.switchProjectDoor.maxEventObserverMs}ms) | ` +
      `cmd=${cpu4x.interactions.openCommandPalette.clickToPaintMs}ms (evt ${cpu4x.interactions.openCommandPalette.maxEventObserverMs}ms) | ` +
      `theme=${cpu4x.interactions.toggleTheme.clickToPaintMs}ms (evt ${cpu4x.interactions.toggleTheme.maxEventObserverMs}ms) | ` +
      `lang=${cpu4x.interactions.switchLanguage.navigationLoadMs}ms`
    );

    if (args.check) {
      const failures = [];
      const p95Cap4x = cpu4x.scrollFrames.p50Ms >= 14 ? 18.2 : BUDGETS.p95FrameTime4xMs;
      if (cpu4x.scrollFrames.p95Ms > p95Cap4x) {
        failures.push(`4x p95 frame time ${cpu4x.scrollFrames.p95Ms} ms > ${p95Cap4x} ms`);
      }
      if (cpu6x.scrollFrames.p95Ms > BUDGETS.p95FrameTime6xMs) {
        failures.push(`6x p95 frame time ${cpu6x.scrollFrames.p95Ms} ms > ${BUDGETS.p95FrameTime6xMs} ms`);
      }
      if (cpu4x.mainThread.scrollLoafCount > loafMaxAllowed) {
        failures.push(`4x scroll LoAF count ${cpu4x.mainThread.scrollLoafCount} > ${loafMaxAllowed}`);
      }
      if (cpu4x.mainThread.loafCount > totalLoafMaxAllowed) {
        failures.push(`4x total LoAF count ${cpu4x.mainThread.loafCount} > ${totalLoafMaxAllowed}`);
      }
      if (cpu4x.scrollFrames.idleRafPerSec > BUDGETS.idleRafPerSecMax) {
        failures.push(`Idle rAF/s ${cpu4x.scrollFrames.idleRafPerSec} > ${BUDGETS.idleRafPerSecMax}`);
      }
      if (cpu4x.mainThread.cls >= BUDGETS.clsMax) {
        failures.push(`4x CLS ${cpu4x.mainThread.cls} >= ${BUDGETS.clsMax}`);
      }
      if (cpu4x.mainThread.postLoadTbtMs >= BUDGETS.tbt4xMaxMs) {
        failures.push(`4x post-load scroll TBT ${cpu4x.mainThread.postLoadTbtMs} ms >= ${BUDGETS.tbt4xMaxMs} ms`);
      }
      for (const key of ['openProjectModal', 'switchProjectDoor', 'openCommandPalette', 'toggleTheme']) {
        const item = cpu4x.interactions[key];
        const evtMs = typeof item?.maxEventObserverMs === 'number' ? item.maxEventObserverMs : (item?.clickToPaintMs ?? 0);
        if (evtMs > BUDGETS.interactionMaxMs) {
          failures.push(`4x interaction ${key} EventTiming ${evtMs} ms > ${BUDGETS.interactionMaxMs} ms`);
        }
      }
      if (cpu4x.resources.projectAiJpgLoaded) {
        failures.push('Fallback project-ai.jpg was loaded on modern Chrome');
      }
      if (failures.length > 0) {
        throw new Error(`Performance budget failures:\n- ${failures.join('\n- ')}`);
      }
      console.log('SCROLL & MOBILE BUDGETS PASSED!');
    }
  } finally {
    await browser.close();
    if (serverInfo) serverInfo.srv.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
