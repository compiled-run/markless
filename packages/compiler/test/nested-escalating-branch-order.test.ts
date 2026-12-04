import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A render gives each escalating @if the records in its range in list order, so an
// escalating @if nested in another is listed first and keeps its own list record.
const page = (row: string) => `import { state } from '@markless/core';
export default function Page() @{
	let shown = state(true);
	let open = state(false);
	let list = state([{ key: 'a', label: 'A' }]);
	<article>
		@if (shown) {
			<>
				@if (open) {
					<ul>
						@for (const row of list; key row.key) {
							${row}
						}
					</ul>
				}
			</>
		}
	</article>
}
`;

async function branches(source: string) {
	const result = await compileTsrxModule({ filename: 'src/page.tsrx', source, symbols: [] });
	return (result.protocolView.branches ?? []).map((branch) => ({
		id: branch.id,
		escalates: 'escalates' in branch && branch.escalates === true,
		startIndex: (branch.startAnchor as { index: number }).index,
	}));
}

test('an escalating @if inside another escalating @if is listed before it', async () => {
	expect(await branches(page('<li>{row["label"] ?? ""}</li>'))).toEqual([
		{ id: 'branch-site:1', escalates: true, startIndex: 2 },
		{ id: 'branch-site:0', escalates: true, startIndex: 0 },
	]);
});

test('an escalating @if holding a flipping @if keeps document order', async () => {
	expect(await branches(page('<li>{row.label}</li>'))).toEqual([
		{ id: 'branch-site:0', escalates: true, startIndex: 0 },
		{ id: 'branch-site:1', escalates: false, startIndex: 2 },
	]);
});
