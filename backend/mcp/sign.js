// Tiny signed tokens for the connector (authorisation codes, access tokens, refresh tokens, client ids).
// They are signed with a key DERIVED from JWT_SECRET, so a connector token can never be used as a normal
// hub login token, and a hub login token can never be used as a connector token.
const crypto = require('crypto');

function key() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set');
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update('venture-built-hub-mcp-v1').digest();
}
const mac = (data) => crypto.createHmac('sha256', key()).update(data).digest('base64url');

function sign(payload, ttlSeconds) {
  const body = { ...payload, iat: Math.floor(Date.now() / 1000) };
  if (ttlSeconds) body.exp = body.iat + ttlSeconds;
  const b = Buffer.from(JSON.stringify(body)).toString('base64url');
  return `${b}.${mac(b)}`;
}

// Returns the payload if the signature is good, the type matches and it has not expired; otherwise null.
function open(token, type) {
  try {
    if (typeof token !== 'string' || token.length > 4000) return null;
    const [b, s] = token.split('.');
    if (!b || !s) return null;
    const want = Buffer.from(mac(b)), got = Buffer.from(s);
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
    const p = JSON.parse(Buffer.from(b, 'base64url').toString('utf8'));
    if (type && p.t !== type) return null;
    if (p.exp && p.exp < Math.floor(Date.now() / 1000)) return null;
    // Anything issued before MCP_REVOKE_BEFORE (an ISO date you set) stops working: a "sign everyone out" switch.
    const cut = process.env.MCP_REVOKE_BEFORE ? Date.parse(process.env.MCP_REVOKE_BEFORE) : 0;
    if (cut && p.iat * 1000 < cut) return null;
    return p;
  } catch (e) { return null; }
}

module.exports = { sign, open };
