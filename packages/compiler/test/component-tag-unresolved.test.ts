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

test('the refusal names the tag, the file and the line, once per tag', async () => {
	const source = `export function Aside({ open }: { open: boolean }) @{
	<div>
		@if (open) {
			<MergeIcon />
		}
		<Map />
	</div>
}`;
	const result = await compileTsrxModule({ filename: 'src/Aside.tsrx', source, symbols: [] });
	const refused = result.semanticGraph.diagnostics.filter(
		(diagnostic) => diagnostic.code === 'MARKLESS_COMPONENT_TAG_UNRESOLVED',
	);
	expect(
		refused.map(({ severity, message, primarySpan }) => ({
			severity,
			tag: message.split('`')[1],
			filename: primarySpan?.filename,
			line: source.slice(0, primarySpan?.start).split('\n').length,
		})),
	).toEqual([
		{ severity: 'error', tag: '<MergeIcon />', filename: 'src/Aside.tsrx', line: 4 },
		{ severity: 'error', tag: '<Map />', filename: 'src/Aside.tsrx', line: 6 },
	]);
});
