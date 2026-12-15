import { definePlugin } from 'nitro';
import { sql } from '../server/db.ts';

export default definePlugin((nitroApp) => {
	nitroApp.hooks.hook('close', () => sql.end());
});
