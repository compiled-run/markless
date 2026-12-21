import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function tagDiagnostics(source: string) {
	const result = await compileTsrxModule({ filename: 'src/Aside.tsrx', source, symbols: [] });
	return result.semanticGraph.diagnostics
		.filter((diagnostic) => diagnostic.code === 'MARKLESS_COMPONENT_TAG_UNRESOLVED')
		.map((diagnostic) => diagnostic.message);
}

// A tag naming nothing used to build and then fail the server render with `__marklessSsrComponentN is not defined`.
test('a component tag that is neither imported nor declared is refused at build time', async () => {
	expect(
		await tagDiagnostics(`
import { Badge } from './badge.tsrx';
export function Aside() @{
	<div>
		<Badge tone="a" />
		<Missing tone="b" />
	</div>
}`),
	).toEqual(['Cannot resolve `<Missing />` because `Missing` is neither imported nor declared in this file.']);
});

test('imported, namespaced and same-file components, declared before or after use, resolve', async () => {
	expect(
		await tagDiagnostics(`
import { Badge } from './badge.tsrx';
import * as Parts from './parts.tsrx';
function Before({ tone }: { tone: string }) @{ <i class={tone}>*</i> }
export function Aside() @{
	<div>
		<Badge tone="a" />
		<Parts.Plus />
		<Before tone="b" />
		<After />
	</div>
}
function After() @{ <b>after</b> }`),
	).toEqual([]);
});
