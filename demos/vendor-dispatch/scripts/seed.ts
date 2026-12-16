import { systemClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { seed } from '../server/seed/seed.ts';

await seed(systemClock);
const counts = await sql<{ state: string; jobs: number }[]>`
	select state, count(*) as jobs
	from jobs
	group by state
	order by state
`;
console.log(counts.map((row) => `${row.state}: ${row.jobs}`).join('\n'));
await sql.end();
