'use strict';
const $ = id => document.getElementById(id);
const W = 1080, M = 108;
const C = {built:'#00B465', forest:'#004D2A', night:'#040A07', mint:'#4FE0AC', field:'#2FBD8E', paper:'#F0FCF6', slate:'#4C5E55', line:'#D3E7DD'};
const HANDLE = 'venturebuiltclub.com';
const D = 'VB Display', B = 'VB Body';

/* ---------- templates: layout and colour are fixed here; members only fill fields ---------- */
const f = (id, label, sample, max, extra={}) => ({id, label, sample, max, ...extra});
const TEMPLATES = {
  speaker: {name:'Speaker flyer', hint:'Sessions and webinars',
    note:'Only post a speaker once they have confirmed in writing.',
    fields:[
      f('series','Series','Investor Series',28,{value:'Investor Series'}),
      f('title','Session title','Is your problem worth backing?',80,{area:true,req:true}),
      f('name','Speaker name','Speaker Name',34,{req:true}),
      f('role','Role and company','Role, Company',52,{req:true}),
      f('date','Date','Saturday 9 January',30,{req:true}),
      f('time','Time (WAT)','4:00pm WAT',20,{req:true}),
      f('where','Where','Online',30,{value:'Online'})],
    photo:'req', draw:drawSpeaker},
  announce: {name:'Announcement', hint:'Deadlines and changes',
    note:'Deadline posts lead with the deadline. Say Club track or Cohort track.',
    fields:[
      f('label','Label','Cohort track',28,{req:true}),
      f('top','Headline, first line','Applications close',40,{req:true}),
      f('big','Headline, the big part','Saturday',34,{req:true,area:true}),
      f('body','Details','Tell people what is happening, who it is for and what to do next.',220,{req:true,area:true}),
      f('action','What to do','Apply at venturebuiltclub.com',44)],
    draw:drawAnnounce},
  welcome: {name:'Welcome', hint:'Team and founder spotlight',
    fields:[
      f('kicker','Top line','Welcome to the team',34,{value:'Welcome to the team'}),
      f('name','Full name','Ada Okafor',34,{req:true}),
      f('role','Role','Head of Community',44,{req:true}),
      f('line','One line about them (optional)','',110,{area:true})],
    photo:'req', draw:drawWelcome},
  quote: {name:'Quote', hint:'Founder words',
    note:'Check the quote against its source before you post it.',
    fields:[
      f('quote','Quote','Paste the exact words here.',220,{req:true,area:true}),
      f('name','Who said it','Founder Name',34,{req:true}),
      f('role','Their role','Founder, Company',52,{req:true})],
    photo:'opt', draw:drawQuote},
  carousel: {name:'Carousel', hint:'Cover plus teaching slides', multi:true,
    cover:[
      f('label','Label','Founder basics',28,{req:true}),
      f('top','Headline, first line','Before you build,',40,{req:true}),
      f('big','Headline, the big part','talk to 10 people',44,{req:true,area:true}),
      f('sub','Line under the headline (optional)','',90,{area:true})],
    slide:[
      f('head','Slide heading','One idea per slide',60,{req:true,area:true}),
      f('body','Slide text','Explain it the way you would to a friend. Short sentences.',260,{req:true,area:true})],
    draw:drawCarousel},
};

/* ---------- state (text is kept between visits, photos are not) ---------- */
let cur = 'speaker', H = 1350, slide = 0;
const state = {};
for (const [k,t] of Object.entries(TEMPLATES)) {
  state[k] = {values:{}, slides:t.multi ? [{}, {}] : null, photo:null, zoom:1, ox:0, oy:0};
  (t.fields||[]).forEach(x => state[k].values[x.id] = x.value || '');
}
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

/* ---------- assets ---------- */
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const A = {};
const assets = Promise.all([
  ...['full','white','night'].map(n => img(`/brand/assets/logos/venture-built-${n}.svg`).then(i => A[n] = i)),
  img('/brand/assets/textures/wave-white.png').then(i => A.wave = i),
  document.fonts.load(`800 40px "${D}"`), document.fonts.load(`300 40px "${D}"`),
  document.fonts.load(`500 30px "${B}"`), document.fonts.load(`700 30px "${B}"`),
  document.fonts.load(`800 30px "${D}"`, '₦'), document.fonts.load(`500 30px "${B}"`, '₦'),
]);

/* ---------- drawing helpers ---------- */
let g, overflow = false;
const font = (w, s, fam) => `${w} ${s}px "${fam}", sans-serif`;
function wrap(text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (let word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? line + ' ' + word : word;
      if (g.measureText(next).width <= maxW) { line = next; continue; }
      if (line) out.push(line);
      while (g.measureText(word).width > maxW && word.length > 1) {   // very long word: split it
        let n = word.length - 1;
        while (n > 1 && g.measureText(word.slice(0,n)).width > maxW) n--;
        out.push(word.slice(0,n)); word = word.slice(n);
      }
      line = word;
    }
    if (line) out.push(line);
  }
  return out;
}
/* Largest size at which the text fits the box. Flags overflow if even the smallest does not. */
function fit(text, {w=500, fam=B, max, min, width, height, lh=1.2, ls=0}) {
  let size = max, lines;
  for (;; size -= 2) {
    g.font = font(w, size, fam); g.letterSpacing = size*ls + 'px';
    lines = wrap(text, width);
    if (lines.length * size * lh <= height || size <= min) break;
  }
  const room = Math.max(1, Math.floor(height / (size*lh)));
  if (lines.length > room) { overflow = true; lines = lines.slice(0, room); lines[room-1] += '…'; }
  return {size, lines, h: lines.length*size*lh, w, fam, lh, ls};
}
function put(t, x, y, color, align='left') {
  g.font = font(t.w, t.size, t.fam); g.letterSpacing = t.size*t.ls + 'px';
  g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
  t.lines.forEach((l,i) => g.fillText(l, x, y + t.size*t.lh*(i+.5)));
  return y + t.h;
}
const text = (str, x, y, color, opts, align) => put(fit(str, opts), x, y, color, align);
function box(x, y, w, h, r, fill) { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); }
function chip(str, x, y, bg, fg) {
  const t = fit(str, {w:700, fam:B, max:30, min:20, width:W-2*M-56, height:40});
  g.font = font(700, t.size, B);
  box(x, y, g.measureText(t.lines[0]).width + 56, 64, 8, bg);
  put(t, x+28, y + 32 - t.h/2, fg);
}
function background(theme) {
  let grad;
  if (theme === 'dark')  { grad = g.createLinearGradient(0,0,0,H*.6); grad.addColorStop(0,'#0E2B20'); grad.addColorStop(1,C.night); }
  if (theme === 'green') { grad = g.createLinearGradient(0,0,0,H); grad.addColorStop(0,'#27B586'); grad.addColorStop(1,'#53DEAF'); }
  if (theme === 'light') { grad = g.createLinearGradient(0,0,W*.2,H); grad.addColorStop(0,C.paper); grad.addColorStop(1,'#D9FBEA'); }
  g.fillStyle = grad; g.fillRect(0,0,W,H);
  if (theme !== 'light') {           // wave: white, overlay, 10% (never 30% or more)
    g.save(); g.globalAlpha = .1; g.globalCompositeOperation = 'overlay';
    g.drawImage(A.wave, 0, 0, W, W * A.wave.height / A.wave.width); g.restore();
  }
  const logo = theme === 'dark' ? A.white : theme === 'green' ? A.night : A.full;
  g.drawImage(logo, M, 85, 152, 152*1143/4734);
}
function handle(color) {
  g.font = font(600, 26, B); g.letterSpacing = '0px'; g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillText(HANDLE, M, H-58);
}
function blocks(color) {             // the block band along the foot
  g.fillStyle = color;
  for (let x = -20; x < W; x += 112) {
    g.beginPath(); g.moveTo(x, H); g.lineTo(x+34, H-28); g.lineTo(x+106, H-28); g.lineTo(x+72, H); g.fill();
  }
}
function photo(x, y, w, h, r, tone, circle) {
  const s = state[cur];
  g.save(); g.beginPath();
  circle ? g.arc(x+w/2, y+h/2, w/2, 0, 7) : g.roundRect(x, y, w, h, r);
  g.clip();
  if (s.photo) {
    const k = Math.max(w/s.photo.width, h/s.photo.height) * s.zoom;
    const pw = s.photo.width*k, ph = s.photo.height*k;
    s.ox = Math.max(-(pw-w)/2, Math.min((pw-w)/2, s.ox));
    s.oy = Math.max(-(ph-h)/2, Math.min((ph-h)/2, s.oy));
    g.imageSmoothingQuality = 'high';
    g.drawImage(s.photo, x+(w-pw)/2+s.ox, y+(h-ph)/2+s.oy, pw, ph);
  } else {
    g.fillStyle = tone[0]; g.fillRect(x,y,w,h); g.fillStyle = tone[1];
    const u = Math.min(w,h);
    g.beginPath(); g.arc(x+w/2, y+h*.4, u*.17, 0, 7); g.fill();
    g.beginPath(); g.arc(x+w/2, y+h*.4+u*.55, u*.34, 0, 7); g.fill();
  }
  g.restore();
}

/* ---------- layouts ---------- */
function drawSpeaker(v) {
  background('dark');
  const tall = H === 1350, inner = W-2*M;
  chip(v.series, M, 178, C.mint, C.night);
  let y = text(v.title, M, 274, '#fff', {w:800, fam:D, max:tall?88:72, min:38, width:inner, height:tall?270:190, lh:1.04, ls:-.03});
  const when = [v.date, v.time, v.where].filter(Boolean).join('  ·  ');
  const barY = H-190;
  if (tall) {
    const py = y+36, ph = barY-py-170;
    photo(M, py, inner, ph, 16, ['#0E2B20','#17452F']);
    let ny = text(v.name, M, py+ph+26, '#fff', {w:800, fam:D, max:52, min:32, width:inner, height:62, lh:1.15, ls:-.02});
    text(v.role, M, ny+4, C.mint, {w:500, max:30, min:22, width:inner, height:76});
  } else {
    const py = y+36, ph = barY-py-28, pw = 390;
    photo(M, py, pw, ph, 16, ['#0E2B20','#17452F']);
    const n = fit(v.name, {w:800, fam:D, max:52, min:30, width:inner-pw-36, height:125, lh:1.08, ls:-.02});
    const r = fit(v.role, {w:500, max:28, min:20, width:inner-pw-36, height:110});
    const ty = py + ph - n.h - r.h - 14;
    put(r, M+pw+36, put(n, M+pw+36, ty, '#fff')+14, C.mint);
  }
  box(M, barY, inner, 84, 8, C.built);
  const t = fit(when, {w:700, max:32, min:20, width:inner-40, height:44});
  put(t, W/2, barY+42-t.h/2, C.night, 'center');
  handle('#BFE8D4');
}
function drawAnnounce(v) {
  background('green');
  const tall = H === 1350, inner = W-2*M;
  chip(v.label, M, 190, C.night, C.mint);
  let y = text(v.top, M, 292, C.night, {w:300, fam:D, max:tall?78:64, min:40, width:inner, height:tall?170:80, lh:1.05, ls:-.02});
  y = text(v.big, M, y+4, C.night, {w:800, fam:D, max:tall?150:112, min:56, width:inner, height:tall?300:200, lh:1, ls:-.035});
  const cy = y+44, ch = H-130-cy, pad = 48;
  box(M, cy, inner, ch, 16, C.paper);
  const actionH = v.action ? 118 : 0;
  text(v.body, M+pad, cy+pad, C.night, {w:500, max:38, min:24, width:inner-2*pad, height:ch-2*pad-actionH, lh:1.45});
  if (v.action) {
    box(M+pad, cy+ch-pad-84, inner-2*pad, 84, 8, C.forest);
    const a = fit(v.action, {w:700, max:32, min:20, width:inner-2*pad-40, height:44});
    put(a, W/2, cy+ch-pad-42-a.h/2, '#fff', 'center');
  }
  handle(C.night); blocks(C.forest);
}
function drawWelcome(v) {
  background('light');
  const tall = H === 1350, inner = W-2*M;
  let y = text(v.kicker, M, 184, C.forest, {w:300, fam:D, max:tall?62:52, min:30, width:inner, height:80, lh:1.15, ls:-.02});
  y = text(v.name, M, y, C.night, {w:800, fam:D, max:tall?104:80, min:44, width:inner, height:tall?220:96, lh:1.04, ls:-.035});
  chip(v.role, M, y+18, C.mint, C.night);
  const line = v.line ? fit(v.line, {w:500, max:30, min:22, width:inner, height:tall?100:80, lh:1.4}) : null;
  const py = y+116, end = H-112 - (line ? line.h+24 : 0);
  photo(M, py, inner, end-py, 16, ['#D0F2E1','#8FD6B5']);
  if (line) put(line, M, end+24, C.night);
  handle(C.forest);
}
function drawQuote(v) {
  background('dark');
  const tall = H === 1350, inner = W-2*M;
  g.fillStyle = C.built;           // quote mark cut from two blocks
  for (const x of [M, M+70]) { g.beginPath(); g.moveTo(x+24,196); g.lineTo(x+58,196); g.lineTo(x+34,272); g.lineTo(x,272); g.fill(); }
  const who = state[cur].photo, footY = H-270;
  const q = fit(v.quote, {w:700, fam:D, max:tall?92:72, min:36, width:inner, height:footY-360, lh:1.12, ls:-.025});
  put(q, M, 320 + Math.max(0, (footY-360-q.h)/2), '#fff');
  g.fillStyle = C.forest; g.fillRect(M, footY, inner, 3);
  const x = who ? M+164 : M, tw = who ? inner-164 : inner;
  if (who) photo(M, footY+36, 132, 132, 0, [], true);
  const n = fit(v.name, {w:800, fam:D, max:42, min:28, width:tw, height:52, lh:1.2});
  const r = fit(v.role, {w:500, max:28, min:20, width:tw, height:80});
  put(r, x, put(n, x, footY+102-(n.h+r.h)/2, '#fff'), C.mint);
  handle('#BFE8D4');
}
function arrow(x, y, color) {
  g.fillStyle = color; g.fillRect(x, y-4, 36, 8);
  g.beginPath(); g.moveTo(x+32, y-15); g.lineTo(x+60, y); g.lineTo(x+32, y+15); g.fill();
}
function drawCarousel(v, i, total) {
  const tall = H === 1350, inner = W-2*M;
  if (i === 0) {
    background('dark');
    g.font = font(700,24,B); box(W-M-176, 80, 104, 46, 23, '#fff');
    g.fillStyle = C.night; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '0px'; g.fillText('swipe', W-M-124, 104);
    arrow(W-M-60, 103, '#fff');
    chip(v.label, M, tall?330:220, C.mint, C.night);
    let y = text(v.top, M, tall?434:320, '#fff', {w:300, fam:D, max:tall?84:68, min:40, width:inner, height:tall?190:160, lh:1.05, ls:-.02});
    y = text(v.big, M, y+6, C.mint, {w:800, fam:D, max:tall?150:118, min:60, width:inner, height:tall?430:300, lh:1, ls:-.035});
    if (v.sub) text(v.sub, M, y+34, '#fff', {w:500, max:34, min:24, width:inner, height:H-100-y-34, lh:1.45});
    handle('#BFE8D4');
    return;
  }
  background('green');
  const last = i === total-1;
  g.beginPath(); g.arc(W-M-92, 103, 28, 0, 7); g.fillStyle = C.night; g.fill();
  g.font = font(800,30,D); g.letterSpacing = '0px'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i, W-M-92, 104);
  if (!last) arrow(W-M-60, 103, C.night);
  const cy = 200, ch = H-330, pad = 64;
  box(M, cy, inner, ch, 24, C.paper);
  const h = fit(v.head, {w:800, fam:D, max:tall?84:68, min:40, width:inner-2*pad, height:tall?330:230, lh:1.05, ls:-.03});
  const room = ch - 2*pad - h.h - 80;
  const b = fit(v.body, {w:500, max:40, min:26, width:inner-2*pad, height:room, lh:1.5});
  const top = cy + (ch - h.h - 80 - b.h)/2;
  let y = put(h, M+pad, top, C.night);
  g.fillStyle = C.built; g.fillRect(M+pad, y+37, 120, 6);
  put(b, M+pad, y+80, C.night);
  handle(C.night); blocks(C.forest);
}

/* ---------- render ---------- */
const canvas = $('c');
const fieldsFor = i => TEMPLATES[cur].multi ? (i === 0 ? TEMPLATES[cur].cover : TEMPLATES[cur].slide) : TEMPLATES[cur].fields;
const valuesFor = i => TEMPLATES[cur].multi && i > 0 ? state[cur].slides[i-1] : state[cur].values;
const total = () => TEMPLATES[cur].multi ? state[cur].slides.length + 1 : 1;
function render(target, i) {
  const vals = {};
  for (const x of fieldsFor(i)) {
    const v = (valuesFor(i)[x.id] || '').trim();
    vals[x.id] = v || (x.req || x.value ? x.sample : '');
  }
  target.width = W; target.height = H;
  g = target.getContext('2d'); overflow = false;
  TEMPLATES[cur].draw(vals, i, total());
  return overflow;
}
function allText() {
  return Array.from({length: total()}, (_,i) => fieldsFor(i).map(x => valuesFor(i)[x.id] || '').join('\n')).join('\n');
}
const RULES = [
  [/—/, 'Take out the long dash. The brand voice does not use it.'],
  [/\b(unlock|empower\w*|world[- ]class)\b/i, 'Avoid "unlock", "empower" and "world-class".'],
  [/\b(accelerator|incubator|programme)\b/i, 'Public posts say "community" and "Cohort", not accelerator or programme.'],
  [/\b(funding|investment|grants?)\b/i, 'Venture Built does not promise money. Check this wording.'],
  [/co-?founder matching|find (your|a) co-?founder/i, 'Say "co-builders". The Hub is not matchmaking.'],
];
function update() {
  const over = render(canvas, slide);
  const notes = RULES.filter(([re]) => re.test(allText())).map(r => r[1]);
  if (over) notes.unshift('Some text is too long to fit. Shorten it.');
  $('checks').replaceChildren(...notes.map(n => Object.assign(document.createElement('li'), {textContent:n})));
  canvas.classList.toggle('ready', !!state[cur].photo);
}
function changed() { $('msg').textContent = ''; save(); update(); }

/* ---------- form ---------- */
const el = (tag, props={}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
function buildForm() {
  const t = TEMPLATES[cur], s = state[cur], form = $('form');
  form.replaceChildren();
  if (t.note) form.append(el('p', {className:'note', textContent:t.note}));
  if (t.photo) {
    const input = el('input', {type:'file', accept:'image/*', hidden:true});
    const btn = el('button', {type:'button', className:'file', id:'drop',
      textContent: s.photo ? 'Change photo' : t.photo === 'opt' ? 'Add a photo (optional)' : 'Add a photo'});
    btn.onclick = () => input.click();
    input.onchange = () => loadPhoto(input.files[0]);
    btn.ondragover = e => { e.preventDefault(); btn.classList.add('over'); };
    btn.ondragleave = () => btn.classList.remove('over');
    btn.ondrop = e => { e.preventDefault(); loadPhoto(e.dataTransfer.files[0]); };
    const wrapDiv = el('div', {className:'field'}, el('div', {className:'lab', textContent:'Photo'}), btn, input);
    if (s.photo) {
      const z = el('input', {type:'range', id:'zoom', min:1, max:4, step:.01, value:s.zoom});
      z.oninput = () => { s.zoom = +z.value; changed(); };
      const rm = el('button', {type:'button', className:'link', textContent:'Remove'});
      rm.onclick = () => { s.photo = null; buildForm(); changed(); };
      wrapDiv.append(el('div', {className:'zoom'}, el('label', {htmlFor:'zoom', textContent:'Zoom'}), z, rm));
    }
    form.append(wrapDiv);
  }
  const vals = valuesFor(slide);
  for (const x of fieldsFor(slide)) {
    const id = 'f-' + x.id, count = el('span', {textContent:`${(vals[x.id]||'').length}/${x.max}`});
    const input = el(x.area ? 'textarea' : 'input', {id, maxLength:x.max, value:vals[x.id] || '', placeholder:x.sample});
    if (x.area) input.rows = x.max > 100 ? 4 : 2; else input.type = 'text';
    input.oninput = () => { vals[x.id] = input.value; count.textContent = `${input.value.length}/${x.max}`; changed(); };
    form.append(el('div', {className:'field'}, el('label', {htmlFor:id}, x.label, count), input));
  }
  if (t.multi) {
    const add = el('button', {type:'button', textContent:'Add slide', disabled:s.slides.length >= 8});
    add.onclick = () => { s.slides.splice(slide, 0, {}); slide++; refresh(); save(); };
    const del = el('button', {type:'button', textContent:'Delete this slide', disabled:slide === 0 || s.slides.length === 1});
    del.onclick = () => { s.slides.splice(slide-1, 1); slide = Math.min(slide, s.slides.length); refresh(); save(); };
    form.append(el('div', {className:'row'}, add, del));
  }
  const clear = el('button', {type:'button', className:'link', textContent:'Start over'});
  clear.onclick = () => {
    s.values = Object.fromEntries((t.fields||[]).map(x => [x.id, x.value||'']));
    if (t.multi) s.slides = [{}, {}];
    s.photo = null; slide = 0; refresh(); save();
  };
  form.append(el('div', {className:'row'}, clear));
}
function refresh() {
  const t = TEMPLATES[cur];
  [...$('picker').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.k === cur));
  $('slides').hidden = !t.multi; $('dlAll').hidden = !t.multi;
  if (t.multi) $('slides').replaceChildren(...Array.from({length:total()}, (_,i) => {
    const b = el('button', {type:'button', textContent: i ? String(i) : 'Cover'});
    b.setAttribute('aria-pressed', i === slide);
    b.onclick = () => { slide = i; refresh(); };
    return b;
  }));
  $('dl').textContent = t.multi ? 'Download this slide' : 'Download PNG';
  $('msg').textContent = '';
  buildForm(); update();
}
function loadPhoto(file) {
  if (!file) return;
  const url = URL.createObjectURL(file), key = cur;
  img(url).then(i => { Object.assign(state[key], {photo:i, zoom:1, ox:0, oy:0}); buildForm(); changed(); })
    .catch(() => $('msg').textContent = 'That file could not be opened. Try a JPG or PNG.')
    .finally(() => URL.revokeObjectURL(url));
}

/* ---------- photo positioning ---------- */
let last = null;
canvas.onpointerdown = e => { if (!state[cur].photo) return; last = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); };
canvas.onpointermove = e => {
  if (!last) return;
  const k = W / canvas.getBoundingClientRect().width, s = state[cur];
  s.ox += (e.clientX-last[0])*k; s.oy += (e.clientY-last[1])*k; last = [e.clientX, e.clientY]; update();
};
canvas.onpointerup = canvas.onpointercancel = () => last = null;
canvas.onkeydown = e => {
  const m = {ArrowLeft:[-12,0], ArrowRight:[12,0], ArrowUp:[0,-12], ArrowDown:[0,12]}[e.key];
  if (m && state[cur].photo) { e.preventDefault(); state[cur].ox += m[0]; state[cur].oy += m[1]; update(); }
};

/* ---------- export ---------- */
function problem(indexes) {          // never let sample text get posted
  const t = TEMPLATES[cur];
  if (t.photo === 'req' && !state[cur].photo) return {say:'Add a photo first.', i:slide, id:'drop'};
  for (const i of indexes) {
    const x = fieldsFor(i).find(x => x.req && !(valuesFor(i)[x.id]||'').trim());
    if (x) return {say:`Fill in "${x.label}"${t.multi ? (i ? ` on slide ${i}` : ' on the cover') : ''}.`, i, id:'f-'+x.id};
    if (render(document.createElement('canvas'), i)) return {say:'Shorten the text that does not fit.', i};
  }
}
function stop(p) { slide = p.i; refresh(); $('msg').textContent = p.say; if (p.id) $(p.id)?.focus(); }
const slug = () => {
  const v = state[cur].values, base = v.name || v.title || v.big || '';
  const s = base.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,40);
  return ['venture-built', cur, s].filter(Boolean).join('-') + (H === 1080 ? '-square' : '');
};
const png = i => new Promise(ok => { const c = document.createElement('canvas'); render(c, i); c.toBlob(ok, 'image/png'); });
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

/* ---------- start ---------- */
for (const [k,t] of Object.entries(TEMPLATES)) {
  const b = el('button', {type:'button'}, el('b', {textContent:t.name}), el('small', {textContent:t.hint}));
  b.dataset.k = k;
  b.onclick = () => { cur = k; slide = 0; refresh(); };
  $('picker').append(b);
}
[...$('sizes').children].forEach(b => b.onclick = () => {
  H = +b.dataset.h;
  [...$('sizes').children].forEach(x => x.setAttribute('aria-pressed', x === b));
  update();
});
assets.then(refresh).catch(() => $('msg').textContent = 'Some brand files did not load. Refresh the page.');
