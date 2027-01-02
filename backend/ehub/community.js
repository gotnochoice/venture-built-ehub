// The Venture Built welcome card (WhatsApp community welcome bot, option A).
// Draws the personalised member card server-side: brand lockup, "Welcome to
// Venture Built Club", the member's photo in the rosette, ribbon band, and
// their name on the plate - rasterised to PNG for WhatsApp.
//
//   createWelcomeCard({ name, photoBuffer, photoMime, initials }) -> { svg, png }
//
// Used by the community welcome flow (api/v1/community) and admin previews.
// Fonts come from api/fonts (shipped via vercel.json includeFiles).

const fs = require('fs');
const path = require('path');
const { Resvg } = require('@resvg/resvg-js');

const W = 1080, H = 1440;
const CX = W / 2;
const BRAND_INK = '#014C2A';
const INK = '#0A1F14';
const BAND_DARK = '#015A31';
const BAND_MID = '#0B7A40';
const PETAL_DARK = '#018A4E';
const PETAL_LIGHT = '#27BE7E';

// The real brand lockup, straight from the redesign's brand kit (dark version for the mint card).
const LOCKUP = require('./community-brand-lockup.js');

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Long names shrink instead of overflowing the plate.
function nameFont(size, name) {
  const n = String(name || '');
  const est = 0.62 * size * n.length;                 // rough advance width
  const width = W - 300;
  for (const s of [size, Math.round(size * 0.88), Math.round(size * 0.78), Math.round(size * 0.68)]) {
    if (0.62 * s * n.length <= width) return s;
  }
  return Math.max(34, Math.floor((width / (0.62 * Math.max(1, n.length)))));
}

function ring(cx, cy, petalLength, petalWidth, fill, count, innerR) {
  let out = '';
  for (let i = 0; i < count; i++) {
    const a = (360 / count) * i;
    out += `<rect x="${cx - petalWidth / 2}" y="${cy - innerR - petalLength}" width="${petalWidth}" height="${petalLength}" rx="${petalWidth / 2.6}" fill="${fill}" transform="rotate(${a} ${cx} ${cy})"/>`;
  }
  return out;
}

function confetti(seed) {
  // Deterministic scatter so previews match what WhatsApp got (a fixed seed per member's name).
  let s = 0;
  for (let i = 0; i < String(seed || '').length; i++) s += String(seed).charCodeAt(i) * (i + 3);
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const out = [];
  for (let i = 0; i < 16; i++) {
    const x = 40 + rnd() * (W - 80), y = 60 + rnd() * (H - 120);
    const w = 16 + rnd() * 22, h = 7 + rnd() * 8, rot = rnd() * 360 - 180;
    const c = ['#9FE7C2', '#3FBF87', '#0B7A40', '#D4EFDF'][i % 4];
    out.push(`<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" rx="3" fill="${c}" transform="rotate(${rot.toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})" opacity="${(0.5 + rnd() * 0.4).toFixed(2)}"/>`);
  }
  return out.join('');
}

function photoDataUri(photoBuffer, photoMime) {
  if (!photoBuffer || !photoBuffer.length) return null;
  return `data:${photoMime || 'image/jpeg'};base64,${Buffer.from(photoBuffer).toString('base64')}`;
}

function buildSvg({ name, photo, initials }) {
  const safeName = esc((name || '').trim()) || 'New member';
  const size = nameFont(64, safeName);
  // Petals: two rings around the photo, then the white ring and the ribbon band passing behind.
  const petalOuter = ring(CX, 770, 96, 54, PETAL_DARK, 10, 168);
  const petalInner = ring(CX, 770, 86, 46, PETAL_LIGHT, 14, 152);
  const photoBit = photo ? `<image x="${CX - 178}" y="${770 - 178}" width="356" height="356" preserveAspectRatio="xMidYMid slice" clip-path="url(#photoClip)" href="${photo}"/>` : `<circle cx="${CX}" cy="770" r="168" fill="${PETAL_LIGHT}"/><text x="${CX}" y="800" text-anchor="middle" font-family="Inter Tight Bold" font-size="86" fill="#fff">${esc(initials || 'VB')}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <clipPath id="photoClip"><circle cx="${CX}" cy="770" r="168"/></clipPath>
    <linearGradient id="band" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${BAND_MID}"/><stop offset="0.45" stop-color="${BAND_DARK}"/><stop offset="1" stop-color="${BAND_DARK}"/>
    </linearGradient>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#EAF6EF"/><stop offset="1" stop-color="#DFF1E6"/>
    </linearGradient>
  </defs>

  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <rect y="700" width="${W}" height="160" fill="#DDEFE4"/>
  ${confetti((name || '') + (initials || ''))}

  <!-- brand lockup, then the site -->
  <g transform="translate(64,64) scale(0.062)">${LOCKUP}</g>
  <text x="${W - 64}" y="${64 + 40}" text-anchor="end" font-family="Inter Tight Medium" font-size="26" fill="rgb(10 31 20 / .45)">www.venturebuiltclub.com</text>

  <!-- headline -->
  <text x="${CX}" y="240" text-anchor="middle" font-family="Inter Tight Medium" font-size="52" fill="${BRAND_INK}">Welcome to</text>
  <text x="${CX}" y="330" text-anchor="middle" font-family="Inter Tight Bold" font-size="84" fill="${BRAND_INK}">Venture Built Club</text>

  <!-- ribbon band behind the rosette -->
  <rect x="0" y="720" width="${W}" height="120" fill="url(#band)"/>
  <rect x="0" y="720" width="${W}" height="8" fill="rgb(255 255 255 / .25)"/>
  <rect x="0" y="832" width="${W}" height="14" fill="rgb(1 76 42 / .45)"/>

  <!-- rosette: petals, white ring, photo -->
  ${petalOuter}${petalInner}
  <circle cx="${CX}" cy="770" r="182" fill="#fff"/>
  ${photoBit}

  <!-- name plate -->
  <circle cx="${CX - 418}" cy="1168" r="24" fill="${BAND_MID}"/>
  <rect x="${CX - 400}" y="1124" width="800" height="150" rx="34" fill="#fff" stroke="rgb(27 190 130 / .55)" stroke-width="3"/>
  <text x="${CX}" y="${1196}" text-anchor="middle" font-family="Inter Tight Bold" font-size="${size}" fill="${INK}">${safeName}</text>
  <text x="${CX}" y="${1246}" text-anchor="middle" font-family="Inter Tight Medium" font-size="30" fill="rgb(10 31 20 / .75)">Member, Venture Built Club</text>
</svg>`;
}

/** Render the card for one member. photo: Buffer of JPEG/PNG; initials: fallback when no photo. */
async function createWelcomeCard({ name, photoBuffer, photoMime, initials }) {
  const svg = buildSvg({ name, photo: photoDataUri(photoBuffer, photoMime), initials });
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: W },
    background: 'rgba(234,246,239,1)',
    font: {
      loadSystemFonts: false,
      fontFiles: [
        path.join(__dirname, '../../api/fonts/inter-tight-400.ttf'),
        path.join(__dirname, '../../api/fonts/inter-tight-500.ttf'),
        path.join(__dirname, '../../api/fonts/inter-tight-600.ttf'),
        path.join(__dirname, '../../api/fonts/inter-tight-700.ttf'),
      ],
      defaultFontFamily: 'Inter Tight',
    },
  });
  const png = resvg.render().asPng();
  return { svg, png: Buffer.from(png) };
}

// Admin preview: GET /api/v1/community?preview=1&name=...&photoUrl=...
async function handle(req, res) {
  const pool = null; // no database here yet - the welcome flow owns storage
  const { requireAuth, requireRole } = require('./access');
  const admin = requireAuth(req, res);
  if (!admin) return;
  if (!requireRole(req, res, ['super_admin', 'chapter_admin'])) return;

  const name = typeof req.query.name === 'string' ? req.query.name.slice(0, 120) : 'Iyanuoluwa Oyerinde';
  const initials = name.split(/\s+/).map(w => w[0]).filter(Boolean).join('').slice(0, 2).toUpperCase();
  let photoBuffer = null;
  if (req.query.photoUrl && /^https:\/\//.test(String(req.query.photoUrl))) {
    try {
      const r = await fetch(String(req.query.photoUrl));
      if (r.ok) photoBuffer = Buffer.from(await r.arrayBuffer());
    } catch (e) { /* a missing photo renders the monogram fallback */ }
  }
  const { svg, png } = await createWelcomeCard({ name, photoBuffer, initials });
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'no-store');
  res.end(png);
}

module.exports = { handle, createWelcomeCard, buildSvg };
