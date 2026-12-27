import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, expect, test, vi } from 'vitest';
import { MARKLESS_DEV_ERROR_EVENT, MARKLESS_DEV_PAGE_EDIT_EVENT } from '@markless/bundler/dev-error';
import { startFixtureDev } from '../support/fixture-dev.ts';

// The page renders in Nitro's runner, which Vite invalidates on its own whatever the edit's preflight decided.
vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });

const packagesRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];

afterAll(async () => {
	await Promise.all(roots.map((root) => rm(root, { recursive: true, force: true })));
});

const keyHandler = `
			onKeyDown={(event) => {
				if (event.key === 'Enter') event.currentTarget.form?.requestSubmit();
			}}`;

// Calls a shared() helper from another .tsui module, which the compiler only understands through that module's analysis.
const composer = (revision: number, withKeyHandler: boolean) => `import { state } from '@markless/core';
import { chat } from '../lib/chat.tsui';

export default function Composer({ inThread }: { readonly inThread: boolean }) @{
	const box = chat();
	let draft = state('');

	<form data-composer onSubmit={(event) => { event.preventDefault(); box.send(); }}>
		<p data-revision>revision ${revision}</p>
		<textarea
			value={draft}
			onInput={(event) => (draft = event.currentTarget.value)}${withKeyHandler ? keyHandler : ''}
		/>
		@if (!inThread) {
			<select name="model">
				@for (const name of ['a', 'b']; key name) {
					<option value={name}>{name}</option>
				}
			</select>
		}
		<button type="submit" disabled={box.sending || draft === ''}>{box.sent}</button>
	</form>
}
`;

const composerFiles: Record<string, string> = {
	'lib/chat.tsui': `import { shared, state } from '@markless/core';

export const chat = shared(() => {
	const box = state({ sending: false, sent: 0 });
	return {
		...box,
		send() {
			box.sent = box.sent + 1;
		},
	};
});
`,
	'pages/index.tsui': `import Composer from '../components/Composer.tsui';

export default function Home() @{
	<main>
		<Composer inThread={false} />
	</main>
}
`,
	'components/Composer.tsui': composer(1, true),
};

async function app(files: Record<string, string> = composerFiles): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-dev-edit-shared-helper-')));
	roots.push(root);
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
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

type HotMessage = {
	readonly type: string;
	readonly event?: string;
	readonly triggeredBy?: string;
	readonly data?: { readonly id?: string };
};

// The browser's HMR channel: what the dev server told open pages after each save.
async function hotChannel(origin: string) {
	const client = await (await fetch(`${origin}/@vite/client`)).text();
	const token = JSON.parse(client.split('const wsToken = ')[1]!.split(';')[0]!) as string;
	const socket = new WebSocket(`${origin.replace('http', 'ws')}/?token=${token}`, 'vite-hmr');
	const messages: HotMessage[] = [];
	socket.addEventListener('message', (message) => messages.push(JSON.parse(String(message.data))));
	await new Promise((ready, fail) => {
		socket.addEventListener('open', ready, { once: true });
		socket.addEventListener('error', fail, { once: true });
	});
	return { messages, close: () => socket.close() };
}

// One save is handled once it reloaded the pages it reached or reported a compile error for the file.
const handledSave = (message: HotMessage, file: string) =>
	(message.type === 'full-reload' && message.triggeredBy === file) ||
	(message.type === 'custom' && message.event === MARKLESS_DEV_PAGE_EDIT_EVENT) ||
	(message.type === 'custom' && message.event === MARKLESS_DEV_ERROR_EVENT && message.data?.id === file);

test('dev server: removing and restoring a handler in a component that calls a shared helper renders each revision', async () => {
	const root = await app();
	const server = await startFixtureDev(root);
	const hot = await hotChannel(server.origin);
	try {
		const file = join(root, 'components/Composer.tsui');
		const page = async () => {
			const response = await fetch(`${server.origin}/`);
			return { status: response.status, body: await response.text() };
		};
		const save = async (revision: number, withKeyHandler: boolean) => {
			const handled = hot.messages.filter((message) => handledSave(message, file)).length;
			await writeFile(file, composer(revision, withKeyHandler));
			server.changed(file);
			await vi.waitFor(
				() =>
					expect(hot.messages.filter((message) => handledSave(message, file)).length).toBeGreaterThan(
						handled,
					),
				{ timeout: 30_000 },
			);
		};

		const first = await page();
		expect(first.status).toBe(200);
		expect(first.body).toContain('revision 1<');

		await save(2, false);
		const removed = await page();
		expect(removed.body).not.toContain('MARKLESS_RESOLVER_CLAIMS_DIVERGED');
		expect(removed.status).toBe(200);

		await save(3, true);
		let restored = await page();
		await expect
			.poll(
				async () => {
					restored = await page();
					return restored.status !== 200 || restored.body.includes('revision 3<');
				},
				{ timeout: 30_000 },
			)
			.toBe(true);
		expect(restored.body).not.toContain('MARKLESS_RESOLVER_CLAIMS_DIVERGED');
		expect(restored.status).toBe(200);
		expect(restored.body).toContain('revision 3<');
		// The component compiles once the shared helper's module is linked, so no save reported an error.
		expect(hot.messages.filter((message) => message.event === MARKLESS_DEV_ERROR_EVENT)).toEqual([]);
	} finally {
		hot.close();
		await server.close();
	}
});

const store = (revision: number) => `import { shared, state } from '@markless/core';

export const score = shared(() => {
	const box = state({ points: 0${revision === 1 ? '' : ', lives: 3'} });
	return {
		...box,
		add() {
			box.points = box.points + 1;
		},${revision === 1 ? '' : `
		lose() {
			box.lives = box.lives - 1;
		},`}
	};
});
`;
const board = (revision: number) => `import { state } from '@markless/core';
import { score } from '../lib/score.tsui';

export function Board() @{
	const box = score();
	let ${revision === 1 ? 'turns = state(0)' : "phase = state('start')"};

	<section>
		<p>board ${revision}</p>
		<button onClick={() => { ${revision === 1 ? 'turns++' : "phase = 'on'"}; box.add(); }}>{${revision === 1 ? 'turns' : 'phase'}}</button>
		<button onClick={() => box.${revision === 1 ? 'add' : 'lose'}()}>{box.points}</button>
	</section>
}
`;
const boardPage = (name: string) => `import { Board } from '../components/Board.tsui';

export default function ${name}() @{
	<main>
		<Board />
	</main>
}
`;
const boardFiles = {
	'lib/score.tsui': store(1),
	'components/Board.tsui': board(1),
	'pages/index.tsui': boardPage('Home'),
	'pages/other.tsui': boardPage('Other'),
};

// A git merge saves both files at once, and the component calls what only the new helper has.
test.each([
	['helper', ['lib/score.tsui', 'components/Board.tsui']],
	['component', ['components/Board.tsui', 'lib/score.tsui']],
])('dev server: a component and the shared helper it uses saved together, the %s first, reach both pages', async (_, order) => {
	const root = await app(boardFiles);
	const server = await startFixtureDev(root);
	try {
		const text = async (url: string) => {
			const script = url.includes('.tsui');
			const response = await fetch(`${server.origin}${url}`, script ? { headers: { 'sec-fetch-dest': 'script' } } : {});
			return `${response.status} ${await response.text()}`;
		};
		// The code of every handler the browser can load for the component.
		const handlers = async () => {
			expect(await text('/components/Board.tsui?markless-symbols')).toMatch(/^200/);
			const id = encodeURIComponent(join(root, 'components/Board.tsui'));
			const resolver = await text(`/@id/__x00__virtual:markless:resolver:${id}`);
			const urls = resolver.match(/\/@id\/[^"']*Board\.tsui:symbol[^"']*/g) ?? [];
			return (await Promise.all([...new Set(urls)].map(text))).join('\n');
		};
		for (const page of ['/', '/other']) expect(await text(page)).toContain('board 1<');
		expect(await handlers()).toContain('turns');

		const saved: Record<string, string> = { 'lib/score.tsui': store(2), 'components/Board.tsui': board(2) };
		for (const file of order) await writeFile(join(root, file), saved[file]!);
		for (const file of order) server.changed(join(root, file));

		for (const page of ['/', '/other'])
			await expect.poll(() => text(page), { timeout: 20_000 }).toMatch(/^200[^]*board 2</);
		const after = await handlers();
		expect(after).toContain('phase');
		expect(after).not.toContain('turns');
	} finally {
		await server.close();
	}
});

const listAt = (argument: string) => `import { computed } from '@markless/core';

export default function List({ at }: { at: string }) @{
	const items = computed(async ({ signal }) => {
		const response = await fetch(new URL('/items', ${argument}), { signal });
		return response.text();
	});

	<section>
		@try {
			<p>{items}</p>
		} @pending {
			<p>loading</p>
		} @catch {
			<p>no list</p>
		}
	</section>
}
`;
const listPage = (at: string) => `import type { PageProps } from '@markless/router';
import List from '../components/List.tsui';

export default function Home({ http }: PageProps) @{
	const title = http.request.method;

	<main>
		<h1>a page long enough that its own text has a line for every place in the list</h1>
		<p>{title}</p>
		<p>another line of the page, which the error must not show</p>
		<List at={${at}} />
	</main>
}
`;

// Only the page and its component compiled together show that browser code reads the request.
test('dev server: an error found across two files shows the code it names and does not reload the page until a file changes', async () => {
	const root = await app({
		'pages/index.tsui': listPage('http.request.url'),
		'components/List.tsui': listAt('at'),
	});
	const server = await startFixtureDev(root);
	const hot = await hotChannel(server.origin);
	try {
		const page = async () => await (await fetch(`${server.origin}/`)).text();
		const failed = await page();
		expect(failed).toContain('MARKLESS_SERVER_ONLY_PROP_BROWSER_READ');
		const payload = JSON.parse(
			failed.split('window.__MARKLESS_DEV_ERROR__ = ')[1]!.split(';</script>')[0]!,
		) as { diagnostics: { filename: string; line: number; frame: string }[]; details: string };
		const [shown] = payload.diagnostics;
		expect(shown).toMatchObject({ filename: join(root, 'components/List.tsui'), line: 5 });
		expect(shown!.frame).toContain("> 5 | 		const response = await fetch(new URL('/items', at)");
		expect(payload.details).toContain('components/List.tsui:5:');

		// The recheck of failed files runs every 300 ms.
		await new Promise((done) => setTimeout(done, 1500));
		expect(hot.messages.filter((message) => message.type === 'full-reload')).toEqual([]);

		const file = join(root, 'pages/index.tsui');
		await writeFile(file, listPage("'http://localhost'"));
		server.changed(file);
		await expect.poll(page, { timeout: 30_000 }).toContain('another line of the page');
	} finally {
		hot.close();
		await server.close();
	}
});
