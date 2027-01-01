// Serves dist/ with the headers of netlify.toml, to preview and test what Netlify will send.
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, 'dist');
const port = Number(process.env.PORT || 4300);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };

const rules = [];
for (const line of readFileSync(join(root, 'netlify.toml'), 'utf8').split('\n')) {
  const [, key, value] = line.match(/^\s*([\w-]+)\s*=\s*"(.*)"\s*$/) ?? [];
  if (line.startsWith('[[headers]]')) rules.push({ headers: {} });
  else if (key === 'for') rules.at(-1).prefix = value.replace('*', '');
  else if (key && rules.length) rules.at(-1).headers[key] = value;
}

function find(pathname) {
  const file = normalize(join(dist, pathname));
  if (file !== dist && !file.startsWith(dist + sep)) return null;
  const stat = statSync(file, { throwIfNoEntry: false });
  if (stat?.isDirectory()) return statSync(join(file, 'index.html'), { throwIfNoEntry: false }) ? join(file, 'index.html') : null;
  return stat ? file : null;
}

createServer((req, res) => {
  let pathname = '/';
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch { /* badly encoded address: treated as unknown below */ pathname = '/?'; }
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
  const file = pathname.includes('\0') ? null : find(pathname);
  const shown = file ?? join(dist, '404.html');
  const size = statSync(shown).size;
  for (const r of rules) if (pathname.startsWith(r.prefix)) for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
  res.setHeader('Content-Type', types[extname(shown)] ?? 'application/octet-stream');
  const range = file && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  const start = range ? Number(range[1]) : 0;
  const end = range?.[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start > end) return res.writeHead(416).end();
  res.writeHead(file ? (range ? 206 : 200) : 404, { 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', ...(range && { 'Content-Range': `bytes ${start}-${end}/${size}` }) });
  if (req.method === 'HEAD') return res.end();
  createReadStream(shown, { start, end }).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
