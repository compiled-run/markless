import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A form an arm brings in the browser: a press that lands before the arm's records are wired is still cancelled by its handler.
const packagesRoot = resolve(import.meta.dirname, '../../..');
let root: string;
let browser: Browser;
let app: BuiltServer;

const document = `import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
		</head>
		<body>{children}</body>
	</Html>
}
`;

const page = `import { state } from '@markless/core';

function Recheck({ label }: { readonly label: string }) @{
	let outcome = state('');

	async function recheck(event: SubmitEvent) {
		event.preventDefault();
		outcome = 'rechecked ' + label;
	}

	<form method="post" action="/parcels/recheck" onSubmit={recheck}>
		<button type="submit" data-testid="recheck">Recheck</button>
		<output data-testid="outcome">{outcome}</output>
	</form>
}

function Note() @{
	let noted = state('');

	function note() {
		noted = 'noted';
	}

	<form method="post" action="/parcels/note" onSubmit={note}>
		<button type="submit" data-testid="note">Note</button>
		<output data-testid="noted">{noted}</output>
	</form>
}

export default function Parcel() @{
	let open = state(false);

	<main>
		<button type="button" data-testid="open" onClick={() => (open = true)}>Open</button>
		@if (open) {
			<section>
				<Recheck label="Parcel 42" />
				<Note />
			</section>
		}
	</main>
}
`;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-submit-arm-wiring-'));
	const files: Record<string, string> = {
		'package.json': '{ "type": "module" }\n',
		'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';

export default { plugins: [markless(), router()] };
`,
		'document.tsrx': document,
		'pages/index.tsrx': page,
	};
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(
		join(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	const nodeEnv = process.env.NODE_ENV;
	process.env.NODE_ENV = 'production';
	try {
		await buildFixture({ root, configFile: join(root, 'vite.config.ts') });
	} finally {
		if (nodeEnv === undefined) delete process.env.NODE_ENV;
		else process.env.NODE_ENV = nodeEnv;
	}
	browser = await launchBrowser(chromium);
	app = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 240_000);

afterAll(async () => {
	await app?.close();
	await browser?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

async function pressWhileWiring(testId: string) {
	const context = await browser.newContext({ baseURL: app.origin });
	const tab = await context.newPage();
	const native: string[] = [];
	const inPage: string[] = [];
	tab.on('request', (request) => {
		if (request.method() !== 'POST') return;
		(request.isNavigationRequest() ? native : inPage).push(new URL(request.url()).pathname);
	});
	await tab.goto('/');
	// The visitor presses the instant the arm's form is on the page, before its records are wired.
	await tab.evaluate((id) => {
		new MutationObserver((records, observer) => {
			for (const record of records)
				for (const node of record.addedNodes) {
					const button = (node as Element).querySelector?.(
						`[data-testid="${id}"]`,
					) as HTMLButtonElement | null;
					if (!button) continue;
					observer.disconnect();
					button.click();
				}
		}).observe(document.body, { childList: true, subtree: true });
	}, testId);
	await tab.getByTestId('open').click();
	return { context, tab, native, inPage };
}

test('a submit pressed in an arm while the runtime still wires it is cancelled by its handler, never sent by the browser', async () => {
	const { context, tab, native } = await pressWhileWiring('recheck');
	try {
		await expect
			.poll(() => tab.getByTestId('outcome').textContent())
			.toBe('rechecked Parcel 42');
		expect(native).toEqual([]);
	} finally {
		await context.close();
	}
});

test('a submit pressed in an arm while the runtime still wires it, whose handler lets it go, is sent by the browser once', async () => {
	const { context, native } = await pressWhileWiring('note');
	try {
		await expect.poll(() => native).toEqual(['/parcels/note']);
	} finally {
		await context.close();
	}
});
