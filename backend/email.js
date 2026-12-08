// Sending email through Resend (https://resend.com). Nothing here ever throws: if email isn't
// set up, or Resend is down, the caller gets {ok:false, reason} and carries on.
//
// Needs two environment variables in Vercel:
//   RESEND_API_KEY  the API key from Resend (starts with "re_")
//   EMAIL_FROM      who the email is from, on your verified domain,
//                   e.g.  Venture Built <hello@venturebuiltclub.com>
// Optional:
//   SITE_URL        the hub's address for links in emails (default https://hub.venturebuiltclub.com)

// Tolerates a bare address (hub.example.com): https:// is added if you left it off.
const SITE_URL = () => { const v = String(process.env.SITE_URL || 'https://hub.venturebuiltclub.com').trim().replace(/\/+$/, ''); return /^https?:\/\//i.test(v) ? v : 'https://' + v; };

function emailConfigured() {
  return !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// A simple, branded wrapper so every email looks the same.
function layout({ heading, bodyHtml, buttonText, buttonUrl, footer }) {
  return `<!doctype html><html><body style="margin:0;background:#f4f6f3;font-family:Arial,Helvetica,sans-serif;color:#0a0a0a;">
  <div style="max-width:520px;margin:0 auto;padding:28px 16px;">
    <div style="font-size:17px;font-weight:800;margin-bottom:16px;">Venture Built <span style="color:#2da863;">Club</span></div>
    <div style="background:#ffffff;border-radius:14px;padding:26px 24px;">
      <h1 style="font-size:20px;margin:0 0 12px;">${esc(heading)}</h1>
      <div style="font-size:15px;line-height:1.6;color:#2b2f2c;">${bodyHtml}</div>
      ${buttonUrl ? `<p style="margin:22px 0 6px;"><a href="${esc(buttonUrl)}" style="background:#3ebd79;color:#04140e;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;display:inline-block;">${esc(buttonText)}</a></p>
      <p style="font-size:12.5px;color:#6b7268;word-break:break-all;">Or paste this link into your browser:<br>${esc(buttonUrl)}</p>` : ''}
    </div>
    <p style="font-size:12.5px;color:#6b7268;line-height:1.5;margin:14px 6px;">${footer || ''}</p>
  </div></body></html>`;
}

async function sendEmail({ to, subject, html, text }) {
  if (!emailConfigured()) return { ok: false, reason: 'not_configured' };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, html, text }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.error('[email] Resend refused the email', res.status, body.slice(0, 300));
      return { ok: false, reason: 'provider_error', status: res.status };
    }
    return { ok: true };
  } catch (e) {
    console.error('[email] could not reach Resend', e && e.message);
    return { ok: false, reason: 'network' };
  }
}

// Many emails in ONE request (Resend allows up to 100). Each item is {to, subject, html, text}. Returns {ok} for the
// whole batch; on failure nothing was sent, so the caller can try again later.
async function sendEmailBatch(list) {
  if (!emailConfigured()) return { ok: false, reason: 'not_configured' };
  if (!list.length) return { ok: true, sent: 0 };
  try {
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(list.slice(0, 100).map(m => ({ from: process.env.EMAIL_FROM, to: [m.to], subject: m.subject, html: m.html, text: m.text }))),
    });
    if (!res.ok) { const body = await res.text().catch(() => ''); console.error('[email] Resend refused the batch', res.status, body.slice(0, 300)); return { ok: false, reason: 'provider_error', status: res.status }; }
    return { ok: true, sent: Math.min(list.length, 100) };
  } catch (e) { console.error('[email] could not reach Resend', e && e.message); return { ok: false, reason: 'network' }; }
}

// The eye-catching layout for updates: dark brand header, a bold tag, a big headline, one big button.
function catchyLayout({ preheader, tag, tagEmoji, greeting, headline, bodyHtml, extraHtml, buttonText, buttonUrl, moreUrl, footer }) {
  return `<!doctype html><html><body style="margin:0;background:#0b1f17;font-family:Arial,Helvetica,sans-serif;color:#0a0a0a;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader || '')}</div>
  <div style="max-width:560px;margin:0 auto;padding:28px 14px 22px;">
    <div style="font-size:19px;font-weight:800;color:#ffffff;margin:0 4px 16px;letter-spacing:-0.01em;">Venture Built <span style="color:#3ebd79;">Club</span></div>
    <div style="background:#ffffff;border-radius:20px;overflow:hidden;">
      <div style="height:6px;background:linear-gradient(90deg,#3ebd79,#a6f0c6);"></div>
      <div style="padding:28px 26px 26px;">
        <span style="display:inline-block;background:#e7f8ee;color:#0f5a36;font-size:12px;font-weight:800;letter-spacing:0.12em;padding:6px 12px;border-radius:999px;">${tagEmoji ? esc(tagEmoji) + '&nbsp; ' : ''}${esc(tag)}</span>
        ${greeting ? `<div style="font-size:15px;color:#5b655e;margin:16px 0 4px;">${esc(greeting)}</div>` : ''}
        <h1 style="font-size:28px;line-height:1.2;margin:${greeting ? '0' : '16px'} 0 12px;font-weight:800;letter-spacing:-0.02em;color:#0a0a0a;">${esc(headline)}</h1>
        <div style="font-size:16px;line-height:1.6;color:#2b2f2c;">${bodyHtml}</div>
        ${extraHtml || ''}
        ${buttonUrl ? `<p style="margin:24px 0 6px;"><a href="${esc(buttonUrl)}" style="display:inline-block;background:#3ebd79;color:#04140e;text-decoration:none;font-weight:800;font-size:16px;padding:15px 30px;border-radius:999px;">${esc(buttonText || 'Open the hub')} &rarr;</a></p>` : ''}
        ${moreUrl ? `<p style="margin:14px 0 0;font-size:13.5px;"><a href="${esc(moreUrl)}" style="color:#0f5a36;font-weight:700;">See everything new on the hub</a></p>` : ''}
      </div>
    </div>
    <p style="font-size:12.5px;color:#9fb6a9;line-height:1.55;margin:16px 6px 0;">${footer || ''}</p>
  </div></body></html>`;
}

module.exports = { sendEmail, sendEmailBatch, emailConfigured, layout, catchyLayout, esc, SITE_URL };
