const { getPool } = require('../../lib/db');
const { generateToken, hashPassword, respondError, respondSuccess, applyCors } = require('../../lib/auth');
const { admitIfAcceptedOnMarketingSite } = require('../../lib/ehub/memberships');
const { v4: uuidv4 } = require('uuid');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  if (req.method !== 'POST') {
    return respondError(res, 405, 'Method not allowed');
  }

  try {
    const { email, password, firstName, lastName } = req.body;

    if (!email || !password) {
      return respondError(res, 400, 'Email and password required');
    }

    const pool = getPool();
    const existingUser = await pool.query('SELECT id FROM users WHERE email = $1', [email]);

    if (existingUser.rows.length > 0) {
      return respondError(res, 400, 'Email already registered');
    }

    const passwordHash = await hashPassword(password);
    const userId = uuidv4();

    await pool.query(
      'INSERT INTO users (id, email, password_hash, first_name, last_name) VALUES ($1, $2, $3, $4, $5)',
      [userId, email, passwordHash, firstName || '', lastName || '']
    );

    await pool.query(
      'INSERT INTO profiles (id, user_id) VALUES ($1, $2)',
      [uuidv4(), userId]
    );

    // Only one chapter is live today (see docs/EHUB_REVIEW.md - no
    // chapter-switching UI yet), so every new signup is auto-assigned
    // to it. This is what makes the directory/co-builder network open
    // to the whole community, not just students admitted into a
    // cohort. Revisit once a second chapter actually exists.
    const chapterResult = await pool.query('SELECT id FROM chapters ORDER BY created_at ASC LIMIT 1');
    const chapterId = chapterResult.rows[0]?.id || null;
    if (chapterId) {
      await pool.query('UPDATE users SET chapter_id = $1 WHERE id = $2', [chapterId, userId]);
    }

    // If this email already has an 'accepted' Cohort application on the
    // marketing site (same database), admit them into a cohort right
    // now instead of making an admin look them up and admit manually.
    let role = 'community_member';
    if (chapterId) {
      const admitResult = await admitIfAcceptedOnMarketingSite(pool, { id: userId, email, chapterId });
      if (admitResult) role = 'cohort_member';
    }

    const token = generateToken({ id: userId, email, role, chapterId });

    respondSuccess(res, 201, {
      message: 'User registered successfully',
      token,
      user: { id: userId, email, firstName, lastName, role, chapterId }
    });
  } catch (error) {
    console.error(error);
    respondError(res, 500, 'Registration failed');
  }
};
