import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// An attach inside a child an @if arm rebuilds reads its prop as the edge passed it, not as the page's own props.
const page = (passed: string) => `import { state } from '@markless/core';
import { sketch } from './sketch.ts';

function Frame({ tone }: { readonly tone: string }) @{
	<div attach={sketch(tone)}></div>
}

export default function Gallery() @{
	let shown = state(false);
	let hue = state('red');

	<main>
		<button type="button" onClick={() => (shown = true)}>Show</button>
		@if (shown) {
			<Frame tone={${passed}} />
		}
	</main>
}
`;

async function armBehavior(passed: string) {
	const result = await compileTsrxModule({ filename: 'src/gallery.tsui', source: page(passed), symbols: [] });
	const branch = result.protocolView?.branches[0] as
		| { readonly armRecords?: ReadonlyArray<{ readonly behaviors: ReadonlyArray<Record<string, unknown>> }> }
		| undefined;
	return branch?.armRecords?.[0]?.behaviors[0];
}

test('a constant prop reaches the attach as its input value', async () => {
	const behavior = await armBehavior('"green"');
	expect(behavior?.inputValues).toEqual(['green']);
	expect(behavior?.inputGraphReads).toBeUndefined();
});

test('a state prop reaches the attach as a read of that state', async () => {
	const behavior = await armBehavior('hue');
	expect(behavior?.inputGraphReads).toEqual([
		expect.objectContaining({ inputIndex: 0, graphNodeId: 'state:hue', path: [] }),
	]);
});
