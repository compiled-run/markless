import { DatabaseSync } from 'node:sqlite';

let open: DatabaseSync | undefined;

export function database(): DatabaseSync {
	if (open) return open;
	open = new DatabaseSync(':memory:');
	open.exec(`
create table jobs (id integer primary key, title text not null);
create table ledger (id integer primary key, job_id integer not null, cents integer not null);
create table sessions (token text primary key, user text not null);
insert into jobs (id, title) values (4, 'Roof'), (5, 'Kitchen');
insert into ledger (job_id, cents) values (4, 1000), (5, 2000);
`);
	const session = open.prepare('insert into sessions (token, user) values (?, ?)');
	for (let viewer = 0; viewer < 2000; viewer++) session.run(`s${viewer}`, `user${viewer}`);
	return open;
}
