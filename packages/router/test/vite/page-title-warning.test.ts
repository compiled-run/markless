import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { markless } from '@markless/bundler/vite';
import { join } from 'pathe';
import { createLogger, createServer } from 'vite';
import { afterEach, expect, test } from 'vitest';
import { router } from '../../src/vite/index.ts';
import { documentHasTitle } from '../../src/vite/document-navigation.ts';

const documentWith = (head: string, body = '') =>
	`import { Html } from '@markless/router';
export default function Document({ children }) @{ <Html><head>${head}</head><body>{children}${body}</body></Html> }
`;

test.each([
	['a fixed title', documentWith('<title>Talks</title>'), true],
	['a title from a value', documentWith('<title>{NAME}</title>'), true],
	['no title', documentWith('<meta charset="utf-8" />'), false],
	['a title on one branch', documentWith('@if (on) { <title>Talks</title> }'), false],
	['a title another component places', documentWith('<Seo><title>Talks</title></Seo>'), false],
	['the title of a drawing', documentWith('', '<svg><title>Talks</title></svg>'), false],
	['a file that does not parse', 'export default function (', false],
	['no document file', undefined, false],
])('a document with %s', (_name, source, expected) => {
	expect(documentHasTitle(source)).toBe(expected);
});

const roots: string[] = [];
afterEach(async () => {
	await Promise.all(roots.splice(0).map((root) => rm(root, { force: true, recursive: true })));
});

test('the dev server warns of a page title until the document gives up its own', async () => {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-page-title-')));
	roots.push(root);
	const documentFile = join(root, 'document.tsui');
	const page = (words: string) =>
		`export default function Talks() @{ <><title>Talks</title><main>${words}</main></> }\n`;
	await mkdir(join(root, 'pages'));
	await writeFile(documentFile, documentWith('<title>Conference</title>'));
	await writeFile(join(root, 'pages/index.tsui'), page('one'));
	await writeFile(join(root, 'pages/late.tsui'), page('two'));
	const warnings: string[] = [];
	const logger = createLogger('silent');
	logger.warn = logger.warnOnce = (message) => void warnings.push(message);
	const server = await createServer({
		configFile: false,
		root,
		customLogger: logger,
		plugins: [markless(), router()],
		server: { middlewareMode: true, ws: false, watch: null },
	});
	const titled = () => warnings.filter((message) => message.includes('MARKLESS_PAGE_TITLE_IGNORED'));
	try {
		const { client } = server.environments;
		await client.transformRequest('/pages/index.tsui');
		expect(titled()).toEqual([expect.stringContaining('pages/index.tsui:1:')]);
		await writeFile(documentFile, documentWith(''));
		await client.pluginContainer.watchChange(documentFile, { event: 'update' });
		await client.transformRequest('/pages/late.tsui');
		expect(titled()).toHaveLength(1);
	} finally {
		await server.close();
	}
});
