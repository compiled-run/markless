import { definePlugin } from 'nitro';
import { closePool, note } from '../server/pool.ts';

export default definePlugin((nitroApp) => {
	note('start');
	process.once('exit', () => note('exit'));
	nitroApp.hooks.hook('close', () => {
		note('stop');
		closePool();
	});
});
