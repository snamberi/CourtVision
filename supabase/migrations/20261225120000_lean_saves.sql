-- Smaller cloud saves. Paste the whole file into Supabase's SQL Editor and run it. Safe to run again.
--
-- What it changes:
--   * Three empty columns on public.progress (one row a player). The big, slow-changing parts of a save (finished
--     careers, and the card album with its team sets) go there gzip-compressed, the next time each player syncs or
--     within a day or so for everyone else. `marks` holds a short fingerprint of each part, so devices and the server
--     only read what changed. No save is touched by this file, and nothing a player has is removed.
--   * A nightly tidy-up of Postgres' own log of scheduled jobs (cron.job_run_details), which grows by about 340 rows a
--     day for good: entries older than three days go. It also stops the check that waits for Update 51's release once
--     that release has been seen; the check itself does nothing after that.
--
-- The game works the same before and after it, in either order with the release: without the columns, saves stay whole
-- in `data`. To change a save by hand afterwards, set updated_at = now() in the same update, or devices won't notice.
begin;

alter table public.progress
  add column if not exists marks jsonb,
  add column if not exists careers bytea,
  add column if not exists cards bytea;
-- They arrive compressed, so Postgres needn't try again.
alter table public.progress alter column careers set storage external;
alter table public.progress alter column cards set storage external;
comment on column public.progress.marks is 'Fingerprints of data, careers and cards, valid while marks.at equals updated_at (src/cloud/saveParts.ts).';

create or replace function cv_dev_private.tidy_job_log() returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from cron.job_run_details where start_time < now() - interval '3 days';
  if to_regclass('cv_dev_private.gm_awards_release') is not null
    and exists (select 1 from cv_dev_private.gm_awards_release where update_number = 51 and released_at is not null)
    and exists (select 1 from cron.job where jobname = 'courtvision-gm-awards-release-check')
  then perform cron.unschedule('courtvision-gm-awards-release-check'); end if;
end;
$$;
revoke all on function cv_dev_private.tidy_job_log() from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('courtvision-tidy-job-log', '41 3 * * *', 'select cv_dev_private.tidy_job_log()');

notify pgrst, 'reload schema';
commit;
