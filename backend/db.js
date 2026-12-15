const pg = require('pg');
const { Pool } = pg;
require('./pgTime').setup(pg);   // read and write times as UTC, whatever time zone this server is in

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
      // A local test database (localhost) has no SSL; Supabase always does.
      ssl: /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL || '') ? false : { rejectUnauthorized: false },
      max: 3,
    });
    // An idle connection the network drops (e.g. ETIMEDOUT from the Supabase pooler) is just discarded and
    // reconnected on the next query; without this listener it would crash the whole process.
    pool.on('error', (e) => console.error('Database connection dropped:', e.code || e.message));
  }
  return pool;
}

module.exports = { getPool };
