select
	id::numeric as "id",
	type,
	run_at as "runAt",
	payload,
	status,
	attempts,
	last_error as "lastError",
	created_at as "createdAt"
from tasks
where status = 'pending' and run_at <= :now
order by run_at, id
limit 1
for update skip locked
