'use strict';
/* The template library: each entry below is one template. See README.md to add another. */
const W = 1080, M = 108;
const C = {built:'#00B465', forest:'#004D2A', night:'#040A07', mint:'#4FE0AC', field:'#2FBD8E', paper:'#F0FCF6', slate:'#4C5E55', line:'#D3E7DD'};
const HANDLE = 'venturebuiltclub.com';
const D = 'VB Display', B = 'VB Body';

/* ---------- templates: layout and colour are fixed here; members only fill fields ---------- */
const f = (id, label, sample, max, extra={}) => ({id, label, sample, max, ...extra});
const TEMPLATES = {
  speaker: {category:'Events', name:'Speaker flyer', hint:'Sessions and webinars',
    note:'Only post a speaker once they have confirmed in writing.',
    fields:[
      f('series','Series','Investor Series',28,{value:'Investor Series'}),
      f('title','Session title','Is your problem worth backing?',80,{area:true,req:true}),
      f('name','Speaker name','Speaker Name',34,{req:true}),
      f('role','Role and company','Role, Company',52),
      f('date','Date','Saturday 9 January',30,{req:true,group:'When and where'}),
      f('time','Time (WAT)','4:00pm WAT',20,{req:true,group:'When and where'}),
      f('where','Where (empty shows Online)','Online',30,{group:'When and where'})],
    photo:'opt', draw:drawSpeaker},
  class: {category:'Events', name:'Class post', hint:'One or two speakers', portrait:true,
    note:"Only post a speaker once they have confirmed in writing. No photo? Their initials are used.",
    fields:[
      f('speakers','Speakers','1',1,{value:'1',type:'choice',options:[['1','One speaker'],['2','Two speakers']]}),
      f('series','Series','Investor Series',26,{value:'Investor Series'}),
      f('title','Class title',"Is Your Problem Worth an Investor's Attention?",70,{area:true,req:true}),
      f('name','Speaker name','Speaker Name',34,{req:true}),
      f('role','Speaker role','Investment Associate',34),
      f('name2','Second speaker name','Speaker Name',34,{req:true,two:true,group:'Second speaker'}),
      f('role2','Second speaker role','Speaker role',34,{two:true,group:'Second speaker'}),
      f('date','Date','2027-01-06',10,{req:true,type:'date',group:'When and where'}),
      f('time','Time','4:30PM',10,{req:true,group:'When and where'}),
      f('venue','Venue (empty shows Online)','Opolo Hub',16,{group:'When and where'}),
      f('link','Meeting link (optional)','meet.google.com/abc-defg-hij',48,{group:'When and where'}),
      f('about','What to expect','Say what the speaker will walk us through, what people will learn and why it matters to them.',240,{area:true})],
    photo:'opt', draw:drawClass},
  announce: {category:'Announcements', name:'Announcement', hint:'Deadlines and changes',
    note:'Deadline posts lead with the deadline. Say Club track or Cohort track.',
    fields:[
      f('label','Label','Cohort track',28),
      f('top','Headline, first line','Applications close',40),
      f('big','Headline, the big part','Saturday',34,{req:true,area:true}),
      f('body','Details','Tell people what is happening, who it is for and what to do next.',220,{area:true}),
      f('action','What to do','Apply at venturebuiltclub.com',44)],
    draw:drawAnnounce},
  welcome: {category:'People', name:'Welcome', hint:'Team and founder spotlight',
    fields:[
      f('kicker','Top line','Welcome to the team',34,{value:'Welcome to the team'}),
      f('name','Full name','Ada Okafor',34,{req:true}),
      f('role','Role','Head of Community',44),
      f('line','One line about them','',110,{area:true})],
    photo:'opt', draw:drawWelcome},
  quote: {category:'Teaching', name:'Quote', hint:'Founder words',
    note:'Check the quote against its source before you post it.',
    fields:[
      f('quote','Quote','Paste the exact words here.',220,{req:true,area:true}),
      f('name','Who said it','Founder Name',34,{req:true}),
      f('role','Their role','Founder, Company',52)],
    photo:'opt', draw:drawQuote},
  carousel: {category:'Teaching', name:'Carousel', hint:'Cover plus teaching slides', multi:true,
    cover:[
      f('label','Label','Founder basics',28),
      f('top','Headline, first line','Before you build,',40),
      f('big','Headline, the big part','talk to 10 people',44,{req:true,area:true}),
      f('sub','Line under the headline','',90,{area:true})],
    slide:[
      f('head','Slide heading','One idea per slide',60,{req:true,area:true}),
      f('body','Slide text','Explain it the way you would to a friend. Short sentences.',260,{area:true})],
    draw:drawCarousel},
};

/* ---------- assets ---------- */
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const A = {};
const assets = Promise.all([
  ...['full','white','night'].map(n => img(`/brand/assets/logos/venture-built-${n}.svg`).then(i => A[n] = i)),
  img('/brand/assets/textures/wave-white.png').then(i => A.wave = i),
  img('/templates/assets/class-background.jpg').then(i => A.classBg = i),
  img('/templates/assets/class-circles.png').then(i => A.circles = i),
  img('/templates/assets/class-footer.svg').then(i => A.footer = i),
  document.fonts.load(`800 40px "${D}"`), document.fonts.load(`300 40px "${D}"`),
  document.fonts.load(`500 30px "${B}"`), document.fonts.load(`700 30px "${B}"`),
  document.fonts.load(`800 30px "${D}"`, '₦'), document.fonts.load(`500 30px "${B}"`, '₦'),
]);

/* ---------- drawing helpers ---------- */
let g, overflow = false, sampling = false;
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
/* max is deliberately generous: short text grows to fill its box, long text shrinks. */
function fit(text, {w=500, fam=B, max, min, width, height, lh=1.2, ls=0, balance=false}) {
  let size = max, lines;
  for (;; size -= 2) {
    g.font = font(w, size, fam); g.letterSpacing = size*ls + 'px';
    lines = wrap(text, width);
    const whole = String(text).split(/\s+/).every(word => g.measureText(word).width <= width);
    if ((whole && lines.length * size * lh <= height) || size <= min) break;
  }
  if (balance && lines.length > 1) {      // even out the lines, so no word is left on its own
    let lo = width/2, hi = width;
    for (let i = 0; i < 9; i++) { const m = (lo+hi)/2; wrap(text, m).length > lines.length ? lo = m : hi = m; }
    const even = wrap(text, hi);
    if (even.join(' ') === lines.join(' ')) lines = even;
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
const initials = name => String(name).split(/\s+/).filter(Boolean).map(p => p[0]).filter((c,i,a) => i === 0 || i === a.length-1).join('').toUpperCase();
function photo(x, y, w, h, r, tone, circle, n='', name='') {     // n='2' is a template's second photo
  const st = state[cur], s = {get photo(){return st['photo'+n]}, get zoom(){return st['zoom'+n]||1},
    get ox(){return st['ox'+n]||0}, set ox(v){st['ox'+n]=v}, get oy(){return st['oy'+n]||0}, set oy(v){st['oy'+n]=v}};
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
  } else if (!sampling && initials(name)) {
    g.fillStyle = tone[0]; g.fillRect(x,y,w,h);
    g.font = font(800, Math.round(Math.min(w,h)*.42), D); g.letterSpacing = '0px'; g.fillStyle = tone[2] || C.forest;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(initials(name), x+w/2, y+h/2);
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
  const tall = H === 1350, inner = W-2*M, dark = ['#0E2B20','#17452F','#4FE0AC'];
  if (v.series) chip(v.series, M, 178, C.mint, C.night);
  const title = fit(v.title, {w:800, fam:D, max:tall?220:150, min:38, width:inner, height:tall?290:200, lh:1.04, ls:-.03, balance:true});
  const y = put(title, M, v.series ? 274 : 196, '#fff');
  const barY = H-190, tw = tall ? inner : inner-426;
  const n = fit(v.name, {w:800, fam:D, max:64, min:30, width:tw, height:tall?72:150, lh:1.1, ls:-.02, balance:true});
  const role = v.role ? fit(v.role, {w:500, max:34, min:20, width:tw, height:tall?80:110}) : null;
  const below = n.h + (role ? role.h+6 : 0);
  if (tall) {
    const py = y+32, ph = barY-py-below-52;
    photo(M, py, inner, ph, 16, dark, false, '', v.name);
    const ny = put(n, M, py+ph+24, '#fff');
    if (role) put(role, M, ny+6, C.mint);
  } else {
    const py = y+28, ph = barY-py-28, pw = 390;
    photo(M, py, pw, ph, 16, dark, false, '', v.name);
    const ny = put(n, M+pw+36, py+ph-below-6, '#fff');
    if (role) put(role, M+pw+36, ny+6, C.mint);
  }
  box(M, barY, inner, 84, 8, C.built);
  const t = fit([v.date, v.time, v.where || 'Online'].filter(Boolean).join('  ·  '), {w:700, max:34, min:20, width:inner-40, height:68, lh:1.15, balance:true});
  put(t, W/2, barY+42-t.h/2, C.night, 'center');
  handle('#BFE8D4');
}
/* Class post: recreated from the design team's artwork, 1080 x 1350 only. One speaker is the default;
   the two-speaker layout has its own measurements. */
let forestLogo;
function camera(x, cy, s, color) {      // plain camera mark
  box(x, cy-s/2, s, s, s*.2, color);
  g.beginPath(); g.moveTo(x+s+1,cy); g.lineTo(x+s*1.5,cy-s*.46); g.lineTo(x+s*1.5,cy+s*.46); g.fill();
}
function drawClass(v) {
  const two = v.speakers === '2';
  const L = two
    ? {frames:[155,417], fw:233, top:462, h:278, inset:17, pt:16, name:23, role:16, gap:19, card:674, cw:228, tx:728, rows:[93,135,162,189], day:46, date:35,
       dot:[899,4,28.5,20], venue:{y:763, w:233, h:63, size:24}, arm:[918,958,661,805], dx:-22, pill:-8}
    : {frames:[240], fw:255, top:455, h:304, inset:19, pt:18, name:24, role:17, gap:20, card:527, cw:248, tx:584, rows:[102,149,177,207], day:50, date:38,
       dot:[772,5,31,22], venue:{y:784, w:254, h:68, size:26}, arm:[793,838,672,830], dx:0, pill:0};
  const ink = '#003322', teal = '#34C192', mint = '#A1F4D6';
  const line = (w, color) => { g.lineWidth = w; g.strokeStyle = color; g.stroke(); };
  const rule = (x1, y1, x2, y2, w, color) => { g.beginPath(); g.moveTo(x1,y1); g.lineTo(x2,y2); line(w, color); };
  const mid = (str, x, cy, color, opts, align) => { const t = fit(str, opts); put(t, x, cy-t.h/2, color, align); return t; };

  g.drawImage(A.classBg, 0, 0, W, 1350);
  g.drawImage(A.circles, W-A.circles.width, 0);
  g.drawImage(A.footer, 0, H-38, W, 38);
  if (!forestLogo) {
    forestLogo = Object.assign(document.createElement('canvas'), {width:556, height:135});
    const c = forestLogo.getContext('2d');
    c.drawImage(A.white, 0, 0, 556, 135); c.globalCompositeOperation = 'source-in'; c.fillStyle = ink; c.fillRect(0,0,556,135);
  }
  g.drawImage(forestLogo, 121, 88, 139, 139*135/556);

  // With less to say, the speaker block moves down and the title gets the room.
  const k = v.about ? 1 : two ? 1.1 : v.link ? 1.18 : 1.32;
  const dy = v.about ? 0 : v.link ? 90 : 150;       // how much further the title may reach
  if (v.series) {
  const tagY = 171, tag = fit(v.series, {w:700, max:25, min:18, width:620, height:32});
  g.font = font(700, tag.size, B);
  const tw = g.measureText(tag.lines[0]).width + 34;
  g.beginPath(); g.moveTo(166,tagY); g.lineTo(166+tw,tagY); g.lineTo(166+tw+19,tagY+24.5); g.lineTo(166+tw,tagY+49); g.lineTo(166,tagY+49);
  g.fillStyle = mint; g.fill();
  put(tag, 182, tagY+24.5-tag.h/2, ink);
  }

  const from = v.series ? 238 : 182, room = 432 + dy - from;
  const title = fit(v.title, {w:700, fam:D, max:200, min:36, width:790, height:room, lh:1.02, ls:-.012, balance:true});
  put(title, 165, from + (room-title.h)/2, ink);

  const {h, fw, top} = L, end = top+h;
  g.save();
  if (k !== 1) { g.translate(540, top+dy); g.scale(k, k); g.translate(two ? -554 : -536, -top); }
  L.frames.forEach((x, k) => {
    const n2 = k ? '2' : '';
    g.beginPath(); g.rect(x, top, fw, h); line(2, teal);
    g.fillStyle = teal; for (const [cx,cy] of [[x,top],[x+fw,top],[x,end],[x+fw,end]]) g.fillRect(cx-5.5, cy-5.5, 11, 11);
    photo(x+L.inset, top+L.pt, fw-2*L.inset-1, h-2*L.pt-1, 0, ['#C3F0DC','#8FD6B5',ink], false, n2, v['name'+n2]);
    const ny = end + L.gap, tw = two ? fw+4 : 256;
    const n = fit(v['name'+n2], {w:700, max:L.name+4, min:17, width:tw, height:60, lh:1.04});
    put(n, x+1, ny, '#1A1A1A');
    if (v['role'+n2]) put(fit(v['role'+n2], {w:400, max:L.role+2, min:13, width:tw, height:28}), x+1, ny+n.h+8, '#1A1A1A');
  });

  g.beginPath(); g.roundRect(L.card, top, L.cw, h, 14); line(3, teal);
  const d = new Date((v.date || '') + 'T12:00:00Z'), ok = !isNaN(d);
  const day = ok ? d.toLocaleDateString('en-GB', {weekday:'short', timeZone:'UTC'}).slice(0,3).toUpperCase() : '';
  const dm = ok ? String(d.getUTCDate()).padStart(2,'0') + '-' + d.toLocaleDateString('en-US', {month:'short', timeZone:'UTC'}).toUpperCase() : '';
  const one = {max:L.date, min:22, width:L.cw-68, height:46};
  mid(day, L.tx, top+L.rows[0], '#1A1A1A', {...one, w:800, max:L.day, height:60});
  mid(dm, L.tx, top+L.rows[1], '#1A1A1A', {...one, w:400});
  rule(L.tx+1, top+L.rows[2], L.tx+(two?118:131), top+L.rows[2], 3, ink);
  mid(v.time.toUpperCase(), L.tx, top+L.rows[3], '#1A1A1A', {...one, w:400});

  const [bx, bo, outer, inner] = L.dot, by0 = top+bo;
  g.beginPath(); g.arc(bx, by0, outer, 0, 7); g.fillStyle = '#E3FCF0'; g.fill(); line(2, teal);
  const ball = g.createRadialGradient(bx+8, by0-9, 3, bx, by0, inner+2);
  ball.addColorStop(0,'#3CE8B0'); ball.addColorStop(.35,'#1BCB95'); ball.addColorStop(1,'#12875F');
  g.beginPath(); g.arc(bx, by0, inner, 0, 7); g.fillStyle = ball; g.fill();

  const place = v.venue || 'Online', online = /online|virtual|zoom|meet/i.test(place);
  {
    const {y:vy, w, h:vh, size} = L.venue;
    box(L.card, vy, w, vh, 8, mint);
    const t = fit(place, {w:700, max:size, min:17, width:w-64, height:34});
    g.font = font(700, t.size, B);
    const lead = online ? 44 : 34;
    const x = L.card + w/2 - (g.measureText(t.lines[0]).width + lead)/2, cy = vy+vh/2;
    if (online) camera(x, cy, 22, '#1A1A1A');
    else {
      g.beginPath(); g.arc(x+11, cy-3, 9, Math.PI*.82, Math.PI*2.18); g.lineTo(x+11, cy+13); g.closePath(); g.fillStyle = '#1A1A1A'; g.fill();
      g.beginPath(); g.arc(x+11, cy-3, 3.2, 0, 7); g.fillStyle = mint; g.fill();
    }
    put(t, x+lead, cy-t.h/2, '#1A1A1A');
    const [x1, x2, y1, y2] = L.arm;
    g.beginPath(); g.moveTo(x1,y1); g.arcTo(x2,y1,x2,y2,14); g.arcTo(x2,y2,x1,y2,14); g.lineTo(x1,y2); line(3, teal);
  }
  g.restore();

  const dx = L.dx;
  if (v.about) {
    const wy = 885;
    box(173+dx, wy, 225, 57, 6, mint);
    mid('What to expect', 199+dx, wy+28.5, '#000', {w:700, max:22, min:22, width:200, height:30});
    rule(400+dx, wy+29, 903+dx, wy+29, 2, teal);
    const body = fit(v.about, {w:500, max:34, min:17, width:720, height:v.link ? 165 : 300, lh:1.45});
    const by = 966, first = by + body.size*body.lh/2;
    g.beginPath(); g.moveTo(173+dx,first-11); g.lineTo(181+dx,first); g.lineTo(173+dx,first+11); g.fillStyle = teal; g.fill();
    put(body, 199+dx, by, '#000');
  }

  if (v.link) {
    const py = 1147;
    box(152+L.pill, py, 776, 78, 39, mint);
    const label = /meet\.google\./i.test(v.link) ? 'Google meet: ' : 'Join: ';
    const t = fit(label + v.link.replace(/^https?:\/\//,''), {w:700, max:26, min:16, width:670, height:36});
    g.font = font(700, t.size, B); g.letterSpacing = '0px';
    const x = 540 + L.pill - (g.measureText(t.lines[0]).width + 52)/2, cy = py+39;
    camera(x, cy, 26, ink);
    put(t, x+52, cy-t.h/2, '#1A1A1A');
  }
}
function drawAnnounce(v) {
  background('green');
  const tall = H === 1350, inner = W-2*M, pad = 48, bare = !v.body;
  if (v.label) chip(v.label, M, 190, C.night, C.mint);
  const top = v.top ? fit(v.top, {w:300, fam:D, max:tall?(bare?110:96):(bare?80:68), min:36, width:inner, height:tall?(bare?230:170):(bare?120:80), lh:1.05, ls:-.02, balance:true}) : null;
  const big = fit(v.big, {w:800, fam:D, max:tall?(bare?320:250):(bare?260:150), min:56, width:inner, height:tall?(bare?560:310):(bare?360:200), lh:1, ls:-.035, balance:true});
  const headH = (top ? top.h+4 : 0) + big.h;
  const from = v.label ? 286 : 200, end = H-130;
  let y = bare ? from + Math.max(0, (end - from - (v.action ? 128 : 0) - headH)/2) : from + 6;
  if (top) y = put(top, M, y, C.night) + 4;
  y = put(big, M, y, C.night);
  const actionH = v.action ? 84 : 0;
  if (!bare) {
    const cy = y+44, ch = end-cy;
    box(M, cy, inner, ch, 16, C.paper);
    const space = ch - 2*pad - (actionH ? actionH+32 : 0);
    const body = fit(v.body, {w:500, max:68, min:22, width:inner-2*pad, height:space, lh:1.35});
    put(body, M+pad, cy+pad+Math.max(0, (space-body.h)/2), C.night);
  }
  if (v.action) {
    const bx = bare ? M : M+pad, bw = bare ? inner : inner-2*pad, ay = bare ? end-84 : end-pad-84;
    box(bx, ay, bw, 84, 8, C.forest);
    const a = fit(v.action, {w:700, max:34, min:20, width:bw-40, height:44});
    put(a, W/2, ay+42-a.h/2, '#fff', 'center');
  }
  handle(C.night); blocks(C.forest);
}
function drawWelcome(v) {
  background('light');
  const tall = H === 1350, inner = W-2*M;
  let y = 184;
  if (v.kicker) y = text(v.kicker, M, y, C.forest, {w:300, fam:D, max:tall?70:56, min:30, width:inner, height:80, lh:1.15, ls:-.02});
  y = text(v.name, M, y, C.night, {w:800, fam:D, max:tall?240:130, min:44, width:inner, height:tall?250:130, lh:1.04, ls:-.035, balance:true});
  if (v.role) chip(v.role, M, y+18, C.mint, C.night);
  const line = v.line ? fit(v.line, {w:500, max:40, min:22, width:inner, height:tall?110:80, lh:1.35}) : null;
  const py = y + (v.role ? 116 : 34), end = H-112 - (line ? line.h+24 : 0);
  photo(M, py, inner, end-py, 16, ['#C3F0DC','#8FD6B5',C.forest], false, '', v.name);
  if (line) put(line, M, end+24, C.night);
  handle(C.forest);
}
function drawQuote(v) {
  background('dark');
  const tall = H === 1350, inner = W-2*M;
  g.fillStyle = C.built;           // quote mark cut from two blocks
  for (const x of [M, M+70]) { g.beginPath(); g.moveTo(x+24,196); g.lineTo(x+58,196); g.lineTo(x+34,272); g.lineTo(x,272); g.fill(); }
  const who = state[cur].photo, footY = H-270;
  const q = fit(v.quote, {w:700, fam:D, max:tall?240:160, min:36, width:inner, height:footY-360, lh:1.1, ls:-.025, balance:true});
  put(q, M, 320 + Math.max(0, (footY-360-q.h)/2), '#fff');
  g.fillStyle = C.forest; g.fillRect(M, footY, inner, 3);
  const x = who ? M+164 : M, tw = who ? inner-164 : inner;
  if (who) photo(M, footY+36, 132, 132, 0, [], true);
  const n = fit(v.name, {w:800, fam:D, max:46, min:28, width:tw, height:56, lh:1.2});
  const r = v.role ? fit(v.role, {w:500, max:30, min:20, width:tw, height:80}) : null;
  const ny = put(n, x, footY+102-(n.h+(r ? r.h : 0))/2, '#fff');
  if (r) put(r, x, ny, C.mint);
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
    const top = v.top ? fit(v.top, {w:300, fam:D, max:tall?104:80, min:40, width:inner, height:tall?220:170, lh:1.05, ls:-.02, balance:true}) : null;
    const big = fit(v.big, {w:800, fam:D, max:tall?310:210, min:60, width:inner, height:tall?500:320, lh:1, ls:-.035, balance:true});
    const sub = v.sub ? fit(v.sub, {w:500, max:44, min:24, width:inner, height:tall?160:100, lh:1.4}) : null;
    const all = (v.label ? 104 : 0) + (top ? top.h+6 : 0) + big.h + (sub ? sub.h+34 : 0);
    let y = 170 + Math.max(0, (H-280-all)/2);
    if (v.label) { chip(v.label, M, y, C.mint, C.night); y += 104; }
    if (top) y = put(top, M, y, '#fff') + 6;
    y = put(big, M, y, C.mint);
    if (sub) put(sub, M, y+34, '#fff');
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
  const bare = !v.body, gap = bare ? 0 : 80;
  const h = fit(v.head, {w:800, fam:D, max:tall?(bare?260:150):(bare?200:110), min:40, width:inner-2*pad, height:bare?ch-2*pad:(tall?400:250), lh:1.05, ls:-.03, balance:true});
  const b = bare ? null : fit(v.body, {w:500, max:64, min:26, width:inner-2*pad, height:ch-2*pad-h.h-gap, lh:1.4});
  let y = put(h, M+pad, cy + (ch - h.h - gap - (b ? b.h : 0))/2, C.night);
  if (b) { g.fillStyle = C.built; g.fillRect(M+pad, y+37, 120, 6); put(b, M+pad, y+80, C.night); }
  handle(C.night); blocks(C.forest);
}

