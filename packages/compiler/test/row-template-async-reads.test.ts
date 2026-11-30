import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A row expression that reads an async computed names it, so the browser reads that computed's value, not its snapshot.
const source = (expression: string) => `
import { computed, state } from '@markless/core';

export default function Side() @{
	const data = computed(async () => ({ owner: { username: 'kody' }, items: [{ id: 'a' }] }));
	let mark = state('x');
	<main>
		@try {
			<ul>
				@for (const item of data.items; key item.id) {
					<li><a href={${expression}}>{item.id}</a></li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
	</main>
}`;

test("a row reading the list's async value lists it under asyncReads; one reading state does not", async () => {
	const result = await compileTsrxModule({
		filename: 'src/Side.tsrx',
		source: source("'/' + data.owner.username + '/' + item.id"),
		symbols: [],
	});
	const repeats = [
		...(result.protocolView.keyedRepeats ?? []),
		...result.protocolView.asyncBoundaries.flatMap((boundary) =>
			[boundary.armRecords ?? []]
				.flat()
				.flatMap((set) => (set as { keyedRepeats?: [] }).keyedRepeats ?? []),
		),
	] as Array<{ rowTemplate?: { asyncReads?: ReadonlyArray<string> } }>;
	expect(repeats.map((repeat) => repeat.rowTemplate?.asyncReads)).toEqual([['computed:data']]);
	const plain = await compileTsrxModule({
		filename: 'src/Side.tsrx',
		source: source("'/' + mark + '/' + item.id"),
		symbols: [],
	});
	expect(
		(plain.protocolView.keyedRepeats ?? []).map(
			(repeat) =>
				(repeat as { rowTemplate?: { asyncReads?: unknown } }).rowTemplate?.asyncReads,
		),
	).toEqual([undefined]);
});
