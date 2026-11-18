const { sendEmailBatch, emailConfigured, layout, esc, SITE_URL } = require('../email');
const push = require('../push');

// Tells the admins when a member leaves the Club or a Cohort on their own: a phone alert (if they turned alerts on)
// and an email. Best-effort: it never throws, so leaving is never held up by a notification problem.
// Admins reached: every chapter admin of that chapter, and every super admin.
async function notifyAdminsOfLeave(pool, { userId, cohortIds, note }) {
  try {
    const u = (await pool.query('SELECT first_name, last_name, chapter_id FROM users WHERE id = $1', [userId])).rows[0];
    if (!u) return { sent: 0 };
    let suspended = '';
    try { await pool.query('SELECT suspended_at FROM users LIMIT 0'); suspended = ' AND suspended_at IS NULL'; } catch (e) {}
    const admins = (await pool.query(
      `SELECT id, email, first_name FROM users WHERE (role = 'super_admin' OR (role = 'chapter_admin' AND chapter_id = $1)) ${suspended}`, [u.chapter_id])).rows;
    if (!admins.length) return { sent: 0 };
    const cohorts = (cohortIds && cohortIds.length)
      ? (await pool.query('SELECT name FROM cohorts WHERE id = ANY($1::uuid[])', [cohortIds])).rows.map(r => r.name).join(', ') : 'the Club or a Cohort';
    const name = `${u.first_name || ''} ${u.last_name || ''}`.trim() || 'A member';
    const reason = note ? String(note).slice(0, 300) : '';

    await push.notify(pool, admins.map(a => a.id), { title: 'A member left', body: `${name} left ${cohorts}${reason ? ': ' + reason : ''}`, url: '/admin/', tag: `leave-${userId}` });

    let emailed = 0;
    if (emailConfigured()) {
      const when = new Date().toLocaleString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });
      const html = layout({
        heading: 'A member left',
        bodyHtml: `<p style="margin:0 0 10px;"><b>${esc(name)}</b> left <b>${esc(cohorts)}</b> on their own.</p>
          ${reason ? `<p style="margin:0 0 10px;">Their reason: &ldquo;${esc(reason)}&rdquo;</p>` : '<p style="margin:0 0 10px;color:#6b7268;">They did not give a reason.</p>'}
          <p style="margin:0;color:#6b7268;">${esc(when)} (Lagos time). They are back in Community. You can see this under Members &rarr; Withdrawn members, and add them back if it was a mistake.</p>`,
        buttonText: 'Open the admin panel', buttonUrl: `${SITE_URL()}/admin/`,
        footer: 'You get this because you are an admin of this hub.',
      });
      const text = `${name} left ${cohorts} on their own.\n${reason ? 'Reason: ' + reason + '\n' : 'No reason given.\n'}${when} (Lagos). See Members > Withdrawn members in the admin panel: ${SITE_URL()}/admin/`;
      const r = await sendEmailBatch(admins.filter(a => a.email).map(a => ({ to: a.email, subject: `${name} left ${cohorts}`, html, text })));
      if (r.ok) emailed = r.sent;
    }
    return { sent: admins.length, emailed };
  } catch (e) { console.error('[leave alert]', e && e.message); return { sent: 0 }; }
}

module.exports = { notifyAdminsOfLeave };
