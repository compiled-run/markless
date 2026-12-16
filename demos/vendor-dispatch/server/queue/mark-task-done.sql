update tasks
set status = 'done', attempts = attempts + 1
where id = :id
returning *
