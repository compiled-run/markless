-- Each external work order exactly as it arrived, with the job it became or why it could not be mapped.
create table work_orders_raw (
  id            bigint generated always as identity primary key,
  source        text  not null,
  external_id   text  not null,
  payload       jsonb not null,
  received_at   timestamptz not null,
  job_id        bigint,
  mapping_error jsonb,
  unique (source, external_id)
);
