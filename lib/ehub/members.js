const { getPool } = require('../db');
const { respondError, respondSuccess } = require('../auth');
const { requireRole, canActOnChapter } = require('./access');

// GET /api/v1/members?chapterId=...&search=&department=
//
// Admin roster: every signup in a chapter (Club and Cohort members
// alike) with department/level and join date, for the department
// outreach tracker (target: 20 departments) and general member ops.
// CSV export happens client-side from this same data - no separate
// export endpoint needed.
async function handle(req, res) {
  const admin = requireRole(req, res, ['super_admin', 'chapter_admin']);
  if (!admin) return;

  if (req.method !== 'GET') return respondError(res, 404, 'Not found');

  const { chapterId, search, department } = req.query;
  if (!chapterId) return respondError(res, 400, 'chapterId is required');
  if (!canActOnChapter(admin, chapterId)) {
    return respondError(res, 403, 'You can only view members in your own chapter');
  }

  const pool = getPool();
  let sql = `
    SELECT u.id, u.first_name, u.last_name, u.email, u.role, u.created_at,
           p.department, p.year_level
    FROM users u
    LEFT JOIN profiles p ON p.user_id = u.id
    WHERE u.chapter_id = $1
  `;
  const params = [chapterId];

  if (search) {
    params.push(`%${search}%`);
    sql += ` AND (u.first_name ILIKE $${params.length} OR u.last_name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
  }
  if (department) {
    params.push(department);
    sql += ` AND p.department = $${params.length}`;
  }

  sql += ' ORDER BY u.created_at DESC';
  const result = await pool.query(sql, params);
  return respondSuccess(res, 200, { data: result.rows });
}

module.exports = { handle };
