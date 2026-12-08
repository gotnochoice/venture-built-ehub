// "Has this migration been run yet?" - lets new features ship before their
// SQL is applied without breaking anything. A positive answer is cached for
// good; a negative one is re-checked at most once a minute, so running the
// migration takes effect without a redeploy.
const cache = new Map();

async function hasColumns(pool, table, columns) {
  const key = `${table}:${columns.join(',')}`;
  const hit = cache.get(key);
  if (hit && (hit.ok || Date.now() - hit.at < 60000)) return hit.ok;
  let ok = false;
  try {
    const r = await pool.query(
      `SELECT COUNT(*)::int AS n FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = $1 AND column_name = ANY($2)`,
      [table, columns]
    );
    ok = r.rows[0].n === columns.length;
  } catch (e) {
    ok = false;
  }
  cache.set(key, { ok, at: Date.now() });
  return ok;
}

module.exports = { hasColumns };
