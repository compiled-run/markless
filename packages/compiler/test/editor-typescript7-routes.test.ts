import { mkdirSync, promises as fs, writeFileSync } from 'node:fs';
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
const pages = ['index.tsrx', 'library.tsrx', 'jobs/[id].tsrx', 'sites/[site]/[id].tsrx'];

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
	const { writeRouteTypes } = await import(pathToFileURL(routeTypes).href);
	await writeRouteTypes(fs, project);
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
	const file = join(project, 'pages/link.tsrx');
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
	'TypeScript 7.1 offers every route in a .tsrx <Link> with %s',
	async (_, link) => {
		expect(await routeCompletions(link)).toEqual(expect.arrayContaining(routes));
	},
);

test.fails.each(linkSites.holdingAValue)(
	'TypeScript 7.1 offers every route in a .tsrx <Link> with %s',
	async (_, link) => {
		expect(await routeCompletions(link)).toEqual(expect.arrayContaining(routes));
	},
);
