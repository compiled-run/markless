import {
	appendFile,
	cp,
	mkdir,
	mkdtemp,
	readFile,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { afterAll, describe, expect, test, vi } from 'vitest';
import { type FixtureDevServer, startFixtureDev } from '../support/fixture-dev.ts';

// server/resource.ts opens a fake resource at module top level and closes it from import.meta.hot.dispose; the ledger on globalThis counts opens and closes.

vi.setConfig({ testTimeout: 90_000, hookTimeout: 180_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];

type Ledger = { opened: number; closed: number; live: number[] };
type ResourceAnswer = { id: number; name: string; ledger: Ledger };

async function app(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-server-module-reload-')));
	roots.push(root);
	await cp(resolve(import.meta.dirname, '../fixtures/server-resource-app'), root, {
		recursive: true,
	});
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	return root;
}

afterAll(async () => {
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

const resource = async (origin: string) =>
	(await (await fetch(`${origin}/api/resource`)).json()) as ResourceAnswer;

function withServerOutput(server: FixtureDevServer, error: unknown): Error {
	const message = error instanceof Error ? error.message : String(error);
	return new Error(`${message}\ndev server output:\n${server.output()}`, { cause: error });
}
const page = async (origin: string) => (await fetch(`${origin}/`)).text();
const shown = (answer: ResourceAnswer) => `<p data-resource="">${answer.name} ${answer.id}</p>`;

async function edit(
	server: FixtureDevServer,
	root: string,
	file: string,
	from: string,
	to: string,
): Promise<void> {
	const path = join(root, file);
	const source = await readFile(path, 'utf8');
	expect(source).toContain(from);
	await writeFile(path, source.replace(from, to));
	server.changed(path);
}

function expectOneLiveInstance({ ledger, id }: ResourceAnswer): void {
	expect(ledger).toEqual({ opened: ledger.opened, closed: ledger.opened - 1, live: [id] });
}

describe('a server module value across dev edits', () => {
	test('each edit of the server module closes the instance it replaces', async () => {
		const root = await app();
		const server = await startFixtureDev(root);
		try {
			const { origin } = server;
			const first = await resource(origin);
			expect(first.ledger).toEqual({ opened: 1, closed: 0, live: [first.id] });
			let previous = first.id;
			for (const edition of [1, 2, 3]) {
				await appendFile(join(root, 'server/resource.ts'), `// edit ${edition}\n`);
				server.changed(join(root, 'server/resource.ts'));
				await expect
					.poll(async () => (await resource(origin)).id, { timeout: 20_000 })
					.not.toBe(previous);
				// A request racing the worker's reload can run the module twice for one edit; the page and route settle on one.
				await expect
					.poll(
						async () => (await page(origin)).includes(shown(await resource(origin))),
						{
							timeout: 20_000,
						},
					)
					.toBe(true);
				const answer = await resource(origin);
				expectOneLiveInstance(answer);
				previous = answer.id;
			}
		} catch (error) {
			throw withServerOutput(server, error);
		} finally {
			await server.close();
		}
	});

	test('an edit after a route file was added closes the instance it replaces once', async () => {
		const root = await app();
		const server = await startFixtureDev(root);
		try {
			const { origin } = server;
			let previous = (await resource(origin)).id;
			await writeFile(join(root, 'api/added.ts'), "export default () => new Response('added');\n");
			server.added(join(root, 'api/added.ts'));
			await expect
				.poll(async () => (await fetch(`${origin}/api/added`)).text(), { timeout: 20_000 })
				.toBe('added');
			for (const edition of [1, 2]) {
				await appendFile(join(root, 'server/resource.ts'), `// edit ${edition}\n`);
				server.changed(join(root, 'server/resource.ts'));
				await expect
					.poll(async () => (await resource(origin)).id, { timeout: 20_000 })
					.not.toBe(previous);
				const answer = await resource(origin);
				expectOneLiveInstance(answer);
				previous = answer.id;
			}
		} catch (error) {
			throw withServerOutput(server, error);
		} finally {
			await server.close();
		}
	});

	test('an edit of a module the server module imports closes the instance it replaces', async () => {
		const root = await app();
		const server = await startFixtureDev(root);
		try {
			const { origin } = server;
			expect((await resource(origin)).name).toBe('jobs');
			await edit(server, root, 'server/resource-name.ts', "'jobs'", "'quotes'");
			await expect
				.poll(async () => (await resource(origin)).name, { timeout: 20_000 })
				.toBe('quotes');
			expectOneLiveInstance(await resource(origin));
		} catch (error) {
			throw withServerOutput(server, error);
		} finally {
			await server.close();
		}
	});

	test('an edit of a page keeps the server module instance its server render reads', async () => {
		const root = await app();
		const server = await startFixtureDev(root);
		try {
			const { origin } = server;
			const before = await resource(origin);
			expect(await page(origin)).toContain(shown(before));
			await edit(server, root, 'pages/index.tsui', '<main>', '<main data-edited>');
			await expect
				.poll(async () => page(origin), { timeout: 20_000 })
				.toContain('data-edited');
			expect((await resource(origin)).ledger).toEqual(before.ledger);
			expect(await page(origin)).toContain(shown(before));
		} catch (error) {
			throw withServerOutput(server, error);
		} finally {
			await server.close();
		}
	});
});
