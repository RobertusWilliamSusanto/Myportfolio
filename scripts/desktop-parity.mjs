/**
 * Desktop Visual Parity Check (`node scripts/desktop-parity.mjs`)
 *
 * Compares desktop `full`-tier screenshots (1280x900 & 1440x900, fold + full-page)
 * against `screenshots/before/desktop-{1280,1440}-{fold,full}.png` using built-in
 * Node `zlib` PNG decoding (zero external image-diff dependencies).
 *
 * Flags:
 *   --update-baseline   Overwrite `screenshots/before/*.png` with current captures.
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { createRequire } from 'module';

const req = createRequire(path.join(process.cwd(), 'package.json'));
const puppeteer = req('puppeteer-core');

const DEFAULT_CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CHROME_PATH = process.env.CHROME_PATH || DEFAULT_CHROME_PATH;
const MAX_DIFF_PERCENT = 0.01;
const CHANNEL_TOLERANCE = 2; // ignore +/- 2/255 GPU antialiasing variance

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

function decodePng(buffer) {
  const sig = buffer.subarray(0, 8);
  if (Buffer.compare(sig, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) !== 0) {
    throw new Error('Invalid PNG signature');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];

  while (offset < buffer.length) {
    const len = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }

  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const pixels = Buffer.alloc(height * stride);

  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    if (pa <= pb && pa <= pc) return a;
    if (pb <= pc) return b;
    return c;
  };

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const rowStart = y * (stride + 1) + 1;
    const outRow = y * stride;
    const prevRow = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const val = raw[rowStart + x];
      const a = x >= bpp ? pixels[outRow + x - bpp] : 0;
      const b = y > 0 ? pixels[prevRow + x] : 0;
      const c = x >= bpp && y > 0 ? pixels[prevRow + x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paeth(a, b, c)) & 0xff;
      pixels[outRow + x] = recon;
    }
  }

  return { width, height, bpp, pixels };
}

function diffPngBuffers(beforeBuf, afterBuf, maxRows = Infinity) {
  const a = decodePng(beforeBuf);
  const b = decodePng(afterBuf);
  if (a.width !== b.width || a.bpp !== b.bpp || (maxRows === Infinity && a.height !== b.height)) {
    return {
      dimensionMismatch: true,
      beforeSize: `${a.width}x${a.height}`,
      afterSize: `${b.width}x${b.height}`,
      diffPixels: a.width * a.height,
      totalPixels: a.width * a.height,
      diffPercent: 100
    };
  }
  const rows = Math.min(a.height, b.height, maxRows);
  const totalPixels = a.width * rows;
  let diffPixels = 0;
  for (let p = 0; p < totalPixels; p++) {
    const idx = p * a.bpp;
    for (let c = 0; c < a.bpp; c++) {
      if (Math.abs(a.pixels[idx + c] - b.pixels[idx + c]) > CHANNEL_TOLERANCE) {
        diffPixels += 1;
        break;
      }
    }
  }
  return {
    dimensionMismatch: false,
    beforeSize: `${a.width}x${a.height}`,
    afterSize: `${b.width}x${rows}`,
    diffPixels,
    totalPixels,
    diffPercent: Number(((diffPixels / totalPixels) * 100).toFixed(4))
  };
}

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
      resolve({ srv, port: typeof addr === 'object' && addr ? addr.port : 4197 });
    });
  });
}

async function freezeInfiniteAnimations(page) {
  await page.evaluate(async () => {
    for (const anim of document.getAnimations()) {
      const iter = anim.effect?.getComputedTiming?.().iterations ?? anim.effect?.getTiming?.().iterations;
      if (iter === Infinity) {
        anim.pause();
        anim.currentTime = 0;
      }
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

async function main() {
  const updateBaseline = process.argv.includes('--update-baseline');
  const queryIdx = process.argv.indexOf('--query');
  const pageQuery = queryIdx !== -1 && process.argv[queryIdx + 1] ? process.argv[queryIdx + 1] : '';
  const baseIdx = process.argv.indexOf('--baseline');
  const beforeDir = path.resolve(baseIdx !== -1 && process.argv[baseIdx + 1] ? process.argv[baseIdx + 1] : 'screenshots/before');
  const { srv, port } = await startDistServer();
  const url = `http://127.0.0.1:${port}/${pageQuery}`;

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    if (updateBaseline) fs.mkdirSync(beforeDir, { recursive: true });

    let failed = false;
    console.log('=== RUNNING DESKTOP VISUAL PARITY CHECK ===');

    for (const width of [1280, 1440]) {
      await page.setViewport({ width, height: 900, deviceScaleFactor: 1 });
      await page.goto(url, { waitUntil: 'networkidle0' });
      await new Promise((r) => setTimeout(r, 900));
      await freezeInfiniteAnimations(page);

      for (const variant of [
        { name: `desktop-${width}-fold.png`, fullPage: false, maxRows: Infinity },
        { name: `desktop-${width}-full.png`, fullPage: true, maxRows: Infinity }
      ]) {
        const afterBuf = Buffer.from(await page.screenshot({ fullPage: variant.fullPage }));
        const baselinePath = path.join(beforeDir, variant.name);

        if (updateBaseline) {
          fs.writeFileSync(baselinePath, afterBuf);
          console.log(`Updated baseline: ${variant.name}`);
          continue;
        }

        if (!fs.existsSync(baselinePath)) {
          throw new Error(`Missing baseline screenshot: ${baselinePath}`);
        }
        const beforeBuf = fs.readFileSync(baselinePath);
        const res = diffPngBuffers(beforeBuf, afterBuf, variant.maxRows);
        const pass = !res.dimensionMismatch && res.diffPercent <= MAX_DIFF_PERCENT;
        if (!pass) failed = true;
        console.log(
          `${variant.name}${variant.maxRows < Infinity ? ' (<main>)' : ''}: ${res.afterSize} | diff=${res.diffPercent}% (${pass ? 'PASS' : 'FAIL > ' + MAX_DIFF_PERCENT + '%'})`
        );
      }
    }

    await page.close();
    if (failed) {
      throw new Error(`Desktop visual parity exceeded ${MAX_DIFF_PERCENT}% diff threshold`);
    }
    console.log('ALL DESKTOP PARITY CHECKS PASSED!');
  } finally {
    await browser.close();
    srv.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
