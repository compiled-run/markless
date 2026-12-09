import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A test read through `?.` is the graph read of the same path, for the branch and for the @try that waits on it.
test('@if (me?.imageKey) reads the graph path me.imageKey', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Photo.tsrx',
		symbols: [],
		source: `
import { computed } from '@markless/core';

export default function Photo() @{
	const me = computed(async () => null as { imageKey: string | null } | null);
	<main>
		@try {
			@if (me?.imageKey) {
				<img src="/photo.png" />
			}
		} @pending {
			<p>wait</p>
		}
	</main>
}`,
	});
	const [branch] = result.renderData.branches;
	expect(branch!.testReads.map((read) => [read.graphNodeId, read.path])).toEqual([
		['computed:me', ['imageKey']],
	]);
	const [boundary] = result.protocolView.asyncBoundaries;
	expect(boundary!.asyncReads.map((read) => [read.graphNodeId, read.path])).toEqual([
		['computed:me', ['imageKey']],
	]);
});
