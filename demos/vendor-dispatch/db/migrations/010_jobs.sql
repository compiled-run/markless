-- A piece of work at a site, moving through the states its CHECK lists.
create table jobs (
  id         bigint generated always as identity primary key,
  site_id    bigint not null references sites(id),
  trade      text   not null,
  title      text   not null,
  state      text   not null default 'new'
             check (state in ('new', 'quoting', 'awaiting_approval', 'assigned',
                              'in_progress', 'completed', 'cancelled')),
  created_at timestamptz not null,
  updated_at timestamptz not null
);
