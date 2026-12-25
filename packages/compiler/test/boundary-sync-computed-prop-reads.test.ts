import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A @try reading a sync computed over an async computed and a prop follows the computed, never the prop:
// a placement may pass the prop a literal, which has no live value to follow.
async function boundaryReads(source: string) {
	const result = await compileTsrxModule({ filename: '/src/Tasks.tsrx', source, symbols: [] });
	return result.protocolView.asyncBoundaries[0]!.asyncReads.map((read) => read.graphNodeId);
}

const tasks = (visible: string) => `import { computed } from '@markless/core';

export function Tasks({ perPage, offset }: { readonly perPage: number; readonly offset: number }) @{
	const data = computed(async () => ['a', 'b', 'c', 'd']);
	const visible = computed(() => ${visible});

	@try {
		<p>{visible.length}</p>
	} @pending {
		<p>loading</p>
	}
}
`;

test('a sync computed over an async computed and a prop waits on the async value and follows the computed', async () => {
	const reads = await boundaryReads(tasks('data.slice(0, perPage)'));
	expect(reads).toContain('computed:data');
	expect(reads).toContain('computed:visible');
	expect(reads.some((id) => id.startsWith('prop:'))).toBe(false);
});

test('two props behind a chain of sync computeds stay off the reads', async () => {
	const reads = await boundaryReads(tasks('data.slice(offset, offset + perPage)'));
	expect(reads.some((id) => id.startsWith('prop:'))).toBe(false);
});
