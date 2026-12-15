-- The jobs shape from the design, for tests only until the jobs migration is merged; sites does not exist yet, so site_id has no reference.
create table if not exists jobs (
  id         bigint generated always as identity primary key,
  site_id    bigint not null,
  trade      text   not null,
  title      text   not null,
  state      text   not null default 'new'
             check (state in ('new','quoting','awaiting_approval','assigned',
                              'in_progress','completed','cancelled')),
  created_at timestamptz not null,
  updated_at timestamptz not null
);
