-- Scheduled work: a worker claims each due pending task and runs its handler once.
create table tasks (
  id         bigint generated always as identity primary key,
  type       text   not null,
  run_at     timestamptz not null,
  payload    jsonb  not null default '{}',
  status     text   not null default 'pending'
             check (status in ('pending','done','failed')),
  attempts   int    not null default 0,
  last_error text,
  created_at timestamptz not null
);

create index tasks_due on tasks (run_at, id) where status = 'pending';
