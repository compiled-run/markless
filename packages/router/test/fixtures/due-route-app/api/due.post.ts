import { store } from '../server/store.ts';

// The app's due route: runs every row whose time has come, then says when the next one is due.
export default async function runDue() {
	let ran = 0;
	while (await store<{ id: number } | null>('claim', { by: 'due-route' })) ran++;
	const { runAt } = await store<{ runAt: number | null }>('next');
	return { ran, nextDue: runAt === null ? null : new Date(runAt) };
}
