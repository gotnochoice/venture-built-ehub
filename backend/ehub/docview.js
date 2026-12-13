// Read a handed-in file inside the hub, so a reviewer never has to download it.
// PDF: the bytes go to the browser, which shows them in a frame.
// Word / PowerPoint / Excel (the newer .docx .pptx .xlsx): the text is pulled out here, on our server, from the file itself,
// so the file is never sent to any outside viewer. The older .doc .ppt .xls cannot be read here (caller shows a plain link).
const zlib = require('zlib');

const MAX_BYTES = 3.5 * 1024 * 1024;
const BLOB_HOST = /^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\//i;

// Minimal zip reader: finds each file through the central directory and inflates it. No outside package needed.
function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) { if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; } }
  if (eocd < 0) throw new Error('not a zip');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = {};
  for (let n = 0; n < count && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    files[name] = { method, csize, usize, off };
    p += 46 + nlen + elen + clen;
  }
  const read = (name) => {
    const f = files[name]; if (!f) return null;
    if (f.usize > 8 * 1024 * 1024) return null;                      // guard against a zip bomb
    const nl = buf.readUInt16LE(f.off + 26), el = buf.readUInt16LE(f.off + 28);
    const raw = buf.subarray(f.off + 30 + nl + el, f.off + 30 + nl + el + f.csize);
    return f.method === 0 ? raw : zlib.inflateRawSync(raw, { maxOutputLength: 8 * 1024 * 1024 });
  };
  return { names: Object.keys(files), read };
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const dec = (s) => s.replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&(amp|lt|gt|quot|apos);/g, (m, n) => ENT[n]);
const textOf = (xml) => dec((xml.match(/<(?:w|a):t(?:\s[^>]*)?>[\s\S]*?<\/(?:w|a):t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''));

function docxBlocks(z) {
  const xml = (z.read('word/document.xml') || Buffer.alloc(0)).toString('utf8');
  const out = [];
  for (const m of xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []) {
    const t = dec((m.match(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>|<w:tab\/>/g) || []).map(x => x === '<w:tab/>' ? ' ' : x.replace(/<[^>]+>/g, '')).join('')).trim();
    if (!t) continue;
    out.push({ h: /<w:pStyle w:val="(Heading|Title)/i.test(m), t });
  }
  return out;
}
function pptxBlocks(z) {
  const slides = z.names.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/(\d+)\.xml/)[1]) - parseInt(b.match(/(\d+)\.xml/)[1]));
  const out = [];
  slides.forEach((n, i) => {
    out.push({ h: true, t: 'Slide ' + (i + 1) });
    for (const para of (z.read(n).toString('utf8').match(/<a:p>[\s\S]*?<\/a:p>/g) || [])) { const t = textOf(para).trim(); if (t) out.push({ h: false, t }); }
  });
  return out;
}
function xlsxBlocks(z) {
  const ss = z.read('xl/sharedStrings.xml');
  const strings = ss ? (ss.toString('utf8').match(/<si>[\s\S]*?<\/si>/g) || []).map(s => dec((s.match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join(''))) : [];
  const sheets = z.names.filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort();
  const out = [];
  sheets.forEach((n, i) => {
    out.push({ h: true, t: 'Sheet ' + (i + 1) });
    let rows = 0;
    for (const row of (z.read(n).toString('utf8').match(/<row[ >][\s\S]*?<\/row>/g) || [])) {
      const cells = (row.match(/<c [^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).map(c => {
        const v = (c.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        if (/t="s"/.test(c)) return strings[Number(v)] || '';
        if (/t="inlineStr"/.test(c)) return dec((c.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/) || [, ''])[1]);
        return v == null ? '' : dec(v);
      });
      if (cells.some(Boolean)) { out.push({ h: false, t: cells.join('  |  ') }); if (++rows >= 300) break; }
    }
  });
  return out;
}

// -> { type:'pdf', base64 } | { type:'text', blocks:[{h,t}] } | { type:'none', reason }
async function preview(fileUrl) {
  if (!BLOB_HOST.test(String(fileUrl || ''))) return { type: 'none', reason: 'This file is not stored in the hub.' };
  const ext = (String(fileUrl).split('?')[0].match(/\.([a-z0-9]{2,5})$/i) || [, ''])[1].toLowerCase();
  if (!['pdf', 'docx', 'pptx', 'xlsx'].includes(ext)) return { type: 'none', reason: ext ? 'Older .' + ext + ' files cannot be shown here.' : 'This file type cannot be shown here.' };
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 10000);
  let buf;
  try {
    const r = await fetch(fileUrl, { signal: ctl.signal });
    if (!r.ok) return { type: 'none', reason: 'The file could not be loaded.' };
    buf = Buffer.from(await r.arrayBuffer());
  } catch (e) { return { type: 'none', reason: 'The file could not be loaded.' }; } finally { clearTimeout(timer); }
  if (buf.length > MAX_BYTES) return { type: 'none', reason: 'This file is too large to show here.' };
  if (ext === 'pdf') return buf.subarray(0, 5).toString('ascii') === '%PDF-' ? { type: 'pdf', base64: buf.toString('base64') } : { type: 'none', reason: 'This does not look like a real PDF.' };
  try {
    const z = unzip(buf);
    const blocks = (ext === 'docx' ? docxBlocks(z) : ext === 'pptx' ? pptxBlocks(z) : xlsxBlocks(z)).slice(0, 800).map(b => ({ h: b.h, t: b.t.slice(0, 3000) }));
    return blocks.filter(b => !b.h).length ? { type: 'text', blocks } : { type: 'none', reason: 'No readable text found (it may be only pictures).' };
  } catch (e) { return { type: 'none', reason: 'This file could not be read here.' }; }
}

module.exports = { preview, unzip };
