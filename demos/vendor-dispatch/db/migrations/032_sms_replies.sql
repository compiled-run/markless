-- Every SMS reply received, with what it led to, including replies that changed nothing.
create table sms_replies (
  message_id  text   primary key,
  from_phone  text   not null,
  body        text   not null,
  vendor_id   bigint,
  job_id      bigint,
  outcome     text   not null
              check (outcome in ('confirmed','declined','no_open_offer','unknown_number','unreadable')),
  received_at timestamptz not null
);
