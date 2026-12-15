-- A company that can be sent to jobs within its own service radius.
create table vendors (
  id                bigint generated always as identity primary key,
  name              text             not null,
  lat               double precision not null check (lat between -90 and 90),
  lng               double precision not null check (lng between -180 and 180),
  service_radius_km double precision not null check (service_radius_km > 0),
  active            boolean          not null default true
);

-- A trade a vendor is licensed for, and until when.
create table vendor_trades (
  vendor_id      bigint      not null references vendors(id),
  trade          text        not null,
  licensed_until timestamptz not null,
  primary key (vendor_id, trade)
);

create function great_circle_km(from_lat double precision, from_lng double precision,
                                to_lat double precision, to_lng double precision)
returns double precision language sql immutable as $$
  select 2 * 6371 * asin(sqrt(
    power(sin(radians(to_lat - from_lat) / 2), 2)
    + cos(radians(from_lat)) * cos(radians(to_lat)) * power(sin(radians(to_lng - from_lng) / 2), 2)
  ))
$$;
