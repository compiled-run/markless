-- A job has at most one agent run waiting in the queue.
create unique index tasks_one_pending_agent_run_per_job
  on tasks ((payload ->> 'jobId'))
  where type = 'dispatch_agent' and status = 'pending';
