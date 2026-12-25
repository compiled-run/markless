import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

// navigate() clicks a link; the page it opens arrives as HTML. A page that calls it must not load the code that draws a whole page in the browser.

const packagesRoot = resolve(import.meta.dirname, '../../..');
let root = '';

const drivePage = `import { navigate } from '@markless/router';

export default function Drive() @{
	<main>
		<button onClick={() => void navigate('/toggle')}>go</button>
	</main>
}
`;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-navigate-weight-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/navigation-stream-app'), root, { recursive: true });
	await writeFile(join(root, 'pages/drive.tsrx'), drivePage);
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await buildFixture({ root });
}, 240_000);

afterAll(async () => {
	if (root) await rm(root, { recursive: true, force: true });
});

const readBuild = async <T>(name: string) => JSON.parse(await readFile(join(root, '.output/markless/build', name), 'utf8')) as T;

/** The framework modules in the files a route's page asks the browser for: at load, and for its first press. */
async function frameworkOf(route: string): Promise<string[]> {
	const { routes } = await readBuild<{ routes: { ssr: Record<string, string[]> } }>('router-client-manifest.json');
	const { chunks } = await readBuild<{ chunks: Record<string, { modules: [string, string, number][] }> }>('byte-attribution.json');
	const files = routes.ssr[route]!;
	return files.flatMap((file) => {
		const chunk = Object.entries(chunks).find(([name]) => name.split('/').pop() === file.split('/').pop());
		if (!chunk) throw new Error(`no attribution for ${file}`);
		return chunk[1].modules.filter(([category]) => category === 'runtime').map(([, id]) => id);
	});
}

test('a page that calls navigate() loads navigate() and not the code that draws a page in the browser', async () => {
	const modules = await frameworkOf('pages/drive.tsrx');
	expect(modules).toContain('router/navigate');
	expect(modules.filter((id) => ['router/route-renderer', 'router/spa-navigation', 'web/render-csr'].includes(id))).toEqual([]);
});
