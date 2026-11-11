const { getPool } = require('../../lib/db');
const { sendDigestBatch } = require('../../lib/ehub/engagement');

// Weekly digest, run by Vercel Cron (see vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>"
// when the CRON_SECRET environment variable is set; without that variable this refuses every call.
module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const result = await sendDigestBatch(getPool(), {});
    return res.status(200).json(result);
  } catch (e) {
    console.error('[cron/digest]', e && e.message);
    return res.status(500).json({ error: 'Digest failed' });
  }
};
