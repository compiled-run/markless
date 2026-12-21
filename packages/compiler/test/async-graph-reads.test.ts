import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const compile = (source: string) =>
	compileTsrxModule({ filename: 'pages/reads.tsrx', source, symbols: [] });

test('an optional member read of an async value renders from the graph like a plain one', async () => {
	const result = await compile(`
import { computed } from '@markless/core';
export default function Reads() @{
	const order = computed(async () => ({ total: 3 }));
	<section>
		@try {
			<>
				<b>{order?.total}</b>
				<i>{JSON.stringify(order)}</i>
			</>
		} @pending {
			<p>waiting</p>
		}
	</section>
}`);
	expect(result.publicRenderPlan.diagnostics ?? []).toEqual([]);
	expect(result.semanticGraph.diagnostics).toEqual([]);
	const residues = result.renderData.chunks.flatMap((chunk) =>
		chunk.slots.flatMap((slot) => ('residue' in slot ? [slot.residue] : [])),
	);
	expect(residues).toContainEqual({
		kind: 'graph-read',
		graphNodeId: 'computed:order',
		path: ['total'],
	});
});

test('the server runner of an async value reads an app-scoped shared field from the render state', async () => {
	const result = await compile(`
import { computed, shared, state } from '@markless/core';
const settings = shared(() => {
	const prefs = state({ page: 1 });
	return { ...prefs };
}, { scope: 'app' });
export default function Reads() @{
	const s = settings();
	const rows = computed(async () => ({ page: s.page }));
	<section>
		@try {
			<p>{rows.page}</p>
		} @catch (error) {
			<p>{String(error)}</p>
		}
	</section>
}`);
	const ssr = result.publicRenderModule?.ssrModuleSource ?? '';
	expect(ssr).toContain(
		'const s=marklessSsrReadPublicPath(marklessSsrRenderStateValues.get("shared:pages/reads.tsrx#settings/state:prefs"),[]);',
	);
});

test('an optional member read of a state cell keeps its text current', async () => {
	const result = await compile(`
import { state } from '@markless/core';
export default function Reads() @{
	let cart = state({ count: 1 });
	<section>
		<button onClick={() => (cart = { count: cart.count + 1 })}>add</button>
		<b>{cart?.count}</b>
	</section>
}`);
	expect(result.semanticGraph.diagnostics).toEqual([]);
	expect(
		result.payloadArena.view.domUpdates.map((update) => [update.graphNodeId, update.path]),
	).toEqual([['state:cart', ['count']]]);
});

test('an @if testing an optional member chain reads its value through the render state like a plain member test', async () => {
	const result = await compile(`
import { computed } from '@markless/core';
export default function Reads() @{
	const item = computed(async () => ({ data: { picture: '/y.png' } as { picture: string } | null }));
	@try {
		<div>
			@if (item.data?.picture) {
				<img src={item.data.picture} alt="" />
			}
		</div>
	} @catch (error) {
		<p>{error.message}</p>
	}
}`);
	expect(result.semanticGraph.diagnostics).toEqual([]);
	const ssr = result.publicRenderModule?.ssrModuleSource ?? '';
	expect(ssr).toContain(
		'marklessSsrArm=((marklessSsrReadPublicPath(marklessSsrRenderStateValues.get("computed:item"),["data","picture"]))?0:1);',
	);
	expect(ssr).not.toContain('item.data?.picture');
	expect(result.renderData.branches[0]?.testReads).toEqual([
		{ graphNodeId: 'computed:item', path: ['data', 'picture'] },
	]);
});

test('an @if testing an optional member chain of a state cell flips on that cell', async () => {
	const result = await compile(`
import { state } from '@markless/core';
export default function Reads() @{
	let errors = state({ title: '' as string | undefined });
	<div>
		<button onClick={() => (errors = { title: 'x' })}>go</button>
		@if (errors.title?.length) {
			<p>bad</p>
		}
	</div>
}`);
	expect(result.semanticGraph.diagnostics).toEqual([]);
	expect(result.publicRenderModule?.ssrModuleSource ?? '').toContain(
		'marklessSsrArm=((marklessSsrReadPublicPath(marklessSsrRenderStateValues.get("state:errors"),["title","length"]))?0:1);',
	);
	expect(result.protocolView.branches[0]?.testReads).toEqual([
		{ source: 'errors.title?.length', graphNodeId: 'state:errors', path: ['title', 'length'] },
	]);
});
