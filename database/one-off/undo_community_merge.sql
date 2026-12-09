-- UNDO the Community + Club merge. Run only if you need to put the moved people back as Community members.
-- Reads community_merge_log (written by the merge), so it only touches people the merge moved.
-- Their Club membership is kept as history (status 'withdrawn'), nothing is deleted. Safe to re-run.
-- Anyone who has since joined a Cohort (role cohort_member) is left alone.

DO $$
BEGIN
  IF to_regclass('public.community_merge_log') IS NULL THEN
    RAISE NOTICE 'Nothing to undo: community_merge_log does not exist.'; RETURN;
  END IF;

  UPDATE memberships m SET status = 'withdrawn', decided_at = CURRENT_TIMESTAMP
   WHERE m.status IN ('admitted', 'graduated')
     AND m.user_id IN (SELECT l.user_id FROM community_merge_log l WHERE l.made_membership)
     AND m.cohort_id IN (SELECT id FROM cohorts WHERE kind = 'club_track')
     AND m.user_id IN (SELECT id FROM users WHERE role = 'club_member');

  UPDATE users u SET role = CASE WHEN l.previous_role IN ('member', 'community_member') THEN l.previous_role ELSE 'community_member' END
    FROM community_merge_log l
   WHERE l.user_id = u.id AND u.role = 'club_member';

  DELETE FROM community_merge_log WHERE user_id IN (SELECT id FROM users WHERE role IN ('community_member', 'member'));
  IF to_regclass('public.leaderboard_optin') IS NOT NULL THEN
    DELETE FROM leaderboard_optin WHERE user_id IN (SELECT id FROM users WHERE role IN ('community_member', 'member'));
  END IF;
END $$;
