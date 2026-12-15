-- One row per webhook delivery already handled, so a repeated delivery changes nothing.
create table webhook_receipts (
  provider        text not null,
  idempotency_key text not null,
  received_at     timestamptz not null,
  primary key (provider, idempotency_key)
);
