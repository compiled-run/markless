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

const files: Record<string, string> = {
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

async function app(): Promise<string> {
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
	const server = await startFixtureDev(root, { watch: true });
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
