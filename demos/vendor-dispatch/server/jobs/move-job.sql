update jobs
set state = :to, proposed_quote_id = null, updated_at = :now
where id = :id and state = :from
returning *
