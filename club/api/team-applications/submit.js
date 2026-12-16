const { getPool } = require('../../lib/db');
const { respondError, respondSuccess, applyCors } = require('../../lib/auth');
const { sendCopyEmail } = require('../../lib/mailer');
const { v4: uuidv4 } = require('uuid');

// Roles currently open for applications. Keep in sync with /apply-team and /join-team.
// An empty list closes applications on the server too.
const VALID_ROLES = ['Head of Growth', 'Community Builder Head', 'Head of Hub'];

const COMMUNITY_ROLE = 'Community Builder Head';
const GROWTH_ROLE = 'Head of Growth';
const HUB_ROLE = 'Head of Hub';
// All three open roles have a fourth, required question (stored in additional_info).
const FOURTH_REQUIRED = {
  [GROWTH_ROLE]: 'Please answer how you would fill the Summit',
  [COMMUNITY_ROLE]: 'Please answer how you would keep the WhatsApp community active',
  [HUB_ROLE]: 'Please answer how you would recruit and manage technical volunteers',
};
const LABELS = {
  [GROWTH_ROLE]: ['Grown or Promoted (what, size, people brought in, period)', 'Plan to Grow Venture Built (first month)', 'Plan to Fill the Summit'],
  [COMMUNITY_ROLE]: ['Community Built or Grown (platform, size, people added, period)', 'Plan to Grow Hub Usage (first month)', 'Keeping WhatsApp Active'],
  [HUB_ROLE]: ['Technical Systems Built or Maintained (what, stack, scale, period)', 'Plan to Improve the Hub (first month)', 'Plan to Recruit and Manage Volunteers'],
};
const DEFAULT_LABELS = ['Led Before', 'First Month Plan', 'Additional Info'];

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;

  if (req.method !== 'POST') {
    return respondError(res, 405, 'Method not allowed');
  }

  try {
    const {
      fullName, email, phone, department, level, referredBy, linkedin,
      role, ledBefore, whyRole, firstMonthPlan, additionalInfo,
      cvUrl
    } = req.body;

    if (!fullName || !email || !phone || !department || !level ||
        !role || !ledBefore || !whyRole || !firstMonthPlan || !cvUrl) {
      return respondError(res, 400, 'Please fill in all required fields');
    }
    if (!VALID_ROLES.includes(role)) {
      return respondError(res, 400, 'Please select a valid role');
    }
    if (FOURTH_REQUIRED[role] && !additionalInfo) {
      return respondError(res, 400, FOURTH_REQUIRED[role]);
    }
    const labels = LABELS[role] || DEFAULT_LABELS;

    const applicationId = uuidv4();
    const pool = getPool();

    await pool.query(
      `INSERT INTO team_applications (
        id, full_name, email, phone, department, level, referred_by, linkedin_url,
        role, led_before, why_role, first_month_plan, additional_info,
        cv_url
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        $9, $10, $11, $12, $13,
        $14
      )`,
      [
        applicationId, fullName, email, phone, department, level, referredBy || null, linkedin || null,
        role, ledBefore, whyRole, firstMonthPlan, additionalInfo || null,
        cvUrl
      ]
    );

    try {
      await sendCopyEmail({
        subject: `New Team Application: ${fullName} — ${role}`,
        html: `
          <h2>New Team Application</h2>
          <p><strong>Name:</strong> ${fullName}</p>
          <p><strong>Email:</strong> ${email}</p>
          <p><strong>Phone:</strong> ${phone}</p>
          <p><strong>Department:</strong> ${department} · ${level}</p>
          <p><strong>Referred By:</strong> ${referredBy || '—'}</p>
          <p><strong>LinkedIn:</strong> ${linkedin || '—'}</p>
          <p><strong>Role Applied For:</strong> ${role}</p>
          <p><strong>${labels[0]}:</strong><br>${ledBefore}</p>
          <p><strong>Why This Role:</strong><br>${whyRole}</p>
          <p><strong>${labels[1]}:</strong><br>${firstMonthPlan}</p>
          <p><strong>${labels[2]}:</strong><br>${additionalInfo || '—'}</p>
          <p><strong>CV:</strong> <a href="${cvUrl}">${cvUrl}</a></p>
        `,
      });
    } catch (emailError) {
      console.error('Failed to send notification email', emailError);
    }

    respondSuccess(res, 201, {
      message: 'Team application submitted successfully',
      applicationId
    });
  } catch (error) {
    console.error(error);
    respondError(res, 500, 'Failed to submit application');
  }
};
