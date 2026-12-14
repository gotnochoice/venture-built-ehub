// Checks a "Sign in with Google" ID token on our server (never trust the browser's word for who someone is).
// Uses Google's published public keys and the jsonwebtoken package that is already installed: no new dependency.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
let CACHE = { at: 0, keys: {} };

async function keyFor(kid) {
  if (!CACHE.keys[kid] || Date.now() - CACHE.at > 60 * 60 * 1000) {
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(CERTS_URL, { signal: ctl.signal });
      if (!r.ok) throw new Error('certs ' + r.status);
      const { keys } = await r.json();
      const next = {};
      for (const k of keys || []) next[k.kid] = crypto.createPublicKey({ key: k, format: 'jwk' }).export({ type: 'spki', format: 'pem' });
      CACHE = { at: Date.now(), keys: next };
    } finally { clearTimeout(timer); }
  }
  return CACHE.keys[kid] || null;
}

// -> { email, emailVerified, firstName, lastName, sub } or null when the token is not valid for this hub.
async function verifyGoogleIdToken(idToken, clientId) {
  try {
    if (!clientId || typeof idToken !== 'string' || idToken.length > 4000) return null;
    const decoded = jwt.decode(idToken, { complete: true });
    if (!decoded || !decoded.header || decoded.header.alg !== 'RS256' || !decoded.header.kid) return null;
    const pem = await keyFor(decoded.header.kid);
    if (!pem) return null;
    const p = jwt.verify(idToken, pem, { algorithms: ['RS256'], audience: clientId, issuer: ['https://accounts.google.com', 'accounts.google.com'] });
    if (!p.email) return null;
    return { email: String(p.email).trim().toLowerCase(), emailVerified: p.email_verified === true || p.email_verified === 'true', firstName: String(p.given_name || '').slice(0, 100), lastName: String(p.family_name || '').slice(0, 100), sub: p.sub };
  } catch (e) { return null; }
}

module.exports = { verifyGoogleIdToken };
