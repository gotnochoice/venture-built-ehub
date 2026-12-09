const { getPool } = require('../../backend/db');
const { generateToken, hashPassword, respondError, respondSuccess, applyCors } = require('../../backend/auth');
const { admitIfAcceptedOnMarketingSite, joinClub } = require('../../backend/ehub/memberships');
const { hasColumns } = require('../../backend/ehub/schemaCheck');
const rl = require('../../backend/ratelimit');
const { clean, cleanLink } = require('../../backend/ehub/partners');

// At most 10 new accounts an hour from one address.
const SIGNUP_LIMITS = { perIp: 10, windowMinutes: 60, onlyFailed: false };
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;
const { sendVerificationEmail } = require('../../backend/ehub/verification');
const { randomUUID: uuidv4 } = require('crypto');   // Node's built-in

// Bump when the Privacy Notice changes in a way people should agree to again.
const PRIVACY_VERSION = '2026-11b';

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  if (req.method !== 'POST') {
    return respondError(res, 405, 'Method not allowed');
  }

  try {
    const body = req.body || {};
    const { password, privacyAccepted } = body;
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';

    if (!email || !password) {
      return respondError(res, 400, 'Please enter your email and password.');
    }
    // The browser checks these too, but the server must not trust the browser.
    if (email.length > 254 || !EMAIL_RE.test(email)) return respondError(res, 400, 'Please enter a valid email address.');
    if (typeof password !== 'string' || password.length < 8) return respondError(res, 400, 'Choose a password with at least 8 characters.');
    if (password.length > 200) return respondError(res, 400, 'That password is too long.');
    if (firstName.length > 100 || lastName.length > 100) return respondError(res, 400, 'Names can be up to 100 characters.');

    // Nobody gets an account without agreeing to the Privacy Notice (the tick box on the form).
    if (privacyAccepted !== true) {
      return respondError(res, 400, 'Please agree to the Privacy Notice to create your account.');
    }

    // Mentors can sign up here (the team approves them); investor sign-up is not open yet.
    const accountType = body.accountType === 'mentor' ? 'mentor' : body.accountType === 'employer' ? 'employer' : body.accountType === 'investor' ? 'investor' : 'student';
    if (accountType === 'investor') return respondError(res, 400, 'Investor sign-up is coming soon.');
    let mentor = null;
    if (accountType === 'mentor') {
      const organisation = clean(body.organisation, 200);
      const why = clean(body.why, 1500);
      const link = cleanLink(body.website);
      if (!organisation) return respondError(res, 400, 'Tell us what you do, or your company.');
      if (why.length < 20) return respondError(res, 400, 'Tell us a little more about why you want to mentor (at least 20 characters).');
      if (!link.ok) return respondError(res, 400, 'That website or LinkedIn link does not look right.');
      mentor = { organisation, why, website: link.value, title: clean(body.title, 200) || null, focus: clean(body.focus, 600) || null };
    }

    // Employers (companies, workspace members, anyone hiring students) can post roles once the team approves each post.
    let employer = null;
    if (accountType === 'employer') {
      const company = clean(body.organisation, 160);
      const about = clean(body.why, 1000);
      const link = cleanLink(body.website);
      if (!company) return respondError(res, 400, 'Tell us your company or organisation name.');
      if (about.length < 20) return respondError(res, 400, 'Tell us a little about what you do and who you hire (at least 20 characters).');
      if (!link.ok) return respondError(res, 400, 'That website or LinkedIn link does not look right.');
      employer = { company, about, website: link.value };
    }

    const pool = getPool();
    if (employer && !(await hasColumns(pool, 'employer_profiles', ['user_id', 'company', 'trusted']))) {
      return respondError(res, 503, 'Employer sign-up is not open yet. Please check back soon.');
    }
    if (mentor && !(await hasColumns(pool, 'partner_applications', ['kind', 'status']))) {
      return respondError(res, 503, 'Mentor sign-up is not open yet. Please check back soon.');
    }
    // An invited co-founder: the invite link decides the account type, and the email must be the one that was invited.
    let invite = null;
    if (typeof body.inviteToken === 'string' && body.inviteToken) {
      const found = await pool.query(
        `SELECT i.id, i.project_id, i.invited_by, lower(i.email) AS email, p.chapter_id FROM cofounder_invites i JOIN users p ON p.id = i.invited_by
          WHERE i.token = $1 AND i.status = 'pending'`, [body.inviteToken.slice(0, 64)]).catch(() => ({ rows: [] }));
      invite = found.rows[0] || null;
      if (!invite) return respondError(res, 400, 'This invite link is no longer valid. Ask your co-founder to send a new one.');
      if (invite.email !== email) return respondError(res, 400, 'Please sign up with the email address the invite was sent to.');
    }
    const who = { emailKey: email, ip: rl.clientIp(req) };
    if (await rl.isLimited(pool, 'register', who, SIGNUP_LIMITS)) {
      return respondError(res, 429, 'Too many accounts were created from your connection just now. Please try again in an hour.');
    }
    const existingUser = await pool.query('SELECT id FROM users WHERE lower(email) = $1', [email]);

    if (existingUser.rows.length > 0) {
      return respondError(res, 400, 'That email already has an account. Try signing in, or use "Forgot password?".');
    }

    await rl.record(pool, 'register', who, true);
    const passwordHash = await hashPassword(password);
    const userId = uuidv4();

    await pool.query(
      'INSERT INTO users (id, email, password_hash, first_name, last_name) VALUES ($1, $2, $3, $4, $5)',
      [userId, email, passwordHash, firstName || '', lastName || '']
    );

    // Record when they agreed, and to which version (needs database/migrations/consent_v1.sql).
    if (await hasColumns(pool, 'users', ['privacy_accepted_at', 'privacy_version'])) {
      await pool.query('UPDATE users SET privacy_accepted_at = NOW(), privacy_version = $1 WHERE id = $2', [PRIVACY_VERSION, userId]);
    }

    // Who invited them (from a friend's invite link, ?ref=<code>). Best-effort; needs database/migrations/growth_v1.sql.
    try {
      const ref = String(body.ref || '').toLowerCase();
      if (/^[0-9a-f]{12}$/.test(ref) && await hasColumns(pool, 'users', ['referred_by'])) {
        const inviter = await pool.query(`SELECT id FROM users WHERE replace(id::text, '-', '') LIKE $1 AND id <> $2 LIMIT 2`, [ref + '%', userId]);
        if (inviter.rows.length === 1) await pool.query('UPDATE users SET referred_by = $1 WHERE id = $2', [inviter.rows[0].id, userId]);
      }
    } catch (e) { /* an invite link problem never stops sign-up */ }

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
    if (chapterId && !mentor && !employer && !invite) {
      const admitResult = await admitIfAcceptedOnMarketingSite(pool, { id: userId, email, chapterId });
      // admitResult.kind says which pathway they were admitted to: a Club applicant is a Club member.
      if (admitResult) role = admitResult.kind === 'club_track' ? 'club_member' : 'cohort_member';
    }

    // The Club is open to everyone: a new member joins it straight away (no application). Mentors, employers and
    // co-founder invitees keep their own roles. If this fails, they simply stay a Community member and can join with one tap.
    if (role === 'community_member' && chapterId && !mentor && !employer && !invite) {
      try { await joinClub(pool, userId, chapterId); role = 'club_member'; } catch (e) { console.error('[join-club]', e && e.message); }
    }

    if (mentor) {
      role = 'mentor';
      await pool.query(`UPDATE users SET role = 'mentor' WHERE id = $1`, [userId]);
      await pool.query(
        `INSERT INTO partner_applications (user_id, kind, organisation, title, website, focus, why) VALUES ($1, 'mentor', $2, $3, $4, $5, $6)`,
        [userId, mentor.organisation, mentor.title, mentor.website, mentor.focus, mentor.why]);
    }

    if (employer) {
      role = 'employer';
      await pool.query(`UPDATE users SET role = 'employer' WHERE id = $1`, [userId]);
      await pool.query('INSERT INTO employer_profiles (user_id, company, website, about) VALUES ($1, $2, $3, $4)', [userId, employer.company, employer.website, employer.about]);
    }

    if (invite) {
      role = 'cofounder';
      await pool.query(`UPDATE users SET role = 'cofounder' WHERE id = $1`, [userId]);
      await pool.query(`INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'Co-founder') ON CONFLICT DO NOTHING`, [invite.project_id, userId]);
      await pool.query(`UPDATE cofounder_invites SET status = 'accepted', accepted_user_id = $2, accepted_at = NOW() WHERE id = $1`, [invite.id, userId]);
      // They are already connected with whoever invited them, so they can message each other straight away.
      await pool.query(`INSERT INTO connections (requester_id, recipient_id, status) VALUES ($1, $2, 'accepted') ON CONFLICT DO NOTHING`, [invite.invited_by, userId]);
    }

    // Ask them to confirm their email. Never blocks sign-up: if email isn't set up or fails, they just carry on.
    try { await sendVerificationEmail(pool, { id: userId }); } catch (e) { console.error('[verify-email]', e && e.message); }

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
