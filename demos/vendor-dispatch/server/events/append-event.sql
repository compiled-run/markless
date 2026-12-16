insert into job_events (job_id, kind, from_state, to_state, actor, evidence, created_at)
values (:jobId, :kind, :fromState, :toState, :actor, :evidence, :now)
returning *
