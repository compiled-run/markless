import { spawnSync } from 'node:child_process';
import { mkdirSync, promises as fs, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
	createEditorProject,
	cursorAt,
	removeEditorProject,
	TypeScript7LanguageServer,
} from './support/typescript7-language-server.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const pages = ['index.tsui', 'library.tsui', 'jobs/[id].tsui', 'sites/[site]/[id].tsui'];

let project = '';
let server: TypeScript7LanguageServer;

beforeAll(async () => {
	project = createEditorProject({
		'@markless/router': join(repoRoot, 'packages/router'),
		'@markless/core': join(repoRoot, 'packages/core'),
	});
	for (const page of pages) {
		const file = join(project, 'pages', page);
		mkdirSync(dirname(file), { recursive: true });
		writeFileSync(file, 'export default function Page() @{\n\t<p>page</p>\n}\n');
	}
	// The router writes these route types for an app on install, dev and build.
	const routeTypes = createRequire(join(project, 'package.json')).resolve(
		'@markless/router/vite/route-types',
	);
	const { routeTypesOutputPath, writeRouteTypes } = await import(pathToFileURL(routeTypes).href);
	await writeRouteTypes(fs, project);
	const tsconfigPath = join(project, 'tsconfig.json');
	const tsconfig = JSON.parse(readFileSync(tsconfigPath, 'utf8'));
	writeFileSync(
		tsconfigPath,
		JSON.stringify({ ...tsconfig, include: ['**/*', routeTypesOutputPath] }),
	);
	server = await TypeScript7LanguageServer.start(project);
}, 30_000);

afterAll(async () => {
	await server?.close();
	if (project) removeEditorProject(project);
});

const routes = ['/', '/library', '/jobs/[id]', '/sites/[site]/[id]'];

const linkSites = {
	empty: [['an empty href', '<Link href="§">Home</Link>']],
	holdingAValue: [
		['an href holding a static route', '<Link href="/§">Home</Link>'],
		[
			'an href holding a static route beside params',
			'<Link href="/§" params={{ id: 1 }}>Job</Link>',
		],
		[
			'an href holding a route pattern',
			'<Link href="/jobs/[id]§" params={{ id: 1 }}>Job</Link>',
		],
	],
} as const;

async function routeCompletions(link: string): Promise<string[]> {
	const file = join(project, 'pages/link.tsui');
	const { text, position } = cursorAt(`import { Link } from '@markless/router';

export default function Nav() @{
	<nav>
		${link}
	</nav>
}
`);
	server.show(file, text);
	return server.completionLabels(file, position, '"');
}

test.each(linkSites.empty)(
	'TypeScript 7.1 offers every route in a .tsui <Link> with %s',
	async (_, link) => {
		expect(await routeCompletions(link)).toEqual(expect.arrayContaining(routes));
	},
);

test.each(linkSites.holdingAValue)(
	'TypeScript 7.1 offers every route in a .tsui <Link> with %s',
	async (_, link) => {
		expect(await routeCompletions(link)).toEqual(expect.arrayContaining(routes));
	},
);

test('TypeScript 7.1 still checks a .tsui <Link> href against its params', () => {
	writeFileSync(
		join(project, 'pages/checks.tsui'),
		`import { Link } from '@markless/router';

export default function Checks({ job }: { job: string }) @{
	<>
		<Link href="/jobs/[id]" params={{ id: 1 }}>job</Link>
		<Link href="/">home</Link>
		<Link href="https://markless.dev">site</Link>
		<Link href="/jobs/[id]" params={{ jobId: 1 }}>wrong param</Link>
		<Link href="/jobs/[id]">missing params</Link>
		<Link href="/" params={{ id: 1 }}>params on a static route</Link>
		<Link href="/nowhere">unknown route</Link>
		<Link href="/?q=lift">home with a query</Link>
		<Link href="/jobs/[id]?tab=quotes" params={{ id: 1 }}>job with a query</Link>
		<Link href="/nowhere?q=lift">unknown route with a query</Link>
		<Link href="/jobs/[id]?tab=quotes">missing params with a query</Link>
		<Link href={\`/jobs/\${job}\`}>params filled in</Link>
	</>
}
`,
	);
	const tsc = join(repoRoot, 'node_modules/typescript/bin/tsc');
	const run = spawnSync(process.execPath, [tsc, '-p', project, '--runExternalCode', '--noEmit'], {
		cwd: project,
		encoding: 'utf8',
	});
	const errorLines = [...run.stdout.matchAll(/checks\.tsui\((\d+),\d+\): error (TS\d+)/g)].map(
		(match) => `${match[1]} ${match[2]}`,
	);
	// The project installs no JSX runtime, so the fragment's missing-runtime error (TS2875) is not a Link check.
	expect(errorLines.filter((line) => !line.endsWith('TS2875'))).toEqual([
		'8 TS2353',
		'9 TS2322',
		'10 TS2322',
		'11 TS2322',
		'14 TS2322',
		'15 TS2322',
		'16 TS2322',
	]);
	expect(run.stdout).toContain("href='/jobs/[id]' params={{ id }}");
}, 30_000);
