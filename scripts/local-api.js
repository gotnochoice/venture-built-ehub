// Runs the eHub API on your machine without the Vercel CLI.
//
//   node scripts/local-api.js          (or: npm run api)
//
// It loads .env.local, then answers /api/... with the same handler files Vercel runs,
// giving them the Vercel-style helpers they expect (req.query, req.body, res.status().json()).
// It also serves frontend/ so the current member app can be compared side by side.
// For local development only: never point it at the live database.

const http = require('http');
const fs = require('fs');
const path = require('path');
const { parse } = require('url');

const ROOT = path.join(__dirname, '..');

// .env.local -> process.env (values already set in the shell win)
const envFile = path.join(ROOT, '.env.local');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
if (!process.env.DATABASE_URL || !process.env.JWT_SECRET) {
  console.error('Set DATABASE_URL and JWT_SECRET in .env.local first (see docs/LOCAL_SETUP.md).');
  process.exit(1);
}

// API_PORT locally; PORT is what hosts such as Afribase set.
const PORT = Number(process.env.API_PORT || process.env.PORT || 3010);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp' };

/** Map /api/... to a handler file the way Vercel's file routing does. */
function resolveHandler(pathname) {
  const rel = pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');
  if (rel === 'v1' || rel.startsWith('v1/')) return path.join(ROOT, 'api/v1/[...route].js');
  for (const f of [`api/${rel}.js`, `api/${rel}/index.js`]) {
    const full = path.join(ROOT, f);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve(undefined);
      if ((req.headers['content-type'] || '').includes('application/json')) {
        try { return resolve(JSON.parse(raw)); } catch { return resolve(raw); }
      }
      resolve(raw);
    });
  });
}

function vercelify(res) {
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (data) => { if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); return res; };
  res.send = (data) => { if (typeof data === 'object' && !Buffer.isBuffer(data)) return res.json(data); res.end(data); return res; };
  return res;
}

function serveStatic(pathname, res) {
  let file = path.join(ROOT, 'frontend', decodeURIComponent(pathname));
  if (!file.startsWith(path.join(ROOT, 'frontend'))) { res.statusCode = 403; return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) file = path.join(ROOT, 'frontend', pathname.startsWith('/admin') ? 'admin/index.html' : 'index.html');
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
}

http.createServer(async (req, res) => {
  const url = parse(req.url, true);
  vercelify(res);
  if (!url.pathname.startsWith('/api')) return serveStatic(url.pathname, res);

  const file = resolveHandler(url.pathname);
  if (!file) return res.status(404).json({ error: `No API route for ${url.pathname}` });
  try {
    req.query = { ...url.query };
    req.body = await readBody(req);
    const handler = require(file);
    await (handler.default || handler)(req, res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.status(500).json({ error: 'Local API crashed: ' + e.message });
  }
}).listen(PORT, () => console.log(`eHub API on http://localhost:${PORT}/api  (member app on http://localhost:${PORT}/)`));
