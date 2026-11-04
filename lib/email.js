// Sending email through Resend (https://resend.com). Nothing here ever throws: if email isn't
// set up, or Resend is down, the caller gets {ok:false, reason} and carries on.
//
// Needs two environment variables in Vercel:
//   RESEND_API_KEY  the API key from Resend (starts with "re_")
//   EMAIL_FROM      who the email is from, on your verified domain,
//                   e.g.  Venture Built <hello@venturebuiltclub.com>
// Optional:
//   SITE_URL        the hub's address for links in emails (default https://hub.venturebuiltclub.com)

const SITE_URL = () => (process.env.SITE_URL || 'https://hub.venturebuiltclub.com').replace(/\/+$/, '');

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

module.exports = { sendEmail, emailConfigured, layout, esc, SITE_URL };
