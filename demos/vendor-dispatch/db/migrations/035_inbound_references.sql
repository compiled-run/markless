-- The references the inbound tables could not declare before jobs and vendors existed.
alter table work_orders_raw
  add constraint work_orders_raw_job_id_fkey foreign key (job_id) references jobs (id);

alter table sms_replies
  add constraint sms_replies_job_id_fkey foreign key (job_id) references jobs (id),
  add constraint sms_replies_vendor_id_fkey foreign key (vendor_id) references vendors (id);

alter table vendor_phones
  add constraint vendor_phones_vendor_id_fkey foreign key (vendor_id) references vendors (id);
