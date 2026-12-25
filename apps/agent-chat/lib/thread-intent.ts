// T3's rule for loading a thread before its press (useThreadIntentPrefetch.ts), with its times.
import { holdThread } from './t3-client.ts';

const REST = 150;
// A tap leaves the row before its click opens the thread, so the hold outlives the pointer.
const RELEASE = 1_000;

type Row = { timer?: ReturnType<typeof setTimeout>; release?: () => void };

export function threadIntents(hold: (origin: string, threadId: string) => () => void) {
	const rows = new Map<string, Row>();
	const rowOf = (id: string) => {
		const row = rows.get(id) ?? {};
		rows.set(id, row);
		clearTimeout(row.timer);
		return row;
	};
	const press = (origin: string, id: string) => {
		const row = rowOf(id);
		if (origin !== '') row.release ??= hold(origin, id);
	};
	return {
		press,
		rest(origin: string, id: string) {
			const row = rowOf(id);
			row.timer = setTimeout(() => press(origin, id), row.release === undefined ? REST : 0);
		},
		leave(id: string) {
			const row = rowOf(id);
			if (row.release === undefined) rows.delete(id);
			else row.timer = setTimeout(() => {
				rows.delete(id);
				row.release?.();
			}, RELEASE);
		},
	};
}

export const threadIntent = threadIntents(holdThread);
