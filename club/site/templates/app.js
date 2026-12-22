'use strict';
/* Library and editor UI. Templates and drawing live in templates.js. */
const $ = id => document.getElementById(id);
const el = (tag, props={}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

let cur = 'speaker', H = 1350, slide = 0, filter = 'All';

/* ---------- state: words are kept on this device, photos are not ---------- */
const freshValues = t => Object.fromEntries((t.fields||[]).map(x => [x.id, x.value || '']));
const fresh = t => ({values:freshValues(t), slides:t.multi ? [{}, {}] : null, photo:null, zoom:1, ox:0, oy:0, photo2:null, zoom2:1, ox2:0, oy2:0});
const state = Object.fromEntries(Object.entries(TEMPLATES).map(([k,t]) => [k, fresh(t)]));
try {
  const saved = JSON.parse(localStorage.getItem('vb-templates') || '{}');
  for (const k in saved) if (state[k]) {
    Object.assign(state[k].values, saved[k].values);
    if (state[k].slides && Array.isArray(saved[k].slides) && saved[k].slides.length) state[k].slides = saved[k].slides.slice(0,8);
  }
} catch (e) {}
function save() {
  try { localStorage.setItem('vb-templates', JSON.stringify(Object.fromEntries(
    Object.entries(state).map(([k,s]) => [k, {values:s.values, slides:s.slides}])))); } catch (e) {}
}
const hasDraft = k => {
  const s = state[k], start = freshValues(TEMPLATES[k]);
  return Object.entries(s.values).some(([id,v]) => (v||'') !== (start[id]||'')) || !!s.slides?.some(o => Object.values(o).some(Boolean));
};

/* ---------- rendering ---------- */
const isTwo = (k=cur) => state[k].values.speakers === '2';
const fieldsFor = (i, k=cur) => TEMPLATES[k].multi ? (i === 0 ? TEMPLATES[k].cover : TEMPLATES[k].slide) : TEMPLATES[k].fields.filter(x => !x.two || isTwo(k));
const valuesFor = (i, k=cur) => TEMPLATES[k].multi && i > 0 ? state[k].slides[i-1] : state[k].values;
const total = (k=cur) => TEMPLATES[k].multi ? state[k].slides.length + 1 : 1;
/* sample=true draws the untouched template for the library */
function render(target, i, {key=cur, height=H, sample=false}={}) {
  const vals = {};
  for (const x of fieldsFor(i, key)) {
    const v = sample ? '' : (valuesFor(i, key)[x.id] || '').trim();
    vals[x.id] = v || (sample || x.req ? x.sample : '');   // optional and empty stays empty
  }
  const keep = [cur, H, state[key].photo, state[key].photo2];
  sampling = sample;
  cur = key; H = height; if (sample) state[key].photo = state[key].photo2 = null;
  target.width = W; target.height = height;
  g = target.getContext('2d'); overflow = false;
  TEMPLATES[key].draw(vals, i, total(key));
  const over = overflow;
  state[key].photo = keep[2]; state[key].photo2 = keep[3]; [cur, H] = keep;
  return over;
}
function scaled(source, width) {
  const c = el('canvas', {width, height:Math.round(width*source.height/source.width)});
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

/* ---------- library ---------- */
const thumbs = {};
function shelf() {
  const q = $('search').value.trim().toLowerCase();
  const all = Object.entries(TEMPLATES);
  const cats = ['All', ...new Set(all.map(([,t]) => t.category))];
  $('filters').replaceChildren(...cats.map(c => {
    const b = el('button', {type:'button'}, c, el('small', {textContent: all.filter(([,t]) => c === 'All' || t.category === c).length}));
    b.setAttribute('aria-pressed', c === filter);
    b.onclick = () => { filter = c; shelf(); };
    return b;
  }));
  const shown = all.filter(([,t]) => (filter === 'All' || t.category === filter) && `${t.name} ${t.hint} ${t.category}`.toLowerCase().includes(q));
  $('shelf').replaceChildren(...shown.map(([k,t]) => {
    if (!thumbs[k]) { const big = el('canvas'); render(big, 0, {key:k, height:1350, sample:true}); thumbs[k] = scaled(big, 540); thumbs[k].setAttribute('aria-hidden','true'); }
    const meta = el('p', {textContent:t.hint});
    if (hasDraft(k)) meta.append(el('span', {className:'draft', textContent:'. Draft saved'}));
    return el('li', {}, el('a', {href:'#/'+k}, el('div', {className:'shot'}, thumbs[k]), el('h3', {textContent:t.name}), meta));
  }));
  $('empty').hidden = shown.length > 0;
}
$('search').oninput = shelf;
$('clearSearch').onclick = () => { $('search').value = ''; filter = 'All'; shelf(); };

/* ---------- editor: preview ---------- */
const canvas = $('c');
const RULES = [
  [/—/, 'Take out the long dash. The brand voice does not use it.'],
  [/\b(unlock|empower\w*|world[- ]class)\b/i, 'Avoid "unlock", "empower" and "world-class".'],
  [/\b(accelerator|incubator|programme)\b/i, 'Public posts say "community" and "Cohort", not accelerator or programme.'],
  [/\b(funding|investment|grants?)\b/i, 'Venture Built does not promise money. Check this wording.'],
  [/co-?founder matching|find (your|a) co-?founder/i, 'Say "co-builders". The Hub is not matchmaking.'],
];
const allText = () => Array.from({length:total()}, (_,i) => fieldsFor(i).filter(x => !['name','role'].includes(x.id)).map(x => valuesFor(i)[x.id] || '').join('\n')).join('\n');
function update() {
  const over = render(canvas, slide);
  const notes = RULES.filter(([re]) => re.test(allText())).map(r => r[1]);
  if (over) notes.unshift('Some text is too long to fit. Shorten it.');
  $('checks').replaceChildren(...notes.map(n => el('li', {textContent:n})));
  canvas.classList.toggle('ready', !!(state[cur].photo || (isTwo() && state[cur].photo2)));
  const t = $('strip').children[slide];
  if (TEMPLATES[cur].multi && t) t.replaceChildren(scaled(canvas, 112));
}
function changed() { $('msg').textContent = ''; save(); update(); }
function strip() {
  const t = TEMPLATES[cur];
  $('strip').hidden = !t.multi;
  if (!t.multi) return $('strip').replaceChildren();
  const kids = Array.from({length:total()}, (_,i) => {
    const big = el('canvas'); render(big, i);
    const b = el('button', {type:'button', ariaLabel: i ? `Slide ${i}` : 'Cover'}, scaled(big, 112));
    b.setAttribute('aria-pressed', i === slide);
    b.onclick = () => { slide = i; editor(); };
    return b;
  });
  if (state[cur].slides.length < 8) kids.push(el('button', {type:'button', className:'add', textContent:'+', ariaLabel:'Add slide',
    onclick:() => { state[cur].slides.splice(slide, 0, {}); slide++; save(); editor(); }}));
  $('strip').replaceChildren(...kids);
}

/* ---------- editor: form ---------- */
function photoField(n='') {
  const t = TEMPLATES[cur], s = state[cur], photo = s['photo'+n];
  const who = !isTwo() ? '' : n ? 'second speaker' : 'first speaker';
  const input = el('input', {type:'file', id:'file'+n, accept:'image/*', hidden:true});
  const btn = el('button', {type:'button', id:'drop'+n, className:'file' + (photo ? ' has' : ''),
    textContent: (photo ? 'Change photo' : 'Add a photo') + (who ? ` of ${who}` : '') + (!photo && t.photo === 'opt' ? ' (optional)' : '')});
  btn.onclick = () => input.click();
  input.onchange = () => loadPhoto(input.files[0], n);
  dropTarget(btn, n);
  const box = el('fieldset', {}, el('legend', {textContent: who ? `Photo, ${who}` : 'Photo'}), el('div', {className:'field'}, btn, input));
  if (photo) {
    const z = el('input', {type:'range', id:'zoom'+n, min:1, max:4, step:.01, value:s['zoom'+n]});
    z.oninput = () => { s['zoom'+n] = +z.value; changed(); };
    box.lastChild.append(el('div', {className:'zoom'}, el('label', {htmlFor:'zoom'+n, textContent:'Zoom'}), z,
      el('button', {type:'button', className:'link', textContent:'Remove', onclick:() => { s['photo'+n] = null; editor(); save(); }})),
      el('div', {className:'zoom', textContent:'Drag the photo on the preview to move it.'}));
  }
  return box;
}
function choiceField(x) {
  const vals = state[cur].values;
  return el('div', {className:'field'}, el('div', {className:'choice', role:'group', ariaLabel:x.label},
    ...x.options.map(([value,label]) => {
      const b = el('button', {type:'button', textContent:label, onclick:() => { vals[x.id] = value; save(); editor(); $('form').querySelector('.choice [aria-pressed=true]').focus(); }});
      b.setAttribute('aria-pressed', (vals[x.id] || x.value) === value);
      return b;
    })));
}
function textField(x) {
  const vals = valuesFor(slide), id = 'f-' + x.id;
  const count = el('span', {textContent:`${(vals[x.id]||'').length}/${x.max}`});
  const input = el(x.area ? 'textarea' : 'input', {id, maxLength:x.max, placeholder:x.sample});
  if (x.type) { input.type = x.type; count.hidden = true; }
  input.value = vals[x.id] || '';
  if (x.area) input.rows = x.max > 100 ? 4 : 2; else if (!x.type) input.type = 'text';
  input.oninput = () => { input.removeAttribute('aria-invalid'); vals[x.id] = input.value; count.textContent = `${input.value.length}/${x.max}`; changed(); };
  const label = x.req || /optional|empty/i.test(x.label) ? x.label : `${x.label} (optional)`;
  return el('div', {className:'field'}, el('label', {htmlFor:id}, label, count), input);
}
function buildForm() {
  const t = TEMPLATES[cur], s = state[cur], form = $('form');
  form.replaceChildren();
  if (t.note) form.append(el('p', {className:'note', textContent:t.note}));
  for (const x of fieldsFor(slide)) if (x.type === 'choice') form.append(choiceField(x));
  if (t.photo) form.append(photoField());
  if (t.photo && isTwo()) form.append(photoField('2'));
  const groups = new Map();
  const main = t.multi ? (slide ? `Slide ${slide}` : 'Cover') : 'Words';
  for (const x of fieldsFor(slide)) {
    if (x.type === 'choice') continue;
    const name = x.group || main;
    if (!groups.has(name)) groups.set(name, el('fieldset', {}, el('legend', {textContent:name})));
    groups.get(name).append(textField(x));
  }
  form.append(...groups.values());
  if (t.multi && slide > 0 && s.slides.length > 1) form.append(el('p', {}, el('button', {type:'button', className:'link', textContent:'Delete this slide',
    onclick:() => undoable('Slide deleted', () => { s.slides.splice(slide-1, 1); slide = Math.min(slide, s.slides.length); })})));
  form.append(el('div', {className:'formfoot'}, el('span', {textContent:'Words are saved on this device.'}),
    el('button', {type:'button', className:'link', textContent:'Start over',
      onclick:() => undoable('Template cleared', () => { Object.assign(s, fresh(t)); slide = 0; })})));
}
form.onsubmit = e => e.preventDefault();

let undoState = null, toastTimer;
function undoable(label, change) {
  const k = cur, s = state[k];
  undoState = {k, slide, copy:{...s, values:{...s.values}, slides:s.slides && s.slides.map(o => ({...o}))}};
  change(); save(); editor();
  $('toastText').textContent = label; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 7000);
}
$('undo').onclick = () => {
  if (!undoState) return;
  Object.assign(state[undoState.k], undoState.copy); slide = undoState.slide; undoState = null;
  $('toast').hidden = true; save(); editor();
};

function editor() {
  const t = TEMPLATES[cur];
  $('title').textContent = t.name;
  $('dlAll').hidden = !t.multi;
  $('dl').textContent = t.multi ? 'This slide' : 'Download PNG';
  $('msg').textContent = '';
  $('sizes').hidden = !!t.portrait;
  H = t.portrait ? 1350 : +$('sizes').querySelector('[aria-pressed=true]').dataset.h;
  buildForm(); strip(); update();
}

/* ---------- photo ---------- */
let active = '';                    // which photo dragging and arrow keys move
const slotAt = clientX => { const r = canvas.getBoundingClientRect(); return isTwo() && (clientX-r.left)*W/r.width > 390 ? '2' : ''; };
function loadPhoto(file, n='') {
  if (!file) return;
  const url = URL.createObjectURL(file), key = cur;
  img(url).then(i => { Object.assign(state[key], {['photo'+n]:i, ['zoom'+n]:1, ['ox'+n]:0, ['oy'+n]:0}); active = n; if (key === cur) editor(); })
    .catch(() => $('msg').textContent = 'That file could not be opened. Try a JPG or PNG.')
    .finally(() => URL.revokeObjectURL(url));
}
function dropTarget(node, n) {
  node.ondragover = e => { if (!TEMPLATES[cur].photo) return; e.preventDefault(); node.classList.add('over'); };
  node.ondragleave = () => node.classList.remove('over');
  node.ondrop = e => { if (!TEMPLATES[cur].photo) return; e.preventDefault(); node.classList.remove('over'); loadPhoto(e.dataTransfer.files[0], n ?? slotAt(e.clientX)); };
}
dropTarget(canvas);
let last = null;
canvas.onpointerdown = e => { active = slotAt(e.clientX); if (!state[cur]['photo'+active]) return; last = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); };
canvas.onpointermove = e => {
  if (!last) return;
  const k = W / canvas.getBoundingClientRect().width, s = state[cur];
  s['ox'+active] += (e.clientX-last[0])*k; s['oy'+active] += (e.clientY-last[1])*k; last = [e.clientX, e.clientY]; update();
};
canvas.onpointerup = canvas.onpointercancel = () => last = null;
canvas.onkeydown = e => {
  const m = {ArrowLeft:[-12,0], ArrowRight:[12,0], ArrowUp:[0,-12], ArrowDown:[0,12]}[e.key];
  if (!isTwo()) active = '';
  if (m && state[cur]['photo'+active]) { e.preventDefault(); state[cur]['ox'+active] += m[0]; state[cur]['oy'+active] += m[1]; update(); }
};

/* ---------- export ---------- */
function problem(indexes) {          // never let sample text get posted
  const t = TEMPLATES[cur];
  if (t.photo === 'req' && !state[cur].photo) return {say:'Add a photo first.', i:slide, id:'drop'};
  if (t.photo === 'req' && isTwo() && !state[cur].photo2) return {say:"Add the second speaker's photo first.", i:slide, id:'drop2'};
  for (const i of indexes) {
    const x = fieldsFor(i).find(x => x.req && !(valuesFor(i)[x.id]||'').trim());
    if (x) return {say:`Fill in "${x.label}"${t.multi ? (i ? ` on slide ${i}` : ' on the cover') : ''}.`, i, id:'f-'+x.id};
    if (render(el('canvas'), i)) return {say:'Shorten the text that does not fit.', i};
  }
}
function stop(p) {
  slide = p.i; editor(); $('msg').textContent = p.say;
  const n = p.id && $(p.id);
  if (n) { if (!p.id.startsWith('drop')) n.setAttribute('aria-invalid','true'); n.focus({preventScroll:true}); n.scrollIntoView({block:'center'}); }
}
const slug = () => {
  const v = state[cur].values, base = v.name || v.title || v.big || '';
  const s = base.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,40);
  return ['venture-built', cur, s].filter(Boolean).join('-') + (H === 1080 ? '-square' : '');
};
const png = i => new Promise(ok => { const c = el('canvas'); render(c, i); c.toBlob(ok, 'image/png'); });
async function deliver(blob, name) {
  const file = new File([blob], name, {type:blob.type});
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files:[file]})) {
    try { await navigator.share({files:[file]}); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = el('a', {href:URL.createObjectURL(blob), download:name});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  $('msg').textContent = 'Downloaded ' + name;
}
$('dl').onclick = async () => {
  const p = problem([slide]); if (p) return stop(p);
  await deliver(await png(slide), slug() + (TEMPLATES[cur].multi ? `-${slide+1}` : '') + '.png');
};
/* small uncompressed zip writer (PNGs are already compressed) */
const CRC = Array.from({length:256}, (_,n) => { for (let k=0;k<8;k++) n = n&1 ? 0xEDB88320 ^ (n>>>1) : n>>>1; return n>>>0; });
function zip(files) {
  const parts = [], dir = []; let at = 0;
  const head = (len, fields) => { const d = new DataView(new ArrayBuffer(len)); let o = 0;
    for (const [size, val] of fields) { size === 2 ? d.setUint16(o, val, true) : d.setUint32(o, val, true); o += size; } return new Uint8Array(d.buffer); };
  for (const {name, data} of files) {
    const n = new TextEncoder().encode(name);
    let c = ~0; for (const b of data) c = CRC[(c^b)&255] ^ (c>>>8); c = ~c>>>0;
    const meta = [[2,20],[2,0x800],[2,0],[2,0],[2,0x21],[4,c],[4,data.length],[4,data.length],[2,n.length],[2,0]];
    parts.push(head(30, [[4,0x04034b50], ...meta]), n, data);
    dir.push(head(46, [[4,0x02014b50],[2,20], ...meta, [2,0],[2,0],[2,0],[4,0],[4,at]]), n);
    at += 30 + n.length + data.length;
  }
  const size = dir.reduce((s,p) => s + p.length, 0);
  return new Blob([...parts, ...dir, head(22, [[4,0x06054b50],[2,0],[2,0],[2,files.length],[2,files.length],[4,size],[4,at],[2,0]])], {type:'application/zip'});
}
$('dlAll').onclick = async () => {
  const all = [...Array(total()).keys()];
  const p = problem(all); if (p) return stop(p);
  const files = [];
  for (const i of all) files.push({name:`${slug()}-${i+1}.png`, data:new Uint8Array(await (await png(i)).arrayBuffer())});
  await deliver(zip(files), slug() + '.zip');
};

/* ---------- routing: each template has its own link, and Back works ---------- */
function route() {
  const k = location.hash.replace(/^#\/?/, '');
  const open = Object.hasOwn(TEMPLATES, k);
  $('library').hidden = open; $('editor').hidden = !open; $('toast').hidden = true;
  if (open) { cur = k; slide = 0; editor(); $('title').focus({preventScroll:true}); document.title = TEMPLATES[k].name + ' | Venture Built'; }
  else { shelf(); document.title = 'Templates | Venture Built'; }
  scrollTo(0, 0);
}
[...$('sizes').children].forEach(b => b.onclick = () => {
  H = +b.dataset.h;
  [...$('sizes').children].forEach(x => x.setAttribute('aria-pressed', x === b));
  strip(); update();
});
assets.then(() => { addEventListener('hashchange', route); route(); })
  .catch(() => document.body.prepend(el('p', {textContent:'Some brand files did not load. Refresh the page.'})));
