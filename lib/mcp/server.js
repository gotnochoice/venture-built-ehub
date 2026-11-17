// Venture Built Hub connector: a remote MCP server (so Claude can use it as a connector) with its own sign-in.
// One serverless function handles everything; vercel.json routes /mcp, /oauth/* and /.well-known/* here.
//
// Switched OFF until you set MCP_ENABLED=true. Only hub admins can connect, and only for READ-ONLY tools.
const crypto = require('crypto');
const { getPool } = require('../db');
const { verifyPassword } = require('../auth');
const rl = require('../ratelimit');
const { sign, open } = require('./sign');
const { TOOLS } = require('./tools');

const ACCESS_TTL = 60 * 60;            // 1 hour
const REFRESH_TTL = 30 * 24 * 3600;    // 30 days
const CODE_TTL = 5 * 60;               // 5 minutes
const LIMITS = { perEmail: 5, perIp: 20, windowMinutes: 15, onlyFailed: true };
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const ADMIN_ROLES = ['super_admin', 'chapter_admin'];

const enabled = () => String(process.env.MCP_ENABLED || '').toLowerCase() === 'true';
const origin = (req) => {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/+$/, '');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return `https://${host}`;
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (res, status, body, headers = {}) => { Object.entries(headers).forEach(([k, v]) => res.setHeader(k, v)); res.status(status).setHeader('Content-Type', 'application/json'); res.send ? res.send(JSON.stringify(body)) : res.json(body); };

// Where Claude is allowed to send people back to after they sign in.
function redirectAllowed(uri) {
  try {
    const u = new URL(uri);
    if (u.protocol === 'https:' && ['claude.ai', 'claude.com', 'www.claude.ai'].includes(u.hostname) && /^\/api\/mcp\/auth_callback\/?$/.test(u.pathname)) return true;
    if (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) return true;   // Claude Code on a laptop
    return (process.env.MCP_EXTRA_REDIRECTS || '').split(',').map(s => s.trim()).filter(Boolean).includes(uri);
  } catch (e) { return false; }
}

// ---------- discovery ----------
function protectedResource(req, res) {
  const o = origin(req);
  json(res, 200, { resource: `${o}/mcp`, authorization_servers: [o], bearer_methods_supported: ['header'], scopes_supported: ['hub:read'], resource_name: 'Venture Built Hub (read-only)' });
}
function authServerMeta(req, res) {
  const o = origin(req);
  json(res, 200, {
    issuer: o, authorization_endpoint: `${o}/oauth/authorize`, token_endpoint: `${o}/oauth/token`, registration_endpoint: `${o}/oauth/register`,
    response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['hub:read'],
  });
}

// ---------- dynamic client registration (stateless: the client id carries its own allowed redirects) ----------
function register(req, res) {
  const b = req.body || {};
  const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.filter(u => typeof u === 'string').slice(0, 5) : [];
  if (!uris.length || !uris.every(redirectAllowed)) return json(res, 400, { error: 'invalid_redirect_uri', error_description: 'That redirect address is not allowed.' });
  const client_id = sign({ t: 'client', r: uris });   // no expiry: it only says which addresses are allowed
  json(res, 201, { client_id, client_name: String(b.client_name || 'Claude').slice(0, 80), redirect_uris: uris, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' });
}

// ---------- sign-in page ----------
const PAGE_CSS = `body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#04140E;color:#fff;font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;padding:20px}
.c{width:100%;max-width:420px;background:#08201a;border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:26px 22px}
h1{font-size:24px;margin:0 0 6px}p{color:rgba(255,255,255,.75);margin:0 0 16px}.s{font-size:14px}
label{display:block;font-weight:600;font-size:14px;margin:14px 0 6px}
input[type=email],input[type=password]{width:100%;box-sizing:border-box;padding:12px 14px;font-size:16px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.35);color:#fff}
button{margin-top:18px;width:100%;min-height:48px;border:0;border-radius:999px;background:#3EBD79;color:#04140E;font:700 16px system-ui;cursor:pointer}
.e{background:rgba(248,113,113,.14);color:#FCA5A5;border-radius:10px;padding:10px 12px;margin-bottom:12px;font-size:14px}
ul{margin:0 0 6px;padding-left:20px;color:rgba(255,255,255,.8)}a{color:#3EBD79}`;
function page(res, status, title, inner) {
  res.status(status);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>${PAGE_CSS}</style></head><body><div class="c">${inner}</div></body></html>`;
  res.send ? res.send(html) : res.end(html);
}

const PARAMS = ['client_id', 'redirect_uri', 'response_type', 'state', 'code_challenge', 'code_challenge_method', 'scope', 'resource'];
function checkAuthorizeParams(p) {
  const client = open(p.client_id, 'client');
  if (!client) return 'This connection request is not valid. Please start again from Claude.';
  if (!redirectAllowed(p.redirect_uri) || !client.r.includes(p.redirect_uri)) return 'This connection request is not valid (redirect). Please start again from Claude.';
  if (p.response_type !== 'code') return 'Unsupported request type.';
  if (!p.code_challenge || p.code_challenge_method !== 'S256') return 'The request must use PKCE (S256).';
  if (String(p.state || '').length > 1000) return 'State too long.';
  return null;
}
function form(p, error) {
  return `<h1>Connect Claude to Venture Built Hub</h1>
<p>Sign in with your hub <b>admin</b> account to let Claude read hub numbers for you.</p>
<ul><li>Read-only: Claude can look, never change anything.</li><li>No emails, private messages or journal entries.</li><li>You can disconnect any time in Claude's settings.</li></ul>
${error ? `<div class="e" role="alert">${esc(error)}</div>` : ''}
<form method="post" action="/oauth/authorize">
${PARAMS.map(k => `<input type="hidden" name="${k}" value="${esc(p[k] || '')}">`).join('')}
<label for="email">Hub email</label><input id="email" name="email" type="email" autocomplete="username" required>
<label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" required>
<button type="submit">Sign in and allow</button></form>`;
}

async function authorize(req, res) {
  if (!enabled()) return page(res, 503, 'Not switched on', '<h1>Not switched on</h1><p>The Claude connector has not been switched on for this hub yet.</p>');
  const src = req.method === 'POST' ? (req.body || {}) : (req.query || {});
  const p = {}; PARAMS.forEach(k => { p[k] = typeof src[k] === 'string' ? src[k].slice(0, 2000) : ''; });
  const bad = checkAuthorizeParams(p);
  if (bad) return page(res, 400, 'Cannot connect', `<h1>Cannot connect</h1><p>${esc(bad)}</p>`);
  if (req.method !== 'POST') return page(res, 200, 'Connect Claude', form(p));

  const pool = getPool();
  const email = String(src.email || '').trim().toLowerCase(), password = String(src.password || '');
  const who = { emailKey: email, ip: rl.clientIp(req) };
  if (!email || !password || email.length > 254 || password.length > 200) return page(res, 400, 'Connect Claude', form(p, 'Enter your email and password.'));
  if (await rl.isLimited(pool, 'login', who, LIMITS)) return page(res, 429, 'Connect Claude', form(p, 'Too many attempts. Please wait 15 minutes and try again.'));
  const u = (await pool.query('SELECT id, password_hash, role FROM users WHERE lower(email) = $1 LIMIT 1', [email])).rows[0];
  if (!u || !(await verifyPassword(password, u.password_hash))) {
    await rl.record(pool, 'login', who, false);
    return page(res, 401, 'Connect Claude', form(p, 'That email or password is not right.'));
  }
  await rl.clearFailures(pool, 'login', who.emailKey);
  if (!ADMIN_ROLES.includes(u.role)) return page(res, 403, 'Connect Claude', form(p, 'Only hub admins can connect Claude to the hub.'));
  try { const s = await pool.query('SELECT suspended_at FROM users WHERE id = $1', [u.id]); if (s.rows[0] && s.rows[0].suspended_at) return page(res, 403, 'Connect Claude', form(p, 'This account is suspended.')); } catch (e) {}

  const code = sign({ t: 'code', uid: u.id, cid: p.client_id, ru: p.redirect_uri, cc: p.code_challenge, n: crypto.randomBytes(8).toString('hex') }, CODE_TTL);
  const back = new URL(p.redirect_uri); back.searchParams.set('code', code); if (p.state) back.searchParams.set('state', p.state);
  // A page-level redirect (not a 302 after the form post), so the browser's form-action rule never blocks the trip back to Claude.
  return page(res, 200, 'Connected', `<h1>Connected</h1><p>Returning you to Claude…</p><p class="s"><a id="go" href="${esc(back.toString())}">Tap here if nothing happens.</a></p><script>location.replace(document.getElementById('go').href)</script>`);
}

// ---------- token endpoint ----------
const oauthError = (res, status, error, description) => json(res, status, { error, error_description: description }, { 'Cache-Control': 'no-store', Pragma: 'no-cache' });
function issue(uid, cid) {
  return {
    access_token: sign({ t: 'access', uid, cid }, ACCESS_TTL), token_type: 'Bearer', expires_in: ACCESS_TTL,
    refresh_token: sign({ t: 'refresh', uid, cid }, REFRESH_TTL), scope: 'hub:read',
  };
}
async function stillAdmin(uid) {
  const r = (await getPool().query('SELECT id, email, role, chapter_id FROM users WHERE id = $1', [uid])).rows[0];
  if (!r || !ADMIN_ROLES.includes(r.role)) return null;
  try { const s = await getPool().query('SELECT suspended_at FROM users WHERE id = $1', [uid]); if (s.rows[0] && s.rows[0].suspended_at) return null; } catch (e) {}
  return r;
}
async function token(req, res) {
  if (!enabled()) return oauthError(res, 503, 'temporarily_unavailable', 'The connector is switched off.');
  if (req.method !== 'POST') return oauthError(res, 405, 'invalid_request', 'POST only');
  const b = req.body || {};
  if (b.grant_type === 'authorization_code') {
    const c = open(b.code, 'code');
    if (!c) return oauthError(res, 400, 'invalid_grant', 'That code is invalid or expired.');
    if (c.cid !== b.client_id || c.ru !== b.redirect_uri) return oauthError(res, 400, 'invalid_grant', 'Client or redirect does not match.');
    const want = crypto.createHash('sha256').update(String(b.code_verifier || '')).digest('base64url');
    if (!b.code_verifier || want !== c.cc) return oauthError(res, 400, 'invalid_grant', 'PKCE check failed.');
    if (!(await stillAdmin(c.uid))) return oauthError(res, 400, 'invalid_grant', 'This account can no longer connect.');
    return json(res, 200, issue(c.uid, c.cid), { 'Cache-Control': 'no-store', Pragma: 'no-cache' });
  }
  if (b.grant_type === 'refresh_token') {
    const r = open(b.refresh_token, 'refresh');
    if (!r) return oauthError(res, 400, 'invalid_grant', 'That refresh token is invalid or expired.');
    if (!(await stillAdmin(r.uid))) return oauthError(res, 400, 'invalid_grant', 'This account can no longer connect.');
    return json(res, 200, issue(r.uid, r.cid), { 'Cache-Control': 'no-store', Pragma: 'no-cache' });
  }
  return oauthError(res, 400, 'unsupported_grant_type', 'Unsupported grant type.');
}

// ---------- the MCP endpoint ----------
const rpcOk = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcErr = (id, code, message) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message } });
const INSTRUCTIONS = 'Venture Built Hub: read-only tools for hub admins. Start with list_chapters if you need a chapter id. Numbers and boards only: no emails or private messages are available.';

async function handleRpc(msg, admin) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return rpcErr(msg && msg.id, -32600, 'Invalid request');
  const isNote = msg.id === undefined;
  switch (msg.method) {
    case 'initialize': {
      const want = msg.params && msg.params.protocolVersion;
      return rpcOk(msg.id, { protocolVersion: PROTOCOLS.includes(want) ? want : PROTOCOLS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'venture-built-hub', version: '1.0.0' }, instructions: INSTRUCTIONS });
    }
    case 'ping': return rpcOk(msg.id, {});
    case 'tools/list':
      return rpcOk(msg.id, { tools: TOOLS.map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema, annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } })) });
    case 'tools/call': {
      const p = msg.params || {};
      const tool = TOOLS.find(t => t.name === p.name);
      if (!tool) return rpcErr(msg.id, -32602, `Unknown tool: ${String(p.name).slice(0, 60)}`);
      try {
        const data = await tool.run(admin, (p.arguments && typeof p.arguments === 'object') ? p.arguments : {});
        let text = JSON.stringify(data === undefined ? null : data, null, 1);
        if (text.length > 60000) text = text.slice(0, 60000) + '\n…(shortened)';
        return rpcOk(msg.id, { content: [{ type: 'text', text }] });
      } catch (e) {
        return rpcOk(msg.id, { isError: true, content: [{ type: 'text', text: String((e && e.message) || e).slice(0, 400) }] });
      }
    }
    default:
      if (isNote || msg.method.startsWith('notifications/')) return null;
      return rpcErr(msg.id, -32601, 'Method not found');
  }
}

async function mcp(req, res) {
  const o = origin(req);
  const challenge = { 'WWW-Authenticate': `Bearer resource_metadata="${o}/.well-known/oauth-protected-resource"` };
  if (!enabled()) return json(res, 503, { error: 'The connector is switched off.' });
  if (req.method === 'GET') { res.setHeader('Allow', 'POST'); return json(res, 405, { error: 'Use POST' }); }
  if (req.method === 'DELETE') return json(res, 200, {});
  if (req.method !== 'POST') return json(res, 405, { error: 'Use POST' });
  const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const t = open(bearer, 'access');
  if (!t) return json(res, 401, { error: 'unauthorized' }, challenge);
  const admin = await stillAdmin(t.uid);
  if (!admin) return json(res, 401, { error: 'unauthorized' }, challenge);

  const body = req.body;
  const batch = Array.isArray(body);
  const msgs = (batch ? body : [body]).slice(0, 20);
  const out = [];
  for (const m of msgs) { const r = await handleRpc(m, admin); if (r) out.push(r); }
  if (!out.length) { res.status(202); return res.end(); }
  return json(res, 200, batch ? out : out[0]);
}

async function route(req, res, name) {
  try {
    if (name === 'prm') return protectedResource(req, res);
    if (name === 'asm') return authServerMeta(req, res);
    if (name === 'register') return register(req, res);
    if (name === 'authorize') return await authorize(req, res);
    if (name === 'token') return await token(req, res);
    if (name === 'mcp') return await mcp(req, res);
    return json(res, 404, { error: 'not found' });
  } catch (e) {
    console.error('[mcp]', e);
    return json(res, 500, { error: 'server_error' });
  }
}

module.exports = { route, handleRpc, redirectAllowed };
