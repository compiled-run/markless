-- Every ledger entry belongs to a job; this runs last so the jobs table exists by then.
alter table ledger_entries
  add constraint ledger_entries_job_id_fkey foreign key (job_id) references jobs (id);
