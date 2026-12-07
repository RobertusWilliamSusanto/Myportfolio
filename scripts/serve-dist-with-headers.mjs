import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const MIME = {
  '.html': 'text/html; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=UTF-8',
  '.xml': 'application/xml; charset=UTF-8'
};

function compileVercelRules(vercelJson) {
  return (vercelJson.headers || []).map((rule) => {
    const escaped = rule.source
      .replace(/[.+?^${}()|[\]\\]/g, (m) => (m === '(' || m === ')' || m === '*' ? m : `\\${m}`))
      .replace(/\(\.\*\)/g, '(.*)');
    return {
      regex: new RegExp(`^${escaped}$`),
      headers: rule.headers || []
    };
  });
}

export function startHeaderServer({ port = 0, distDir = 'dist', vercelPath = 'vercel.json' } = {}) {
  const absDist = path.resolve(distDir);
  if (!fs.existsSync(path.join(absDist, 'index.html'))) {
    throw new Error(`Missing built output at ${absDist}`);
  }
  const vercelJson = JSON.parse(fs.readFileSync(path.resolve(vercelPath), 'utf8'));
  const rules = compileVercelRules(vercelJson);

  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const reqPath = decodeURI((req.url || '/').split('?')[0]);

      // Honor cleanUrls: true & trailingSlash: false
      let fsPath = reqPath;
      if (fsPath === '/' || fsPath === '') fsPath = '/index.html';
      else if (fsPath === '/en' || fsPath === '/en/') fsPath = '/en/index.html';
      else if (!path.extname(fsPath)) {
        const htmlCandidate = path.join(absDist, `${fsPath.replace(/^\//, '')}.html`);
        if (fs.existsSync(htmlCandidate) && fs.statSync(htmlCandidate).isFile()) {
          fsPath = `${fsPath}.html`;
        }
      }

      const fullPath = path.join(absDist, fsPath.replace(/^\//, ''));
      if (!fullPath.startsWith(absDist) || !fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
        res.end('Not Found');
        return;
      }

      const outHeaders = {
        'Content-Type': MIME[path.extname(fullPath).toLowerCase()] || 'application/octet-stream'
      };
      for (const rule of rules) {
        if (rule.regex.test(reqPath)) {
          for (const h of rule.headers) {
            outHeaders[h.key] = h.value;
          }
        }
      }

      res.writeHead(200, outHeaders);
      fs.createReadStream(fullPath).pipe(res);
    });

    srv.listen(port, '127.0.0.1', () => {
      const addr = srv.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({ srv, port: boundPort, url: `http://127.0.0.1:${boundPort}` });
    });
  });
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
  const idx = process.argv.indexOf('--port');
  const port = idx !== -1 && process.argv[idx + 1] ? Number(process.argv[idx + 1]) : 4178;
  const { url } = await startHeaderServer({ port });
  console.log(`Serving dist/ with vercel.json headers at ${url}`);
}
