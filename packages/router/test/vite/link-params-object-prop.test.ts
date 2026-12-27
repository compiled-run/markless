import { collectTsrxModuleDiagnostics, compileTsrxModule } from '@markless/compiler';
import { parseAst } from 'vite';
import { expect, test } from 'vitest';
import { anchorTransformPlugin } from '../../src/vite/anchor-transform.ts';
import type { RouteTypegenFileSystem } from '../../src/vite/route-typegen.ts';

// A typed <Link> whose params read a field of an object prop builds clean, and its href follows the prop.

const entry = (name: string, type: 'directory' | 'file') => ({
	name,
	isDirectory: () => type === 'directory',
	isFile: () => type === 'file',
});
const notFound = (path: string) => Object.assign(new Error(`${path} not found`), { code: 'ENOENT' });
const fs: RouteTypegenFileSystem = {
	async mkdir() {},
	async readdir(path) {
		if (path === '/project/pages') return [entry('jobs', 'directory')];
		if (path === '/project/pages/jobs') return [entry('[id].tsui', 'file')];
		throw notFound(path);
	},
	async readFile(path) {
		throw notFound(path);
	},
	async writeFile() {},
};

async function lowered(source: string): Promise<string> {
	const plugin = anchorTransformPlugin();
	const handler = (plugin.transform as { handler: Function }).handler;
	(plugin.configResolved as Function)({ root: '/project' });
	const result = await handler.call({ fs, parse: parseAst }, source, '/project/components/card.tsui');
	return result.code;
}

test.each([
	[
		'job',
		`import { Link } from '@markless/router';
import type * as jobs from './jobs.ts';

export default function JobSummary({ job }: { readonly job: jobs.JobSummary }) @{
	<article>
		<Link href="/jobs/[id]" params={{ id: String(job.id) }}>{job.title}</Link>
	</article>
}
`,
	],
	[
		'proposal',
		`import { Link } from '@markless/router';
import type { Proposal } from './proposal-types.ts';

export default function ProposalCard({ proposal }: { readonly proposal: Proposal }) @{
	<Link href="/jobs/[id]" params={{ id: String(proposal.jobId) }}>Open job</Link>
}
`,
	],
])('a Link whose params read into the %s prop compiles to a computed href', async (_, source) => {
	const code = await lowered(source);
	expect(code).toContain('<a data-markless-router-link href={__marklessRouteHref(');
	const result = await compileTsrxModule({ filename: '/project/components/card.tsui', source: code, symbols: [] });

	expect(collectTsrxModuleDiagnostics(result).map((diagnostic) => diagnostic.code)).toEqual([]);
	const href = result.semanticGraph.templateReads.find(
		(read) => read.target.kind === 'attribute' && read.target.name === 'href',
	);
	expect(href?.computedGraphNodeId).toMatch(/^computed:templateExpression:/);
});
