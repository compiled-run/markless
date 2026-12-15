import { systemClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { migrate } from '../server/migrate.ts';

const applied = await migrate(sql, systemClock);
console.log(applied.length === 0 ? 'Nothing to apply.' : `Applied ${applied.join(', ')}.`);
await sql.end();
