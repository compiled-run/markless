import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A value built from constants the component declares never goes stale, so an arm over async tests rebuilds it.
test('an attribute from a body constant inside an @if over async values reads a constant node', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Owner.tsrx',
		symbols: [],
		source: `
import { computed } from '@markless/core';

export default function Owner() @{
	const data = computed(async () => ({ id: 'kody' }));
	const me = computed(async () => ({ id: 'kody' }) as { id: string } | null);
	const base = 'block';
	const linkClass = base + ' py-2';
	<main>
		@try {
			<ul>
				@if (me && me.id === data.id) {
					<li><a href="/items/x" class={linkClass}>New</a></li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
	</main>
}`,
	});
	expect(
		(result.symbolModules.diagnostics ?? []).map((diagnostic) => diagnostic.code),
	).not.toContain('MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED');
	const slot = result.renderData.chunks
		.flatMap((chunk) => chunk.slots)
		.find((candidate) => candidate.kind === 'attribute' && candidate.name === 'class');
	const residue = (slot as { residue: { kind: string; graphNodeId?: string } }).residue;
	expect(residue.kind).toBe('graph-read');
	const binding = result.semanticGraph.graphBindings.find(
		(entry) => entry.id === residue.graphNodeId,
	);
	expect(binding?.dependencies ?? []).toEqual([]);
});
