const { Pool } = require('pg');

let pool;

// DATABASE_URL should be Supabase's pooled connection string (port 6543,
// their Supavisor/PgBouncer pooler), not the direct connection (5432).
// On Vercel, each concurrent serverless instance gets its own Pool, and
// under real traffic Vercel can run many instances at once - with a
// direct connection that multiplies fast and exhausts Postgres's
// connection limit long before the user count itself is a problem.
// `max: 3` keeps each instance's own pool small on purpose; the actual
// connection multiplexing happens on Supabase's pooler, not here.
function getPool() {
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false },
      max: 3,
    });
  }
  return pool;
}

module.exports = { getPool };
