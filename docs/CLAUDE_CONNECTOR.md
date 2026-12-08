# Claude connector for the hub

Lets an admin ask Claude (claude.ai or Claude Code) things like "how did the hub do this week?" or "who is open to
work in Lagos?" and have Claude read the answers straight from the hub. It works like the Slack connector.

**Read-only. Admins only. Numbers and boards only** - no emails, private messages, journal entries or report text.

## Switch it on (once)

1. In Vercel -> Project -> Settings -> Environment Variables add:
   - `MCP_ENABLED` = `true`
   - `SITE_URL` = your hub's web address, e.g. `https://hub.venturebuilt.club` (no trailing slash)
2. Redeploy.
3. In Claude: Settings -> Connectors -> Add custom connector.
   - Name: Venture Built Hub
   - URL: `https://<your hub address>/mcp`
   - Click Connect. A sign-in page opens. Sign in with your **hub admin** email and password.
   (On a Team/Enterprise plan the organisation owner adds the connector once; each admin then signs in themselves.)
4. Start a chat and ask. Claude lists the tools it can use ("list_chapters", "hub_analytics", ...).

No SQL to run and no extra serverless function slots beyond one (the project now uses 10 of 12).

## What Claude can read

| Tool | What it returns |
|---|---|
| `list_chapters` | chapter names and ids |
| `hub_analytics` | members by tier, new sign-ups, active members, activation, dormant, weekly trend (counts only) |
| `recent_activity` | latest sign-ups, applications, learning, check-ins, connections, projects, room posts, reports (names shown, as in the admin page; no private message or journal text) |
| `co_builders_board` | members on the Co-builders board (no emails) |
| `open_to_work_board` | members open to work / volunteering with skills (no emails) |
| `list_opportunities` | opportunities for a chapter |
| `engagement_summary` | this week's engagement numbers |
| `moderation_summary` | open reports as counts only |
| `setup_check` | whether any SQL is still missing |

A chapter admin only sees their own chapter. A super admin can choose any chapter or "all".

## Disconnect / revoke

- One admin: remove the connector in Claude's settings. Their access also stops the moment they stop being an admin
  or are suspended (it is checked on every request).
- Everyone at once: set `MCP_REVOKE_BEFORE` to the current date/time (ISO, e.g. `2026-11-20T12:00:00Z`) and redeploy.
  Every connector token issued before that stops working.
- Switch the whole thing off: set `MCP_ENABLED` to `false` (or delete it) and redeploy.

## How it is kept safe

- Off by default; nothing is reachable until `MCP_ENABLED=true`.
- Sign-in uses the same password check and the same 5-wrong-tries lock-out as the hub login. Only `super_admin` and
  `chapter_admin` can connect; members get a clear "only admins" message.
- Standard OAuth with PKCE. Claude may only be sent back to claude.ai / claude.com callback addresses (or a local
  address for Claude Code). Codes last 5 minutes; access tokens 1 hour; refresh tokens 30 days.
- Connector tokens are signed with a key derived from `JWT_SECRET`, so they can never be used as a hub login, and a
  hub login can never be used on the connector.
- Every tool runs the hub's own admin endpoints as the signed-in admin, so the same chapter rules apply.
- Tools are marked read-only. There is no tool that writes, sends or deletes anything.

Code: `api/mcp.js`, `backend/mcp/server.js` (sign-in + protocol), `backend/mcp/tools.js` (the tools), `backend/mcp/sign.js`.
