const { getPool } = require('../../lib/db');
const { respondError, respondSuccess, applyCors } = require('../../lib/auth');
const { v4: uuidv4 } = require('uuid');

// Safety net: an application's INSERT can throw for reasons that have nothing
// to do with what the applicant typed (e.g. code shipped ahead of its own
// migration, so a column the query references doesn't exist yet). Without
// this, that failure would just discard the submission - this keeps the raw
// payload so the team can recover and manually process it. Swallows its own
// errors: a broken safety net must never turn into a second failure response,
// so if this insert itself fails, at minimum the payload still reaches the
// function's logs via console.error.
async function logSubmissionFailure(kind, body, error) {
  try {
    const pool = getPool();
    await pool.query(
      `INSERT INTO application_submission_failures (kind, payload, error_message) VALUES ($1, $2, $3)`,
      [kind, JSON.stringify(body), String(error && error.message || error)]
    );
  } catch (loggingError) {
    console.error('Failed to log submission failure, dumping payload instead:', kind, JSON.stringify(body));
    console.error(loggingError);
  }
}

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  if (req.method !== 'POST') {
    return respondError(res, 405, 'Method not allowed');
  }

  // Creatives is also a short, no-CV form - shares this endpoint and the
  // Vercel function slot it uses, same reason as the Club branch below (the
  // project is already at the free-tier 12-function cap).
  if (req.body && req.body.kind === 'creative') {
    try {
      const { fullName, email, phone, creativeTypes, creativeTypesOther, portfolioUrl } = req.body;
      if (!fullName || !email || !phone || !portfolioUrl || !Array.isArray(creativeTypes) || creativeTypes.length === 0) {
        return respondError(res, 400, 'Please fill in all required fields');
      }

      const applicationId = uuidv4();
      const pool = getPool();
      await pool.query(
        `INSERT INTO creative_applications (
          id, full_name, email, phone, creative_types, creative_types_other, portfolio_url
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [applicationId, fullName, email, phone, creativeTypes, creativeTypesOther || null, portfolioUrl]
      );

      return respondSuccess(res, 201, {
        message: 'Application submitted successfully',
        applicationId
      });
    } catch (error) {
      console.error(error);
      await logSubmissionFailure('creative', req.body, error);
      return respondError(res, 500, 'Failed to submit application');
    }
  }

  // Campus Ambassador is also a short, no-CV form - shares this endpoint and
  // the Vercel function slot it uses, same reason as the Club branch below
  // (the project is already at the free-tier 12-function cap).
  if (req.body && req.body.kind === 'campus-ambassador') {
    try {
      const { fullName, email, phone, university, department, level, whyYou, growthPlan, howHeard, referredBy, linkedin, followedSocials } = req.body;
      if (!fullName || !email || !phone || !university || !department || !level || !whyYou || !growthPlan || !howHeard) {
        return respondError(res, 400, 'Please fill in all required fields');
      }
      if (!followedSocials) {
        return respondError(res, 400, 'Please confirm you have followed Venture Built on social media');
      }

      const applicationId = uuidv4();
      const pool = getPool();
      await pool.query(
        `INSERT INTO campus_ambassador_applications (
          id, full_name, email, phone, university, department, level,
          why_you, growth_plan, how_heard, referred_by, linkedin_url, followed_socials
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [applicationId, fullName, email, phone, university, department, level,
         whyYou, growthPlan, howHeard, referredBy || null, linkedin || null, !!followedSocials]
      );

      return respondSuccess(res, 201, {
        message: 'Application submitted successfully',
        applicationId
      });
    } catch (error) {
      console.error(error);
      await logSubmissionFailure('campus-ambassador', req.body, error);
      return respondError(res, 500, 'Failed to submit application');
    }
  }

  // The Club application is a shorter form than the Cohort one below (no
  // CV/deck) - shares this endpoint and the Vercel function slot it uses
  // rather than adding a new function (the project is already near the
  // free-tier 12-function cap).
  if (req.body && req.body.kind === 'club') {
    try {
      const { fullName, email, phone, department, level, groupFit, focus, why, followedSocials } = req.body;
      if (!fullName || !email || !phone || !department || !level || !groupFit || !focus || !why) {
        return respondError(res, 400, 'Please fill in all required fields');
      }
      if (!followedSocials) {
        return respondError(res, 400, 'Please confirm you have followed Venture Built on social media');
      }

      const countWords = (text) => text.trim().split(/\s+/).filter(Boolean).length;
      if (countWords(focus) < 25 || countWords(why) < 25) {
        return respondError(res, 400, 'Please write at least 25 words for each question');
      }

      const applicationId = uuidv4();
      const pool = getPool();
      await pool.query(
        `INSERT INTO club_applications (id, full_name, email, phone, department, level, group_fit, focus, why, followed_socials)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [applicationId, fullName, email, phone, department, level, groupFit, focus, why, !!followedSocials]
      );

      return respondSuccess(res, 201, {
        message: 'Application submitted successfully',
        applicationId
      });
    } catch (error) {
      console.error(error);
      await logSubmissionFailure('club', req.body, error);
      return respondError(res, 500, 'Failed to submit application');
    }
  }

  try {
    const {
      fullName, email, phone, department, level,
      whoAreYou, whatBuilding, startupPull, persistentProblem, whatIsVentureBuilt,
      cvUrl, pitchDeckUrl,
      clubSkills, clubSkillsOther, builderSkills, builderSkillsOther,
      roleFit, roleFitOther, roleFitReason,
      meetingDays, meetingTime, canCommitHours, comfortablePitching, followedSocials
    } = req.body;

    if (!fullName || !email || !phone || !department || !level || !whoAreYou || !whatBuilding ||
        !persistentProblem || !whatIsVentureBuilt || !cvUrl || !roleFitReason) {
      return respondError(res, 400, 'Please fill in all required fields');
    }
    if (!Array.isArray(meetingDays) || meetingDays.length === 0) {
      return respondError(res, 400, 'Please select at least one day for the weekly meeting');
    }
    if (!meetingTime) {
      return respondError(res, 400, 'Please provide a meeting time');
    }
    if (!followedSocials) {
      return respondError(res, 400, 'Please confirm you have followed Venture Built on social media');
    }

    const applicationId = uuidv4();
    const pool = getPool();

    await pool.query(
      `INSERT INTO applications (
        id, full_name, email, phone, department, level,
        who_are_you, what_building, startup_pull, persistent_problem, what_is_venture_built,
        cv_url, pitch_deck_url,
        club_skills, club_skills_other, builder_skills, builder_skills_other,
        role_fit, role_fit_other, role_fit_reason,
        meeting_days, meeting_time, can_commit_hours, comfortable_pitching, followed_socials
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11,
        $12, $13,
        $14, $15, $16, $17,
        $18, $19, $20,
        $21, $22, $23, $24, $25
      )`,
      [
        applicationId, fullName, email, phone, department, level,
        whoAreYou, whatBuilding, startupPull || null, persistentProblem, whatIsVentureBuilt,
        cvUrl, pitchDeckUrl || null,
        clubSkills || [], clubSkillsOther || null, builderSkills || [], builderSkillsOther || null,
        roleFit || null, roleFitOther || null, roleFitReason,
        meetingDays || [], meetingTime || null, canCommitHours ?? null, comfortablePitching ?? null, !!followedSocials
      ]
    );

    respondSuccess(res, 201, {
      message: 'Application submitted successfully',
      applicationId
    });
  } catch (error) {
    console.error(error);
    await logSubmissionFailure('cohort', req.body, error);
    respondError(res, 500, 'Failed to submit application');
  }
};
