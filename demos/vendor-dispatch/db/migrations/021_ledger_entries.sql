-- Money for a job in integer cents; rows are never changed, a mistake is corrected by a new row.
create table ledger_entries (
  id           bigint generated always as identity primary key,
  job_id       bigint not null,
  kind         text   not null check (kind in ('invoice','payment','refund')),
  amount_cents bigint not null check (amount_cents > 0),
  memo         text,
  created_at   timestamptz not null
);

create index ledger_entries_job on ledger_entries (job_id);

create function ledger_entries_refuse_change() returns trigger language plpgsql as $$
begin
  raise exception 'ledger entries are never changed or deleted; record a correcting entry instead';
end;
$$;

create trigger ledger_entries_append_only
  before update or delete on ledger_entries
  for each row execute function ledger_entries_refuse_change();
