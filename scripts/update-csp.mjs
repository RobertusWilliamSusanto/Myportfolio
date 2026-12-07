import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

function collectHtmlFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectHtmlFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.html')) out.push(full);
  }
  return out.sort();
}

export function extractInlineScriptHashes(distDir = path.resolve('dist')) {
  const hashes = new Set();
  for (const file of collectHtmlFiles(distDir)) {
    const html = fs.readFileSync(file, 'utf8');
    for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)) {
      const attrs = m[1] || '';
      const body = m[2] || '';
      if (/\bsrc\s*=/i.test(attrs)) continue;
      if (/type\s*=\s*["']application\/(?:ld\+)?json["']/i.test(attrs)) continue;
      if (!body.trim()) continue;
      const digest = crypto.createHash('sha256').update(body, 'utf8').digest('base64');
      hashes.add(`'sha256-${digest}'`);
    }
  }
  return [...hashes].sort();
}

export function buildCspPolicy(hashes) {
  const scriptSrc = ["'self'", ...hashes].join(' ');
  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
    "form-action 'self'"
  ].join('; ');
}

function main() {
  const distDir = path.resolve('dist');
  if (!fs.existsSync(distDir)) {
    throw new Error('dist/ missing — run `npm run build` before `npm run csp:update`.');
  }

  const hashes = extractInlineScriptHashes(distDir);
  if (hashes.length === 0) {
    throw new Error('No inline executable <script> tags found in dist/.');
  }
  const policy = buildCspPolicy(hashes);

  const vercelPath = path.resolve('vercel.json');
  const raw = fs.readFileSync(vercelPath, 'utf8');
  const parsed = JSON.parse(raw);
  const catchAll = parsed.headers?.find((h) => h.source === '/(.*)');
  const existingCsp = catchAll?.headers?.find((h) => h.key.toLowerCase() === 'content-security-policy');

  let updatedRaw;
  if (existingCsp) {
    updatedRaw = raw.replace(
      /("key"\s*:\s*"Content-Security-Policy"\s*,\s*"value"\s*:\s*)"([^"]*)"/,
      `$1${JSON.stringify(policy)}`
    );
  } else {
    throw new Error('Expected Content-Security-Policy entry under source "/(.*)" in vercel.json');
  }

  fs.writeFileSync(vercelPath, updatedRaw, 'utf8');
  console.log(`Updated vercel.json CSP with ${hashes.length} inline script hash(es):`);
  for (const h of hashes) console.log(`  ${h}`);
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirect) {
  main();
}
