import { state } from '@markless/core';
import History, { type Entry } from './history.tsrx';
import { pressed } from './load.ts';

const seed: Entry[] = [
	{ id: 2, kind: 'detail', notes: ['d', 'e'], tags: ['v', 'w'] },
	{ id: 1, kind: 'detail', notes: ['a', 'b', 'c'], tags: ['x', 'y', 'z'] },
	{ id: 3, kind: 'plain', notes: [], tags: [] },
];

export default function HistoryPage() @{
	let entries = state<Entry[]>(seed);
	<main>
		<button id="same" onClick={() => { pressed(); entries = entries.map((entry) => ({ ...entry, notes: [...entry.notes], tags: [...entry.tags] })); }}>same</button>
		<button
			id="change"
			onClick={() => {
				pressed();
				entries = entries.map((entry) =>
					entry.id === 1 ? { ...entry, notes: ['c', 'a', 'n'], tags: ['z', 'x', 'q'] } : { ...entry, notes: [...entry.notes], tags: [...entry.tags] },
				);
			}}
		>
			change
		</button>
		<History entries={entries} />
	</main>
}
