-- An assignment is offered to the vendor, who confirms or declines it; a declined job can be offered again.
alter table assignments
  add column status text not null default 'offered' check (status in ('offered', 'confirmed', 'declined'));

alter table assignments drop constraint assignments_job_id_key;

create unique index assignments_one_live_per_job on assignments (job_id) where status <> 'declined';
