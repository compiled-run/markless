-- A job that is assigned, in progress or completed has a live assignment, checked when the transaction commits.
create function check_job_has_live_assignment(checked_job_id bigint) returns void language plpgsql as $$
begin
  if exists (
    select 1
    from jobs
    where jobs.id = checked_job_id
      and jobs.state in ('assigned', 'in_progress', 'completed')
      and not exists (
        select 1
        from assignments
        where assignments.job_id = jobs.id
          and assignments.status <> 'declined'
      )
  ) then
    raise exception 'job % has no live assignment', checked_job_id
      using errcode = 'check_violation', constraint = 'jobs_need_live_assignment';
  end if;
end;
$$;

create function jobs_check_live_assignment() returns trigger language plpgsql as $$
begin
  perform check_job_has_live_assignment(new.id);
  return null;
end;
$$;

create function assignments_check_live_assignment() returns trigger language plpgsql as $$
begin
  perform check_job_has_live_assignment(old.job_id);
  return null;
end;
$$;

create constraint trigger jobs_need_live_assignment
  after insert or update of state on jobs
  deferrable initially deferred
  for each row execute function jobs_check_live_assignment();

create constraint trigger assignments_keep_jobs_assigned
  after update of status, job_id or delete on assignments
  deferrable initially deferred
  for each row execute function assignments_check_live_assignment();
