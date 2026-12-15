-- The trade name each external trade code stands for; a missing code is fixed by adding a row, then remapping.
create table trade_codes (
  code  text primary key,
  trade text not null
);

insert into trade_codes (code, trade) values
  ('PLMB', 'plumbing'),
  ('ELEC', 'electrical'),
  ('HVAC', 'heating'),
  ('ROOF', 'roofing'),
  ('LOCK', 'locksmith'),
  ('GLAZ', 'glazing');
