-- Staff access is granted by hand from now on.
--
-- Removes the sign-up trigger added in 0044. The function is left in place,
-- so this can be undone by recreating the trigger. Existing staff rows are
-- not touched.
--
-- Applied to production on 2026-12-29 under this version. Safe to re-run.

drop trigger if exists trg_auto_grant_super_admin on auth.users;
