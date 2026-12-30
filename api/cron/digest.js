const { getPool } = require('../../backend/db');
const { sendDigestBatch } = require('../../backend/ehub/engagement');
const { flushAnnouncementEmails } = require('../../backend/ehub/updates');
const { checkStreaksForNudgesAndMilestones } = require('../../backend/ehub/streak');
const { notifyNew: matchNotify } = require('../../backend/ehub/matches');

// Weekly digest, run by Vercel Cron (see vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>"
// when the CRON_SECRET environment variable is set; without that variable this refuses every call.
module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  try {
    // Runs every morning. Updates that did not fit under yesterday's email limit go out first; the weekly digest runs on Monday and Tuesday.
    const updates = await flushAnnouncementEmails(getPool()).catch(() => ({ ok: false }));
    const day = new Date().getUTCDay();
    const digest = (day === 1 || day === 2) ? await sendDigestBatch(getPool(), {}) : { ok: true, skipped: 'not a digest day' };
    const streaks = await checkStreaksForNudgesAndMilestones(getPool()).catch((e) => ({ error: e && e.message }));
    const matches = await matchNotify(getPool()).catch((e) => ({ error: e && e.message }));
    return res.status(200).json({ updates, digest, streaks, matches });
  } catch (e) {
    console.error('[cron/digest]', e && e.message);
    return res.status(500).json({ error: 'Digest failed' });
  }
};
