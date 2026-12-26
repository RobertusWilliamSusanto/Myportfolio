import fs from 'fs';
import path from 'path';
import assert from 'assert/strict';
import { spawn } from 'child_process';
import { createRequire } from 'module';
import { extractInlineScriptHashes } from '../scripts/update-csp.mjs';
import { startHeaderServer } from '../scripts/serve-dist-with-headers.mjs';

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

function collectHtmlFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectHtmlFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.html')) out.push(full);
  }
  return out.sort();
}

async function main() {
  console.log('=== RUNNING CSP & SECURITY HEADER VERIFICATION ===');

  const vercelJson = JSON.parse(fs.readFileSync(path.resolve('vercel.json'), 'utf8'));
  const catchAll = vercelJson.headers?.find((h) => h.source === '/(.*)');
  assert.ok(catchAll, 'Missing "/(.*)" header rule in vercel.json');

  const headerMap = new Map((catchAll.headers || []).map((h) => [h.key.toLowerCase(), h.value]));
  assert.equal(headerMap.has('x-xss-protection'), false, 'Deprecated X-XSS-Protection must be removed');
  assert.ok(headerMap.has('permissions-policy'), 'Permissions-Policy header missing');
  const csp = headerMap.get('content-security-policy');
  assert.ok(csp, 'Content-Security-Policy header missing');

  // 1. Verify exact 1:1 inline script hash parity (no missing or stale hashes)
  const expectedHashes = new Set(extractInlineScriptHashes(path.resolve('dist')));
  const scriptSrcMatch = csp.match(/script-src\s+([^;]+)/i);
  assert.ok(scriptSrcMatch, 'script-src directive missing in CSP');
  const cspHashes = new Set([...scriptSrcMatch[1].matchAll(/'sha256-[^']+'/g)].map((m) => m[0]));

  for (const h of expectedHashes) {
    assert.ok(cspHashes.has(h), `Inline script hash in dist/ is missing from vercel.json CSP: ${h}`);
  }
  for (const h of cspHashes) {
    assert.ok(expectedHashes.has(h), `Stale sha256 hash in vercel.json CSP no longer exists in dist/: ${h}`);
  }
  console.log(`  ✓ CSP script-src hash parity verified (${expectedHashes.size} hashes, 0 missing, 0 stale)`);

  // 2. Verify zero inline on*= event handler attributes across dist/**/*.html
  for (const file of collectHtmlFiles(path.resolve('dist'))) {
    const html = fs.readFileSync(file, 'utf8');
    const bad = html.match(/\son[a-z]+=/gi) || [];
    assert.equal(bad.length, 0, `Found inline event handler(s) in ${file}: ${bad.join(', ')}`);
  }
  console.log('  ✓ Zero inline on*= attributes across dist/**/*.html');

  // 3. Serve dist with real vercel.json headers and verify interactive flows under Chromium
  const { srv, url } = await startHeaderServer({ port: 0 });
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--blink-settings=primaryPointerType=4,primaryHoverType=2']
  });

  try {
    for (const vp of [
      { name: '390', width: 390, height: 844, isMobile: true, hasTouch: true, dpr: 3 },
      { name: '1280', width: 1280, height: 900, isMobile: false, hasTouch: false, dpr: 1 }
    ]) {
      for (const locale of ['/', '/en']) {
        const page = await browser.newPage();
        const violations = [];
        const consoleErrors = [];

        await page.exposeFunction('__recordCspViolation', (v) => violations.push(v));
        await page.evaluateOnNewDocument(() => {
          document.addEventListener('securitypolicyviolation', (e) => {
            window.__recordCspViolation?.({
              directive: e.violatedDirective,
              blockedURI: e.blockedURI,
              sample: e.sample || ''
            });
          });
        });

        page.on('console', (m) => {
          if (m.type() === 'error') consoleErrors.push(m.text());
        });
        page.on('pageerror', (e) => consoleErrors.push(e.message));

        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
        await page.setViewport({
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.dpr,
          isMobile: vp.isMobile,
          hasTouch: vp.hasTouch
        });

        let step = 'goto';
        try {
          await page.goto(`${url}${locale}`, { waitUntil: 'networkidle0' });
          step = 'hydrate-init';
          await page.waitForFunction(() => {
            const modalIsland = document.querySelector('#project-dialog-title, dialog.project-dialog')?.closest('astro-island');
            return Boolean(window.__motion && window.__smoothScroll && modalIsland && !modalIsland.hasAttribute('ssr'));
          }, { timeout: 10000 });

          // Switch architectural doors (#door-desktop -> #door-web)
          step = 'doors-scroll';
          await page.evaluate(() => document.getElementById('projects')?.scrollIntoView({ behavior: 'instant' }));
          await page.waitForFunction(() => Boolean(window.__projectDoors), { timeout: 10000 });
          step = 'doors-click';
          const desktopDoor = await page.$('#door-desktop');
          if (desktopDoor) {
            await desktopDoor.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
            await desktopDoor.click();
            await page.waitForFunction(() => document.documentElement.getAttribute('data-active-room') === 'desktop', { timeout: 4000 });
          }

          // Open & close ProjectModal from active room
          step = 'project-modal';
          const projectTrigger = await page.$('#room-desktop [data-project-trigger]');
          assert.ok(projectTrigger, `[${vp.name} ${locale}] #projects [data-project-trigger] missing`);
          await projectTrigger.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          await projectTrigger.click();
          await page.waitForSelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)', { timeout: 6000 });
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.querySelector('dialog.project-dialog[open]:not(#cmd-palette-dialog)'), { timeout: 5000 });

          // Open & close Command Palette (hidden in mobile top bar, triggered via Ctrl+K on <1024px)
          step = 'cmd-palette';
          if (vp.width >= 1024) {
            await page.click('#cmd-palette-open');
          } else {
            const cmdDisplay = await page.$eval('#cmd-palette-open', (el) => getComputedStyle(el).display);
            assert.equal(cmdDisplay, 'none', `[${vp.name} ${locale}] Expected #cmd-palette-open hidden on mobile`);
            await page.keyboard.down('Control');
            await page.keyboard.press('KeyK');
            await page.keyboard.up('Control');
          }
          await page.waitForSelector('#cmd-palette-dialog[open]', { timeout: 6000 });
          await page.keyboard.press('Escape');
          await page.waitForFunction(() => !document.getElementById('cmd-palette-dialog')?.hasAttribute('open'), { timeout: 5000 });

          // Toggle theme
          step = 'theme-toggle';
          await page.click('.theme-toggle-btn');
          await new Promise((r) => setTimeout(r, 100));

          // Toggle Footer motion switch twice (back to normal)
          step = 'motion-switch';
          const motionSwitch = await page.$('#motion-reduce-switch');
          assert.ok(motionSwitch, `[${vp.name} ${locale}] #motion-reduce-switch missing`);
          await motionSwitch.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          await motionSwitch.click();
          await new Promise((r) => setTimeout(r, 80));
          await motionSwitch.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          await motionSwitch.click();

          // Copy email
          step = 'copy-email';
          const copyBtn = await page.$('button[data-action="copy-email"]');
          assert.ok(copyBtn, `[${vp.name} ${locale}] copy-email button missing`);
          await copyBtn.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          await copyBtn.click();
          await page.waitForFunction(
            () => Boolean(document.getElementById('clipboard-live')?.textContent?.includes('robertuswilliamsusanto@gmail.com')),
            { timeout: 5000 }
          );

          // Language switch navigation preserves zero CSP violations on destination
          step = 'lang-switch';
          const langLink = await page.$('header [data-action="lang-switch"]');
          if (langLink) {
            await Promise.all([
              page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 8000 }).catch(() => {}),
              langLink.click()
            ]);
          }
        } catch (err) {
          throw new Error(
            `[${vp.name} ${locale} @ ${step}] ${err instanceof Error ? err.message : String(err)} | violations=${JSON.stringify(violations)} | consoleErrors=${JSON.stringify(consoleErrors)}`,
            { cause: err }
          );
        }

        assert.equal(violations.length, 0, `[${vp.name} ${locale}] CSP violation(s): ${JSON.stringify(violations)}`);
        assert.equal(consoleErrors.length, 0, `[${vp.name} ${locale}] Console/page error(s): ${JSON.stringify(consoleErrors)}`);
        await page.close();
        console.log(`  ✓ [${vp.name} ${locale}] 0 CSP violations, 0 console/page errors across all interactive flows`);
      }
    }

    // 4. Also run full functional suite under live CSP headers (async spawn so parent server event loop stays responsive)
    await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [path.resolve('tests/test-functional.mjs'), '--url', url], {
        stdio: 'inherit',
        env: { ...process.env, CHROME_PATH }
      });
      child.on('exit', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`test-functional --url exited with code ${code}`));
      });
      child.on('error', reject);
    });
    console.log('ALL CSP & SECURITY HEADER VERIFICATION CHECKS PASSED!');
  } finally {
    await browser.close();
    srv.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
