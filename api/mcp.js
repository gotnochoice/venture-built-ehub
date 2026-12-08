// Claude connector (MCP server + sign-in). See backend/mcp/server.js and docs/CLAUDE_CONNECTOR.md.
// vercel.json rewrites /mcp, /oauth/* and /.well-known/oauth-* to this one function (?r=<what>).
const { applyCors } = require('../backend/auth');
const { route } = require('../backend/mcp/server');

module.exports = async (req, res) => {
  if (applyCors(req, res)) return;
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Mcp-Protocol-Version, Mcp-Session-Id');
  res.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate');
  const name = String((req.query && req.query.r) || '');
  return route(req, res, name);
};
