-- A vendor's price for a job; at most one per vendor and job.
create table quotes (
  id           bigint generated always as identity primary key,
  job_id       bigint not null references jobs(id),
  vendor_id    bigint not null references vendors(id),
  amount_cents bigint not null check (amount_cents > 0),
  status       text   not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at   timestamptz not null,
  unique (job_id, vendor_id)
);

-- The vendor sent to a job; the unique job_id makes a second assignment impossible.
create table assignments (
  id         bigint generated always as identity primary key,
  job_id     bigint not null unique references jobs(id),
  vendor_id  bigint not null references vendors(id),
  quote_id   bigint not null references quotes(id),
  created_at timestamptz not null
);
