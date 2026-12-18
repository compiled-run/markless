/**
 * A fragment arm has text but no element of its own. Bound to the element
 * around the branch, its refresh set that element's text and erased both arms'
 * markers along with whatever the sibling arm had rendered. These pin the read
 * leaving the module's element-bound updates and arriving as a branch content
 * read instead, so the refresh replaces the arm's own marker range.
 */
import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const source = `import { state } from '@markless/core';

export default function Page() @{
	let count = state(0);

	<div>
		@if (count > 0) {
			<>{count}</>
		} @else {
			<span>count is {count}</span>
		}
	</div>
}
`;

async function view() {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsrx',
		source,
		symbols: [],
	});
	expect(result.semanticGraph.diagnostics).toEqual([]);
	return result.protocolView;
}

test('the fragment arm binds no update to the element around the branch', async () => {
	const payload = await view();

	expect(payload.domUpdates).toEqual([]);
	expect(payload.locators.map((locator) => locator.tagName)).toEqual([]);
});

test('the fragment arm read arrives as a branch content read that owns its text node', async () => {
	const [branch] = payload(await view());

	expect(branch.contentReads).toEqual([
		{ graphNodeId: 'state:count', path: [], source: 'count', text: { arm: 0, node: 0 } },
	]);
	expect(branch.symbolId).toBeTruthy();
});

// The sibling arm owns an element, so its read stays element-bound and arm-scoped.
test('the element arm keeps its own host-bound update', async () => {
	const [branch] = payload(await view());

	expect(branch.armRecords?.[0]?.domUpdates ?? []).toEqual([]);
	expect(branch.armRecords?.[1]?.domUpdates).toMatchObject([
		{ hostNodeId: 'h1', target: { kind: 'text', prefix: 'count is ' } },
	]);
});

test('a module with no arm-scoped read carries no content reads', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Plain.tsrx',
		source: `import { state } from '@markless/core';

export default function Plain() @{
	let count = state(0);

	<div><span>{count}</span></div>
}
`,
		symbols: [],
	});

	expect(result.payloadArena.view).not.toHaveProperty('branchContentReads');
	expect(result.protocolView.domUpdates).toHaveLength(1);
});

function payload(viewPayload: Awaited<ReturnType<typeof view>>) {
	const branches = viewPayload.branches ?? [];
	expect(branches).toHaveLength(1);
	return branches;
}

// Text beside elements in an arm owns the node its static markup places it at, counted past the arm's start comment.
test('text written beside an arm element is placed by its position and static affixes', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Beside.tsrx',
		source: `import { state } from '@markless/core';

export default function Beside() @{
	let revision = state(1);

	<section>
		@if (revision > 0) {
			<>
				<b>Now</b>
				Revision {revision} seen
				<input name="typed" />
			</>
		}
	</section>
}
`,
		symbols: [],
	});
	expect(result.semanticGraph.diagnostics).toEqual([]);
	const [branch] = result.protocolView.branches ?? [];
	expect(branch?.contentReads).toEqual([
		{
			graphNodeId: 'state:revision',
			path: [],
			source: 'revision',
			text: { arm: 0, node: 1, prefix: 'Revision ', suffix: ' seen' },
		},
	]);
});

test('a component among the arm children leaves the text unplaced, so the arm re-renders as before', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Mixed.tsrx',
		source: `import { state } from '@markless/core';

function Tag() @{
	<i>tag</i>
}

export default function Mixed() @{
	let revision = state(1);

	<section>
		@if (revision > 0) {
			<>
				<Tag />
				Revision {revision}
			</>
		}
	</section>
}
`,
		symbols: [],
	});
	const [branch] = result.protocolView.branches ?? [];
	expect(branch?.contentReads?.[0]).not.toHaveProperty('text');
});

// The build ships the arm-text writer only when some module demands it, so an app with none pays nothing for it.
test('a module with placed arm text demands the arm-text runtime; one without does not', async () => {
	const placed = await compileTsrxModule({ filename: 'src/Page.tsrx', source, symbols: [] });
	expect(placed.runtimeDemandMap?.armText).toBe(true);
	const unplaced = await compileTsrxModule({
		filename: 'src/Plain.tsrx',
		source: `import { state } from '@markless/core';

export default function Plain() @{
	let count = state(0);

	<div>
		@if (count > 0) {
			<span>{count}</span>
		}
	</div>
}
`,
		symbols: [],
	});
	expect(unplaced.runtimeDemandMap).not.toHaveProperty('armText');
});
