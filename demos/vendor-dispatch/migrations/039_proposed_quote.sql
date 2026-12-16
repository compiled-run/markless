-- The quote the agent proposed; only a job awaiting approval has one.
alter table jobs
  add column proposed_quote_id bigint references quotes(id);

update jobs
set proposed_quote_id = (
  select (job_events.evidence ->> 'quoteId')::bigint
  from job_events
  where job_events.job_id = jobs.id
    and job_events.to_state = 'awaiting_approval'
  order by job_events.id desc
  limit 1
)
where jobs.state = 'awaiting_approval';

alter table jobs
  add constraint jobs_proposal_only_while_awaiting_approval
  check (proposed_quote_id is null or state = 'awaiting_approval');
