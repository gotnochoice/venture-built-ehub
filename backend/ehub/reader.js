// An in-hub reader for articles: fetches a page the team put in the library and keeps only the readable text, so members
// read it without leaving the hub. Only used for links that already exist in the resources library (never for a link a
// visitor types), and only https. If a page cannot be read, the caller falls back to opening it in a new tab.

const CACHE = new Map();            // url -> { at, article }
const TTL_MS = 60 * 60 * 1000;
const MAX_BYTES = 1.5 * 1024 * 1024;

const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[?::1\]?$)/i;

function safeUrl(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    if (u.protocol !== 'https:' && !(process.env.READER_ALLOW_HTTP === '1' && u.protocol === 'http:')) return null;
    if (process.env.READER_ALLOW_LOCAL !== '1' && PRIVATE_HOST.test(u.hostname)) return null;
    return u;
  } catch (e) { return null; }
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ldquo: '"', rdquo: '"', lsquo: "'", rsquo: "'", mdash: '-', ndash: '-', hellip: '...' };
const decode = (s) => s.replace(/&#(\d+);/g, (m, n) => { try { return String.fromCodePoint(Number(n)); } catch (e) { return ''; } })
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch (e) { return ''; } })
  .replace(/&([a-z]+);/gi, (m, n) => (n.toLowerCase() in ENTITIES ? ENTITIES[n.toLowerCase()] : m));

// Plain text blocks from a page: [{ h: true|false, t: 'text' }]. Headings come back flagged so the reader can style them.
function extract(html) {
  let h = String(html || '');
  const title = decode((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [, ''])[1]).replace(/\s+/g, ' ').trim();
  h = h.replace(/<head[\s\S]*?<\/head>/i, '').replace(/<title[\s\S]*?<\/title>/i, '');
  h = h.replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>|<form[\s\S]*?<\/form>|<nav[\s\S]*?<\/nav>|<header[\s\S]*?<\/header>|<footer[\s\S]*?<\/footer>|<aside[\s\S]*?<\/aside>/gi, '');
  const main = h.match(/<article[\s\S]*?<\/article>/i) || h.match(/<main[\s\S]*?<\/main>/i);
  if (main) h = main[0];
  h = h.replace(/<(h[1-6])[^>]*>/gi, '\n\n## ').replace(/<\/(h[1-6])>/gi, '\n\n')
    .replace(/<br\s*\/?>\s*<br\s*\/?>/gi, '\n\n').replace(/<\/(p|div|li|blockquote|tr|table|section|ul|ol|pre)>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '\n- ').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
  const blocks = decode(h).split(/\n\s*\n/).map(b => b.split('\n').map(l => l.replace(/[ \t ]+/g, ' ').trim()).filter(Boolean).join(' ').trim()).filter(Boolean);
  const out = [];
  let chars = 0;
  for (const b of blocks) {
    const heading = b.startsWith('## ');
    const t = heading ? b.slice(3).trim() : b;
    if (!t || (!heading && t.length < 25 && !t.startsWith('- '))) continue;
    out.push({ h: heading, t: t.slice(0, 3000) }); chars += t.length;
    if (out.length >= 150 || chars > 60000) break;
  }
  return { title, blocks: out };
}

async function fetchArticle(rawUrl) {
  const u = safeUrl(rawUrl);
  if (!u) return { error: 'This link cannot be shown here.' };
  const hit = CACHE.get(u.href);
  if (hit && Date.now() - hit.at < TTL_MS) return { article: hit.article };
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(u.href, { signal: ctl.signal, redirect: 'follow', headers: { 'User-Agent': 'VentureBuiltHubReader/1.0', Accept: 'text/html' } });
    if (!r.ok) return { error: 'The page did not load.' };
    if (!/text\/html|application\/xhtml/i.test(r.headers.get('content-type') || '')) return { error: 'This is not a web page we can show here.' };
    const text = await r.text();
    if (text.length > MAX_BYTES) return { error: 'This page is too large to show here.' };
    const { title, blocks } = extract(text);
    if (blocks.length < 3) return { error: 'We could not find readable text on that page.' };
    const article = { title, blocks, source: u.href };
    CACHE.set(u.href, { at: Date.now(), article });
    return { article };
  } catch (e) { return { error: 'The page could not be reached.' }; }
  finally { clearTimeout(timer); }
}

module.exports = { extract, fetchArticle, safeUrl };
