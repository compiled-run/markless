import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { payloadServedComputedGraphNodeIds } from '../src/passes/public-render/derive-set.ts';

// A child's handler that reads a prop the parent passed from a sync computed reads that
// computed at resume, so the parent serves its value; without it the handler read undefined.

const sheet = (body: string) => `import { state } from '@markless/core';

export function Sheet({ closeHref }: { readonly closeHref: string }) @{
	let closedTo = state('');
	${body}
}`;

const handlerSheet = sheet(`<button onClick={() => (closedTo = closeHref)}>{closedTo}</button>`);
const textSheet = sheet(`<p title={closedTo}>{closeHref}</p>`);

const page = (child: string) => `import { computed, state } from '@markless/core';
${child}

export default function Page() @{
	let list = state('/jobs');
	const closeHref = computed(() => list + '?view=all');
	<main>
		<Sheet closeHref={closeHref} />
	</main>
}`;

async function servedByPage(
	source: string,
	symbols: Parameters<typeof compileTsrxModule>[0]['symbols'] = [],
) {
	const filename = 'src/page.tsui';
	const result = await compileTsrxModule({ filename, source, symbols });
	return [
		...payloadServedComputedGraphNodeIds({ ...result, source: { filename, source } }, 'Page'),
	];
}

test('a same-file child handler reading a computed prop makes the parent serve the computed', async () => {
	expect(await servedByPage(page(handlerSheet.replace(/^import .*\n/, '')))).toContain(
		'computed:closeHref',
	);
});

test('an imported child handler reading a computed prop makes the parent serve the computed', async () => {
	const child = await compileTsrxModule({
		filename: 'src/sheet.tsui',
		source: handlerSheet,
		symbols: [],
	});
	const handler = child.captureAnalysis.extractedSymbols.find(
		(symbol) => symbol.kind === 'event-handler',
	)!;
	const served = await servedByPage(page(`import { Sheet } from './sheet.tsui';`), [
		{
			id: 'imported:Sheet:symbol:0',
			chunk: 'virtual:markless:symbol:Sheet:0',
			exportName: 'sheetHandler',
			componentEdgeId: 'component-edge:0',
			captureSymbol: handler,
		},
	]);
	expect(served).toContain('computed:closeHref');
});

test('a child that only renders the computed prop serves nothing new', async () => {
	expect(await servedByPage(page(textSheet.replace(/^import .*\n/, '')))).not.toContain(
		'computed:closeHref',
	);
});
