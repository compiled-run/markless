-- Append-only history of a job: every transition, agent decision and note.
create table job_events (
  id         bigint generated always as identity primary key,
  job_id     bigint not null references jobs(id),
  kind       text   not null check (kind in ('transition', 'agent_decision', 'note')),
  from_state text,
  to_state   text,
  actor      text   not null,
  evidence   jsonb  not null default '{}',
  created_at timestamptz not null
);

create function job_events_refuse_change() returns trigger language plpgsql as $$
begin
  raise exception 'job_events is append-only: % refused', tg_op;
end;
$$;

create trigger job_events_append_only
  before update or delete on job_events
  for each row execute function job_events_refuse_change();
