-- One note per row; pages/notes.tsrx lists them.
create table notes (
  id bigint generated always as identity primary key,
  body text not null
);

insert into notes (body) values
  ('Add a table with a new file in migrations/, then run the migrate script.'),
  ('Change what this page shows in server/list-notes.sql.');
