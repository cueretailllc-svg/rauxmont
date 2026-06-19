-- Track the most recent successful sign-in per user, shown in the admin
-- investor directory. Backfill from email_verified_at, which up to now has been
-- updated on every code verification (i.e. every login).
alter table users add column if not exists last_login_at timestamptz;

update users
set last_login_at = email_verified_at
where last_login_at is null and email_verified_at is not null;
