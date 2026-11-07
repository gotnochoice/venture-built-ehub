// "What's happening on the hub": a few public-by-design items to put in emails so a new member
// sees there is life here. Titles only, no member names, no message text, no private content.
// Never throws: any missing table or error just leaves that part out.

const { esc, SITE_URL } = require('../email');

const MAX_EACH = 3;

async function safe(pool, sql, params) {
  try { return (await pool.query(sql, params)).rows; } catch (e) { return []; }
}

async function getHighlights(pool, chapterId) {
  const events = await safe(pool,
    `SELECT title, start_date FROM events WHERE start_date > NOW() ORDER BY start_date ASC LIMIT ${MAX_EACH}`, []);
  const opportunities = chapterId ? await safe(pool,
    `SELECT title, organisation, deadline FROM opportunities
     WHERE chapter_id = $1 AND status = 'published' AND (deadline IS NULL OR deadline >= CURRENT_DATE)
     ORDER BY created_at DESC LIMIT ${MAX_EACH}`, [chapterId]) : [];
  const announcements = chapterId ? await safe(pool,
    `SELECT title FROM announcements WHERE chapter_id = $1 AND audience = 'all' ORDER BY created_at DESC LIMIT 1`, [chapterId]) : [];
  return { events, opportunities, announcements };
}

const fmtDate = (d) => {
  try { return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' }); } catch (e) { return ''; }
};

function isEmpty(h) { return !h.events.length && !h.opportunities.length && !h.announcements.length; }

function section(title, items) {
  if (!items.length) return '';
  return `<p style="margin:16px 0 6px;font-size:12.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#6b7268;">${esc(title)}</p>
  <ul style="margin:0;padding-left:18px;">${items.map(i => `<li style="margin-bottom:4px;">${i}</li>`).join('')}</ul>`;
}

// HTML block for an email body. Empty string when there is nothing to show.
function highlightsHtml(h) {
  if (!h || isEmpty(h)) return '';
  return `<div style="margin-top:22px;padding-top:6px;border-top:1px solid #e6eae4;">
    <p style="margin:14px 0 0;font-size:16px;font-weight:700;">Happening on the hub</p>
    ${section('Coming up', h.events.map(e => `${esc(e.title)} <span style="color:#6b7268;">(${esc(fmtDate(e.start_date))})</span>`))}
    ${section('New opportunities', h.opportunities.map(o => `${esc(o.title)}${o.organisation ? ` <span style="color:#6b7268;">(${esc(o.organisation)})</span>` : ''}`))}
    ${section('Latest announcement', h.announcements.map(a => esc(a.title)))}
    <p style="margin:14px 0 0;"><a href="${esc(SITE_URL())}" style="color:#1f8a52;font-weight:700;">See it all on the hub</a></p>
  </div>`;
}

// Plain-text version for the same block.
function highlightsText(h) {
  if (!h || isEmpty(h)) return '';
  const lines = ['', 'Happening on the hub'];
  if (h.events.length) lines.push('Coming up:', ...h.events.map(e => `- ${e.title} (${fmtDate(e.start_date)})`));
  if (h.opportunities.length) lines.push('New opportunities:', ...h.opportunities.map(o => `- ${o.title}${o.organisation ? ` (${o.organisation})` : ''}`));
  if (h.announcements.length) lines.push('Latest announcement:', ...h.announcements.map(a => `- ${a.title}`));
  lines.push(`See it all: ${SITE_URL()}`);
  return lines.join('\n');
}

module.exports = { getHighlights, highlightsHtml, highlightsText };
