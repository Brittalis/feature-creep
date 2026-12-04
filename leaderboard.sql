-- Feature Creep leaderboard. Paste into Supabase: SQL Editor -> New query -> Run.
create table public.scores (
  id         bigint generated always as identity primary key,
  name       text not null check (char_length(name) between 1 and 16 and name !~ '[<>]'),
  score      integer not null check (score >= 0),
  sprints    integer not null check (sprints >= 1),
  picks      integer not null default 0 check (picks between 0 and 1000),
  mode       text not null default 'normal' check (mode in ('normal','daily')),
  code       text not null default '' check (char_length(code) <= 600),
  version    text not null default '1.0' check (char_length(version) <= 16),
  created_at timestamptz not null default now()
);
create index scores_score_idx on public.scores (score desc);
create index scores_version_score_idx on public.scores (version, score desc);

-- Anyone may read and add scores. Nobody but you (in the dashboard) may edit or delete them.
alter table public.scores enable row level security;
drop policy if exists "public read" on public.scores;
create policy "public read"   on public.scores for select to anon using (true);
drop policy if exists "public insert" on public.scores;
create policy "public insert" on public.scores for insert to anon with check (true);

-- Newer Supabase projects don't give the public role access to new tables automatically.
grant select, insert on public.scores to anon;
grant usage on sequence public.scores_id_seq to anon;

-- Already created the table? Run this to lift the score/sprint caps:
-- alter table public.scores drop constraint if exists scores_score_check;
-- alter table public.scores drop constraint if exists scores_sprints_check;
-- alter table public.scores add constraint scores_score_check check (score >= 0);
-- alter table public.scores add constraint scores_sprints_check check (sprints >= 1);

-- Migration for an existing table (run once). Existing scores are counted as version 1.0.
-- alter table public.scores add column version text not null default '1.0' check (char_length(version) <= 16);
-- create index scores_version_score_idx on public.scores (version, score desc);

-- Feedback box (1.2+). Run once. Anyone may send feedback; only you can read it, in the dashboard (Table Editor -> feedback).
create table if not exists public.feedback (
  id         bigint generated always as identity primary key,
  message    text not null check (char_length(message) between 1 and 1000),
  version    text not null default '' check (char_length(version) <= 16),
  code       text not null default '' check (char_length(code) <= 600),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
drop policy if exists "public insert feedback" on public.feedback;
create policy "public insert feedback" on public.feedback for insert to anon with check (true);
grant insert on public.feedback to anon;

-- Build codes got longer in 1.3 (fc2 format). Safe to re-run; lifts the old 400-character cap on existing projects.
alter table public.scores drop constraint if exists scores_code_check;
alter table public.scores add constraint scores_code_check check (char_length(code) <= 600);
alter table public.feedback drop constraint if exists feedback_code_check;
alter table public.feedback add constraint feedback_code_check check (char_length(code) <= 600);

-- Feedback kind (1.7.2): Bug / Idea / Other picker on the feedback box. Safe to re-run.
alter table public.feedback add column if not exists kind text not null default 'other';
alter table public.feedback drop constraint if exists feedback_kind_check;
alter table public.feedback add constraint feedback_kind_check check (kind in ('bug','idea','other'));

-- Feedback run length (1.7.2): seconds into the run when feedback was sent (0 = no run yet). Safe to re-run.
alter table public.feedback add column if not exists duration integer not null default 0;
alter table public.feedback drop constraint if exists feedback_duration_check;
alter table public.feedback add constraint feedback_duration_check check (duration between 0 and 86400);
