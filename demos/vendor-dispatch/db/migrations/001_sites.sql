-- A place where work is done; vendors are matched to it by distance.
create table sites (
  id   bigint generated always as identity primary key,
  name text not null,
  lat  double precision not null check (lat between -90 and 90),
  lng  double precision not null check (lng between -180 and 180)
);
