-- The mobile number each vendor texts from, so an SMS reply can be traced to its vendor.
create table vendor_phones (
  phone     text   primary key,
  vendor_id bigint not null
);
