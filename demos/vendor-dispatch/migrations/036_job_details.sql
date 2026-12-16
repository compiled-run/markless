-- What the work involves and how urgent it is; both are empty for a job entered without them.
alter table jobs
  add column description text,
  add column priority text check (priority in ('emergency', 'urgent', 'routine', 'planned'));
