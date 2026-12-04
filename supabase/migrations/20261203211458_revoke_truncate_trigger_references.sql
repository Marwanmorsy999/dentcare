-- Clients only ever need select/insert/update/delete (gated by RLS). TRUNCATE bypasses RLS and
-- TRIGGER/REFERENCES have no use for app users, so remove them from every public table,
-- and stop future tables from inheriting them.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke truncate, references, trigger on tables from anon, authenticated;
