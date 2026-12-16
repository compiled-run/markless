select *
from tasks
where status = 'pending' and run_at <= :now
order by run_at, id
limit 1
for update skip locked
