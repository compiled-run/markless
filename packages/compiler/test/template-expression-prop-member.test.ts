import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A markup expression that reads a field of an object prop through a call, a template literal or an
// object literal becomes a computed that follows the caller's value, as a plain `{job.title}` does.

const card = (markup: string) => `import { format, hrefFor } from './job.ts';
import Badge from './badge.tsui';

export default function JobCard({ job, open }: { readonly job: { readonly id: number; readonly state: string; readonly createdAt: number; readonly tags: string[] }; readonly open: boolean }) @{
	<article>
		${markup}
	</article>
}
`;

async function compileCard(markup: string) {
	const result = await compileTsrxModule({ filename: '/app/job-card.tsui', source: card(markup), symbols: [] });
	return {
		result,
		diagnostics: collectTsrxModuleDiagnostics(result).map((diagnostic) => diagnostic.code),
		reads: result.semanticGraph.templateReads,
	};
}

test.each([
	['a global call', '<a title={String(job.id)}>x</a>', 'String(job.id)'],
	['a template literal', '<span data-label={`#${job.id}`}>x</span>', '`#${job.id}`'],
	[
		'an object literal argument, as <Link params> becomes',
		`<a href={hrefFor('/jobs/[id]', { id: String(job.id) })}>x</a>`,
		`hrefFor('/jobs/[id]', { id: String(job.id) })`,
	],
	['an imported call in text', '<time>{format(job.createdAt)}</time>', 'format(job.createdAt)'],
	['a method on a field', '<b>{job.state.toUpperCase()}</b>', 'job.state.toUpperCase()'],
	[
		'an @if arm',
		'@if (open) {\n\t\t\t<p title={String(job.id)}>x</p>\n\t\t}',
		'String(job.id)',
	],
])('%s over an object prop becomes a computed with no warning', async (_, markup, source) => {
	const { diagnostics, reads } = await compileCard(markup);
	expect(diagnostics).toEqual([]);
	const read = reads.find((candidate) => (candidate.authoredSource ?? candidate.source) === source);
	expect(read?.computedGraphNodeId, source).toMatch(/^computed:templateExpression:/);
});

test('an @for row reading a field of an object prop builds with no warning', async () => {
	const { diagnostics } = await compileCard(
		'<ul>\n\t\t\t@for (const tag of job.tags; key tag) {\n\t\t\t\t<li title={`${job.id}-${tag}`}>{tag}</li>\n\t\t\t}\n\t\t</ul>',
	);
	expect(diagnostics).toEqual([]);
});

test('a child prop built from a field of an object prop builds and follows it', async () => {
	const { result, diagnostics } = await compileCard('<Badge value={job.state.toUpperCase()} />');
	expect(diagnostics).toEqual([]);
	const edge = result.semanticGraph.componentEdges[0]!;
	expect(edge.props.find((prop) => prop.name === 'value')).toMatchObject({
		kind: 'graph-reference',
		graphBindingKind: 'computed',
	});
});

test("a page's own props never change, so an expression reading into them stays its first render", async () => {
	const result = await compileTsrxModule({
		filename: '/app/pages/jobs/[id].tsui',
		source: `export default function Job({ params }: { readonly params: { readonly id: string } }) @{
	<a href={'/jobs/' + String(params.id) + '/edit'}>{params.id}</a>
}
`,
		symbols: [],
		routeRoot: true,
	});
	expect(result.semanticGraph.templateReads.find((read) => read.target.kind === 'attribute')?.computedGraphNodeId).toBeUndefined();
	expect(
		result.semanticGraph.graphBindings.filter((binding) => binding.id.startsWith('computed:templateExpression:')),
	).toEqual([]);
});
