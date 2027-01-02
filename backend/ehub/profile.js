const { getPool } = require('../db');
const { respondError, respondSuccess, generateToken } = require('../auth');
const { requireAuth } = require('./access');
const { hasColumns } = require('./schemaCheck');
const { listForUser: listProjects } = require('./projects');
const privacy = require('./privacy');
const { isWanted, isOffering } = require('./cobuild');
const achievements = require('./achievements');

const NEW_COLUMNS = ['interests', 'looking_for_options', 'linkedin_url', 'website_url'];
const COB_COLUMNS = ['phone', 'school'];
const CB_COLUMNS = ['cb_bring', 'cb_hours', 'cb_terms', 'cb_mode'];
const OFFER_COLUMNS = ['offering_options', 'offering_note', 'offering_at'];
const SOCIAL_COLUMNS = ['follows_linkedin_at', 'follows_instagram_at'];
const ONBOARDING_COLUMNS = ['onboarded_at', 'interests', 'looking_for_options'];

// Every editable field, with how to clean it. Only keys actually present in
// the request are touched, and an empty value clears the field - every part
// of a profile is optional and can be removed again later.
const FIELDS = {
  department:        { col: 'department', kind: 'text', max: 100 },
  yearLevel:         { col: 'year_level', kind: 'text', max: 50 },
  bio:               { col: 'bio', kind: 'text', max: 600 },
  whatBuilding:      { col: 'what_building', kind: 'text', max: 300 },
  lookingFor:        { col: 'looking_for', kind: 'text', max: 300 },
  availability:      { col: 'availability', kind: 'text', max: 50 },
  stage:             { col: 'stage', kind: 'text', max: 50 },
  lookingForRole:    { col: 'looking_for_role', kind: 'text', max: 50 },
  skills:            { col: 'skills', kind: 'list', maxItems: 20, maxLen: 40 },
  openToCoBuild:     { col: 'open_to_co_build', kind: 'bool' },
  leaderboardOptIn:  { col: 'leaderboard_opt_in', kind: 'bool' },
  profileImageUrl:   { col: 'profile_image_url', kind: 'photo' },
  interests:         { col: 'interests', kind: 'list', maxItems: 12, maxLen: 40, isNew: true },
  lookingForOptions: { col: 'looking_for_options', kind: 'list', maxItems: 8, maxLen: 60, isNew: true },
  linkedinUrl:       { col: 'linkedin_url', kind: 'url', isNew: true },
  websiteUrl:        { col: 'website_url', kind: 'url', isNew: true },
  // "I can offer" (open to work / volunteer). Needs database/migrations/openwork_v1.sql; skipped quietly before that.
  offeringOptions:   { col: 'offering_options', kind: 'list', maxItems: 6, maxLen: 60, isOffer: true },
  offeringNote:      { col: 'offering_note', kind: 'text', max: 300, isOffer: true },
  // Cohort onboarding (needs database/migrations/cohort_onboarding_v1.sql; skipped quietly before that).
  phone:             { col: 'phone', kind: 'text', max: 40, isCob: true },
  school:            { col: 'school', kind: 'text', max: 120, isCob: true },
  // The Co-builders post (needs database/migrations/cobuild_v2.sql; skipped quietly before that).
  cbBring:           { col: 'cb_bring', kind: 'text', max: 200, isCb: true },
  cbHours:           { col: 'cb_hours', kind: 'text', max: 30, isCb: true },
  cbTerms:           { col: 'cb_terms', kind: 'text', max: 30, isCb: true },
  cbMode:            { col: 'cb_mode', kind: 'text', max: 20, isCb: true },
  // "I'm following" ticks for our LinkedIn / Instagram: self-reported, can be undone.
  followsLinkedin:   { col: 'follows_linkedin_at', kind: 'stamp', isSocial: true },
  followsInstagram:  { col: 'follows_instagram_at', kind: 'stamp', isSocial: true },
};

// Returns [value] or throws a user-facing message.
function cleanField(name, spec, raw) {
  if (raw === undefined) return undefined;
  if (spec.kind === 'bool') return [raw === true || raw === 'true'];
  if (raw === null || raw === '') return [null];
  if (spec.kind === 'text') {
    const v = String(raw).trim();
    if (v.length > spec.max) throw new Error(`Please keep that under ${spec.max} characters.`);
    return [v || null];
  }
  if (spec.kind === 'list') {
    const arr = (Array.isArray(raw) ? raw : String(raw).split(','))
      .map(x => String(x).trim()).filter(Boolean);
    const unique = [...new Set(arr)];
    if (unique.length > spec.maxItems) throw new Error(`Pick up to ${spec.maxItems}.`);
    if (unique.some(x => x.length > spec.maxLen)) throw new Error('One of those is too long.');
    return [unique.length ? unique : null];
  }
  if (spec.kind === 'url') {
    let v = String(raw).trim();
    if (!v) return [null];
    if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
    if (v.length > 300 || !/^https?:\/\/[^\s<>"']+\.[^\s<>"']+$/i.test(v)) throw new Error('That link doesn\'t look right.');
    return [v];
  }
  if (spec.kind === 'photo') {
    // Only photos we stored ourselves - no arbitrary image URLs (tracking pixels etc.).
    const v = String(raw).trim();
    if (!/^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\/avatars\//i.test(v) || v.length > 500) {
      throw new Error('Please upload the photo through the hub.');
    }
    return [v];
  }
  return undefined;
}

// GET   /api/v1/profile                    - my own profile
// GET   /api/v1/profile?userId=...         - another member's profile (same
//                                             chapter only - this is the in-hub
//                                             view, not the public /profile/x
//                                             layer, which isn't built yet)
// GET   /api/v1/profile?journey=1          - my own profile plus their Builder
//                                             Log entries and Cohort submissions,
//                                             merged into one "journey" feed,
//                                             newest first, and a 30-day activity
//                                             count (the visible-path-to-Cohort signal)
// GET   /api/v1/profile?userId=...&journey=1  - same, for another member in your chapter
// GET   /api/v1/profile?userId=...&view=1 - full profile page (who they are +
//                                             activity the hub already recorded)
// PATCH /api/v1/profile  - edit any subset of fields; empty clears a field
//
// Deliberately no /:id segment here for the "me" case - the caller is
// always identified from the auth token for PATCH. (A deployed instance
// of this app was observed never invoking this function at all for the
// old /api/v1/profile/me shape - Vercel's routing swallowed the extra
// segment before it reached our code - so this also sidesteps that.)
async function handle(req, res) {
  const pool = getPool();
  const user = requireAuth(req, res);
  if (!user) return;

  // The hub checks this on every visit: if an admin moved this member to another pathway, hand back a
  // fresh login so the new role takes effect without signing out. Costs one small query.
  if (req.method === 'GET' && req.query.session) {
    const r = await pool.query('SELECT id, email, role, chapter_id FROM users WHERE id = $1', [user.id]);
    const row = r.rows[0];
    if (!row) return respondError(res, 401, 'Unauthorized');
    const out = { role: row.role, chapterId: row.chapter_id };
    if (row.role !== user.role || (row.chapter_id || null) !== (user.chapterId || null)) {
      out.token = generateToken({ id: row.id, email: row.email, role: row.role, chapterId: row.chapter_id });
    }
    return respondSuccess(res, 200, { data: out });
  }

  if (req.method === 'GET') {
    const targetUserId = req.query.userId || user.id;
    const isSelf = targetUserId === user.id;
    const isAdmin = ['chapter_admin', 'super_admin'].includes(user.role);
    let limited = false;   // the member limited their profile and this viewer isn't connected to them

    if (!isSelf) {
      const targetResult = await pool.query(
        'SELECT id, first_name, last_name, chapter_id FROM users WHERE id = $1',
        [targetUserId]
      );
      const target = targetResult.rows[0];
      if (!target) return respondError(res, 404, 'User not found');
      // Blocked either way: it's as if they aren't here.
      if (await privacy.isBlocked(pool, user.id, targetUserId)) return respondError(res, 404, 'Member not found');
      const conn = await pool.query(
        `SELECT 1 FROM connections WHERE status = 'accepted'
           AND ((requester_id = $1 AND recipient_id = $2) OR (requester_id = $2 AND recipient_id = $1)) LIMIT 1`,
        [user.id, targetUserId]
      );
      const connected = conn.rows.length > 0;
      const sameChapter = !!user.chapterId && target.chapter_id === user.chapterId;
      // Same chapter, or someone you're connected with (who may be in another chapter).
      if (!sameChapter && !connected) {
        return respondError(res, 403, 'You can only view profiles of members in your own chapter or your connections');
      }
      if (!connected && !isAdmin && (await privacy.ready(pool))) {
        limited = (await privacy.settingsOf(pool, targetUserId)).limitedProfile;
      }
      // A member's full journey log and write-ups are theirs (and their admins') to see.
      if (req.query.journey && !isAdmin) return respondError(res, 403, 'That is private to the member.');
    }

    const profileResult = await pool.query('SELECT * FROM profiles WHERE user_id = $1', [targetUserId]);
    const profile = limited ? null : (profileResult.rows[0] || null);

    // ?achievements=1 - my badges and the first-week quest
    if (req.query.achievements && isSelf) {
      return respondSuccess(res, 200, { data: await achievements.compute(pool, user.id) });
    }

    // ?onboarding=1 - what the "Get started" checklist needs, all from data
    // the hub already has (nothing here is self-reported progress).
    if (req.query.onboarding && isSelf) {
      const count = async (sql) => { try { return (await pool.query(sql, [user.id])).rows[0].n; } catch (e) { return 0; } };
      const p = profile || {};
      const [connections, modulesDone, submissions, journey, projectsCount] = await Promise.all([
        count(`SELECT COUNT(*)::int AS n FROM connections WHERE status = 'accepted' AND (requester_id = $1 OR recipient_id = $1)`),
        count('SELECT COUNT(*)::int AS n FROM learn_completions WHERE user_id = $1'),
        count('SELECT COUNT(*)::int AS n FROM submissions WHERE submitted_by = $1'),
        count('SELECT COUNT(*)::int AS n FROM builder_log_entries WHERE user_id = $1'),
        count('SELECT COUNT(*)::int AS n FROM project_members WHERE user_id = $1'),
      ]);
      return respondSuccess(res, 200, {
        data: {
          about: !!(p.bio || p.department || p.year_level),
          interests: (p.interests || []).length > 0,
          lookingFor: (p.looking_for_options || []).length > 0 || !!p.looking_for_role,
          photo: !!p.profile_image_url,
          skills: (p.skills || []).length > 0,
          links: !!(p.linkedin_url || p.website_url),
          followsLinkedin: !!p.follows_linkedin_at,
          followsInstagram: !!p.follows_instagram_at,
          connections, modulesDone, submissions, journey, projects: projectsCount,
        },
      });
    }

    // ?view=1 - the full profile page: who they are, plus activity the hub
    // has already recorded (nothing here is typed in by the student).
    if (req.query.view && limited) {
      const w = await pool.query(
        `SELECT u.id, u.first_name, u.last_name, u.role FROM users u WHERE u.id = $1`, [targetUserId]);
      return respondSuccess(res, 200, {
        data: { projects: [], user: w.rows[0] || null, profile: null, activity: { modulesDone: 0, sessionsAttended: 0, journeyEntries: 0, recentJourney: [], venture: null }, isSelf: false, limited: true },
      });
    }

    if (req.query.view) {
      const safe = async (sql, params, fallback) => {
        try { return (await pool.query(sql, params)).rows; } catch (e) { return fallback; }
      };
      const [who, learnDone, attended, journeyCount, recent, venture] = await Promise.all([
        safe(`SELECT u.id, u.first_name, u.last_name, u.role, c.name AS chapter_name, un.name AS university_name
              FROM users u LEFT JOIN chapters c ON c.id = u.chapter_id LEFT JOIN universities un ON un.id = c.university_id
              WHERE u.id = $1`, [targetUserId], []),
        safe('SELECT COUNT(*)::int AS n FROM learn_completions WHERE user_id = $1', [targetUserId], [{ n: 0 }]),
        safe('SELECT COUNT(*)::int AS n FROM attendance WHERE user_id = $1', [targetUserId], [{ n: 0 }]),
        safe('SELECT COUNT(*)::int AS n FROM builder_log_entries WHERE user_id = $1', [targetUserId], [{ n: 0 }]),
        safe(`SELECT body, milestone_type, created_at FROM builder_log_entries WHERE user_id = $1
              ORDER BY created_at DESC LIMIT 3`, [targetUserId], []),
        safe(`SELECT v.name, v.tagline, v.stage, vm.role FROM venture_members vm JOIN ventures v ON v.id = vm.venture_id
              WHERE vm.user_id = $1 LIMIT 1`, [targetUserId], []),
      ]);
      let projects = [];
      if (await hasColumns(pool, 'projects', ['id', 'hidden_at'])) {
        try { projects = await listProjects(pool, targetUserId, isSelf); } catch (e) { projects = []; }
      }
      // Club members: modules are the Club class's 9 modules, and their Club badges show next to the community ones.
      let club = null;
      try {
        const aw = require('./awards');
        const c = await aw.clubOf(pool, targetUserId);
        if (c) club = await aw.awardsFor(pool, c, targetUserId);
      } catch (e) { club = null; }
      const clubBadges = club ? club.badges.filter(b => b.earned).map(b => ({
        key: `club-${b.key}`, title: b.group === 'module' ? `Module ${b.key.split('-')[1]}: ${b.name}` : `${b.icon} ${b.name}`, desc: b.how })) : [];
      return respondSuccess(res, 200, {
        data: {
          projects,
          user: who[0] || null,
          profile,
          activity: {
            modulesDone: club ? club.modulesDone : (learnDone[0] ? learnDone[0].n : 0),
            sessionsAttended: attended[0] ? attended[0].n : 0,
            journeyEntries: journeyCount[0] ? journeyCount[0].n : 0,
            recentJourney: recent,
            venture: venture[0] || null,
          },
          isSelf,
          badges: [...clubBadges, ...achievements.earned(await achievements.compute(pool, targetUserId))],
        },
      });
    }

    if (!req.query.journey) {
      return respondSuccess(res, 200, { data: profile });
    }

    const [logResult, submissionResult, recentCountResult] = await Promise.all([
      pool.query(
        `SELECT id, body, milestone_type, evidence_url, created_at
         FROM builder_log_entries WHERE user_id = $1 ORDER BY created_at DESC`,
        [targetUserId]
      ),
      pool.query(
        `SELECT s.id, s.content, s.status, s.created_at,
                a.title AS assignment_title, w.week_number, w.title AS week_title
         FROM submissions s
         JOIN assignments a ON a.id = s.assignment_id
         JOIN weeks w ON w.id = a.week_id
         WHERE s.submitted_by = $1
         ORDER BY s.created_at DESC`,
        [targetUserId]
      ),
      pool.query(
        `SELECT
           (SELECT COUNT(*) FROM builder_log_entries WHERE user_id = $1 AND created_at >= NOW() - INTERVAL '30 days')
           +
           (SELECT COUNT(*) FROM submissions WHERE submitted_by = $1 AND created_at >= NOW() - INTERVAL '30 days')
           AS count`,
        [targetUserId]
      ),
    ]);

    return respondSuccess(res, 200, {
      data: {
        profile,
        logEntries: logResult.rows,
        submissions: submissionResult.rows,
        recentActivityCount: Number(recentCountResult.rows[0].count),
      },
    });
  }

  if (req.method === 'PATCH') {
    const body = req.body || {};
    const newColsReady = await hasColumns(pool, 'profiles', NEW_COLUMNS);
    const socialReady = await hasColumns(pool, 'profiles', SOCIAL_COLUMNS);
    const offerReady = await hasColumns(pool, 'profiles', OFFER_COLUMNS);
    const cbReady = await hasColumns(pool, 'profiles', CB_COLUMNS);
    const cobReady = await hasColumns(pool, 'profiles', COB_COLUMNS);
    const sets = [];
    const params = [];
    try {
      for (const [name, spec] of Object.entries(FIELDS)) {
        if (!Object.prototype.hasOwnProperty.call(body, name)) continue;
        if (spec.isNew && !newColsReady) continue; // migration not run yet - skip quietly
        if (spec.isOffer && !offerReady) continue;
        if (spec.isCb && !cbReady) continue;
        if (spec.isCob && !cobReady) continue;
        if (spec.isSocial) {
          if (!socialReady) continue;
          if (body[name] === true) {
            // Keep the first date they said yes; unticking clears it.
            params.push(new Date());
            sets.push(`${spec.col} = COALESCE(${spec.col}, $${params.length})`);
          } else {
            sets.push(`${spec.col} = NULL`);
          }
          continue;
        }
        const cleaned = cleanField(name, spec, body[name]);
        if (!cleaned) continue;
        params.push(cleaned[0]);
        sets.push(`${spec.col} = $${params.length}`);
      }
    } catch (err) {
      return respondError(res, 400, err.message);
    }

    // Your own name (the onboarding checklist asks for it when it is missing, e.g. a Google account with no last name).
    for (const [key, col] of [['firstName', 'first_name'], ['lastName', 'last_name']]) {
      if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
      const v = String(body[key] || '').trim().replace(/\s+/g, ' ');
      if (!v || v.length > 100 || /[<>]/.test(v)) return respondError(res, 400, 'Please enter your first and last name.');
      await pool.query(`UPDATE users SET ${col} = $1 WHERE id = $2`, [v, user.id]);
    }
    // Make sure the row exists, then update only what was sent.
    await pool.query('INSERT INTO profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [user.id]);
    let row;
    if (sets.length === 0) {
      row = (await pool.query('SELECT * FROM profiles WHERE user_id = $1', [user.id])).rows[0];
    } else {
      params.push(user.id);
      row = (await pool.query(
        `UPDATE profiles SET ${sets.join(', ')}, updated_at = CURRENT_TIMESTAMP
         WHERE user_id = $${params.length} RETURNING *`,
        params
      )).rows[0];
    }

    // Remember when this member joined (or left) the Co-builders wanted board, so others can be told
    // when someone new joins. Needs database/migrations/cobuild_v1.sql; skipped quietly before that.
    if (await hasColumns(pool, 'profiles', ['wanted_at'])) {
      const on = isWanted(row);
      if (on !== !!row.wanted_at) {
        row = (await pool.query(
          `UPDATE profiles SET wanted_at = CASE WHEN $2 THEN COALESCE(wanted_at, NOW()) ELSE NULL END WHERE user_id = $1 RETURNING *`,
          [user.id, on]
        )).rows[0];
      }
    }

    // Same for the "Open to work & volunteering" board.
    if (offerReady) {
      const on = isOffering(row);
      if (on !== !!row.offering_at) {
        row = (await pool.query(
          `UPDATE profiles SET offering_at = CASE WHEN $2 THEN COALESCE(offering_at, NOW()) ELSE NULL END WHERE user_id = $1 RETURNING *`,
          [user.id, on]
        )).rows[0];
      }
    }

    // The welcome questions are compulsory: someone is only marked as done when
    // the answers are really there (needs database/migrations/onboarding_v1.sql).
    if (body.onboardingDone === true && await hasColumns(pool, 'profiles', ONBOARDING_COLUMNS)) {
      const missing = [];
      if (!row.bio || row.bio.trim().length < 5) missing.push('a short line about you');
      if (!(row.interests || []).length) missing.push('at least one interest');
      if (!(row.looking_for_options || []).length) missing.push('what you\'re here for');
      if (missing.length) return respondError(res, 400, `Please add: ${missing.join(', ')}.`);
      row = (await pool.query(
        'UPDATE profiles SET onboarded_at = COALESCE(onboarded_at, NOW()) WHERE user_id = $1 RETURNING *',
        [user.id]
      )).rows[0];
    }
    return respondSuccess(res, 200, { data: row, newFieldsSaved: newColsReady });
  }

  return respondError(res, 404, 'Not found');
}

module.exports = { handle };
