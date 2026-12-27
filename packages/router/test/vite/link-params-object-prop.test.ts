import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '@markless/compiler';
import { parseAst } from 'vite';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { anchorTransformPlugin } from '../../src/vite/anchor-transform.ts';
import { discoverPageFiles } from '../../src/vite/route-typegen.ts';

// A typed <Link> whose params read a field of an object prop builds clean, and its href follows the prop.

let project = '';

beforeAll(async () => {
	project = await mkdtemp(join(tmpdir(), 'markless-link-params-'));
	await mkdir(join(project, 'pages/jobs'), { recursive: true });
	await writeFile(join(project, 'pages/jobs/[id].tsui'), '');
});

afterAll(() => rm(project, { recursive: true, force: true }));

async function lowered(source: string): Promise<string> {
	const plugin = anchorTransformPlugin(discoverPageFiles);
	const handler = (plugin.transform as { handler: Function }).handler;
	(plugin.configResolved as Function)({ root: project });
	const result = await handler.call({ parse: parseAst }, source, '/project/components/card.tsui');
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
