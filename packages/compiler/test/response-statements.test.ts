import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import type { ServerOnlyProp } from '../src/index.ts';

const HTTP: ServerOnlyProp = {
	exportName: 'default',
	propName: 'http',
	description: 'the request and the response being written',
};

async function compile(source: string, serverOnlyProps: readonly ServerOnlyProp[] = [HTTP]) {
	const compiled = await compileTsrxModule({
		filename: 'pages/order.tsrx',
		source,
		symbols: [],
		...(serverOnlyProps.length > 0 ? { serverOnlyProps } : {}),
	});
	return {
		compiled,
		errors: collectTsrxModuleDiagnostics(compiled).filter(
			(diagnostic) => diagnostic.severity === 'error',
		),
		ssr: compiled.publicRenderModule.ssrModuleSource ?? '',
	};
}

const statusFromLookup = `import { computed } from '@markless/core';
import { findOrder } from './orders.ts';

export default function OrderPage({ params, http }: { params: { id: string }; http: { response: { status?: number } } }) @{
	const order = computed(async () => findOrder(params.id));
	if (order === null) http.response.status = 404;
	<main>
		@try {
			@if (order === null) { <h1>No such order</h1> } @else { <h1>{order.name}</h1> }
		} @pending { <p>Loading</p> } @catch { <p>Failed</p> }
	</main>
}`;

test.fails('a page-body statement that reads an async value and writes the server-only prop is a response statement', async () => {
	const { compiled, errors } = await compile(statusFromLookup);

	expect(errors).toEqual([]);
	const statements = compiled.semanticGraph.responseStatements ?? [];
	expect(statements).toHaveLength(1);
	expect(statements[0]).toMatchObject({
		componentName: 'OrderPage',
		asyncGraphNodeIds: ['computed:order'],
	});
	const span = statements[0]!.sourceSpan;
	expect(statusFromLookup.slice(span.start, span.end)).toBe(
		'if (order === null) http.response.status = 404;',
	);
});

test.fails('the server render runs a response statement once its value has settled, never with the value unbound', async () => {
	const { ssr } = await compile(statusFromLookup);
	const renderStart = ssr.indexOf('async function marklessRenderSsr');
	const registry = ssr.indexOf('const marklessSsrAsyncRunnerDefinitions');
	const waits = ssr.indexOf('marklessSsrSettledValues(');
	const statement = ssr.indexOf('if (order === null) http.response.status = 404;');

	expect(renderStart).toBeGreaterThan(-1);
	expect(registry).toBeGreaterThan(renderStart);
	expect(waits).toBeGreaterThan(registry);
	expect(statement).toBeGreaterThan(waits);
	expect(ssr.indexOf('if (order === null) http.response.status = 404;', statement + 1)).toBe(-1);
});

test('a page that sets its status without reading an async value emits no wait', async () => {
	const { compiled, ssr } = await compile(`import { computed } from '@markless/core';
import { findOrder } from './orders.ts';

export default function OrderPage({ params, http }: { params: { id: string }; http: { response: { status?: number } } }) @{
	const order = computed(async () => findOrder(params.id));
	if (params.id === 'gone') http.response.status = 410;
	<main>
		@try { <h1>{order.name}</h1> } @pending { <p>Loading</p> }
	</main>
}`);

	expect(compiled.semanticGraph.responseStatements).toBeUndefined();
	expect(ssr).not.toContain('marklessSsrSettledValues');
});

test.fails.each([
	[
		'a page-body statement that reads an async value but never touches the server-only prop',
		`import { computed } from '@markless/core';
import { findOrder } from './orders.ts';

export default function OrderPage({ params }: { params: { id: string } }) @{
	const order = computed(async () => findOrder(params.id));
	if (order === null) console.log('missing');
	<main>@try { <h1>{order.name}</h1> } @pending { <p>Loading</p> }</main>
}`,
		[HTTP],
	],
	[
		'a body statement in a component with no server-only prop',
		`import { computed } from '@markless/core';
import { findOrder } from './orders.ts';

export default function Order({ id, onMissing }: { id: string; onMissing: () => void }) @{
	const order = computed(async () => findOrder(id));
	if (order === null) onMissing();
	<main>@try { <h1>{order.name}</h1> } @pending { <p>Loading</p> }</main>
}`,
		[],
	],
])('%s is refused at build time', async (_shape, source, serverOnlyProps) => {
	const { errors } = await compile(source, serverOnlyProps);

	const refused = errors.filter((error) => error.code === 'MARKLESS_ASYNC_BOUNDARY_REQUIRED');
	expect(refused).toHaveLength(1);
	expect(refused[0]!.message).toContain('"order"');
	expect(refused[0]!.message).toContain('component body');
	const span = refused[0]!.primarySpan!;
	expect(source.slice(span.start, span.end)).toContain('order === null');
});
