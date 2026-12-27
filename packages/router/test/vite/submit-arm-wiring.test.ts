import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, type Browser, type Page } from '@playwright/test';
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

function Track() @{
	<form method="post" action="/parcels/track">
		<input name="parcel" value="42" />
		<button type="submit" data-testid="track">Track</button>
	</form>
}

export default function Parcel() @{
	let open = state(false);
	let urgent = state(true);
	let stops = state([{ id: 'a', name: 'Depot' }, { id: 'b', name: 'Harbour' }]);
	let last = state('');
	let held = state(0);

	async function skip(event: SubmitEvent) {
		event.preventDefault();
		last = 'skipped';
	}

	function hold(event: SubmitEvent) {
		event.preventDefault();
		event.stopPropagation();
		held++;
	}

	<main>
		<nav>
			<a href="/plain">plain</a>
			<a href="/row">row</a>
			<a href="/branch">branch</a>
			<a href="/tried">tried</a>
			<a href="/island">island</a>
		</nav>
		<button type="button" data-testid="open" onClick={() => (open = true)}>Open</button>
		@if (open) {
			<section>
				<Recheck label="Parcel 42" />
				<Note />
				<output data-testid="last">{last}</output>
				<form method="post" action="/parcels/hold" onSubmit={hold}>
					<button type="submit" data-testid="hold">Hold</button>
					<output data-testid="held">{held}</output>
				</form>
				<ul>
					@for (const stop of stops; key stop.id) {
						<li>
							<form method="post" action="/parcels/stop" onSubmit={skip}>
								<button type="submit" data-testid={'stop-' + stop.id}>{stop.name}</button>
							</form>
						</li>
					}
				</ul>
				@if (urgent) {
					<form method="post" action="/parcels/urgent" onSubmit={skip}>
						<button type="submit" data-testid="urgent">Urgent</button>
					</form>
				}
				@try {
					<>
						<form method="post" action="/parcels/tried" onSubmit={skip}>
							<button type="submit" data-testid="tried">Tried</button>
						</form>
						<Track />
					</>
				} @catch (error) {
					<p>{String(error)}</p>
				}
			</section>
		}
	</main>
}
`;

// The page's only handler that cancels sits in this block, beside a component with a value worked out from state.
const alone = (block: string) => `import { state } from '@markless/core';

function Total({ value }: { readonly value: number }) @{
	<p>{value}</p>
}

export default function Alone() @{
	let open = state(false);
	let last = state('');
	const stops = state([{ id: 'a' }]);
	const total = stops.length * 2;

	async function skip(event: SubmitEvent) {
		event.preventDefault();
		last = 'skipped';
	}

	function keep(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			last = 'kept';
		}
	}

	<main>
		<button type="button" data-testid="open" onClick={() => (open = true)}>Open</button>
		<output data-testid="last">{last}</output>
		@if (open) {
			<section>
				<Total value={total} />
				${block}
			</section>
		}
	</main>
}
`;

const blocks = {
	plain: `<form method="post" action="/parcels/alone" onSubmit={skip}>
					<button type="submit" data-testid="alone">Skip</button>
				</form>`,
	row: `@for (const stop of stops; key stop.id) {
					<form method="post" action="/parcels/alone" onSubmit={skip}>
						<button type="submit" data-testid="alone">Skip</button>
					</form>
				}`,
	branch: `@if (total > 0) {
					<form method="post" action="/parcels/alone" onSubmit={skip}>
						<button type="submit" data-testid="alone">Skip</button>
					</form>
				}`,
	tried: `@try {
					<form method="post" action="/parcels/alone" onSubmit={skip}>
						<button type="submit" data-testid="alone">Skip</button>
					</form>
				} @catch (error) {
					<p>{String(error)}</p>
				}`,
};

const field = `<form method="post" action="/parcels/field"><input name="a" data-testid="field" onKeyDown={keep} /></form>`;

// Enter in the field sends the form unless the page's only cancelling handler keeps it.
const fields = {
	'key-plain': field,
	'key-form': `<form method="post" action="/parcels/field" onKeyDown={keep}><input name="a" data-testid="field" /></form>`,
	'key-row': `@for (const stop of stops; key stop.id) { ${field} }`,
	'key-branch': `@if (total > 0) { ${field} }`,
	'key-tried': `@try { ${field} } @catch (error) { <p>{String(error)}</p> }`,
};

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-submit-arm-wiring-'));
	const files: Record<string, string> = {
		'package.json': '{ "type": "module" }\n',
		'vite.config.ts': `import { markless } from '@markless/core/vite';
import { router } from '@markless/router/vite';

export default { plugins: [markless(), router()] };
`,
		'document.tsui': document,
		'pages/index.tsui': page,
		...Object.fromEntries(
			Object.entries({ ...blocks, ...fields }).map(([name, block]) => [`pages/${name}.tsui`, alone(block)]),
		),
		'components/alone.tsui': alone(blocks.tried),
		'pages/island.mdx': `import Alone from '../components/alone.tsui';\n\n# Parcels\n\n<Alone />\n`,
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

async function pressWhileWiring(testId: string, arrive = (tab: Page): Promise<unknown> => tab.goto('/')) {
	const context = await browser.newContext({ baseURL: app.origin });
	const tab = await context.newPage();
	const native: string[] = [];
	const inPage: string[] = [];
	tab.on('request', (request) => {
		if (request.method() !== 'POST') return;
		(request.isNavigationRequest() ? native : inPage).push(new URL(request.url()).pathname);
	});
	await arrive(tab);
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

test.each(['stop-b', 'urgent', 'tried'])(
	'a submit pressed in a %s form while the runtime still wires the arm around it is cancelled by its handler',
	async (testId) => {
		const { context, tab, native } = await pressWhileWiring(testId);
		try {
			await expect.poll(() => tab.getByTestId('last').textContent()).toBe('skipped');
			expect(native).toEqual([]);
		} finally {
			await context.close();
		}
	},
);

test('a handler that also stops the event runs for the press that arrives while its arm is wired, and for the next one', async () => {
	const { context, tab, native } = await pressWhileWiring('hold');
	try {
		await expect.poll(() => tab.getByTestId('held').textContent()).toBe('1');
		await tab.getByTestId('hold').click();
		await expect.poll(() => tab.getByTestId('held').textContent()).toBe('2');
		expect(native).toEqual([]);
	} finally {
		await context.close();
	}
});

test('a form with no handler in a @try, submitted while the runtime still wires its arm, is sent in place once', async () => {
	const { context, native, inPage } = await pressWhileWiring('track');
	try {
		await expect.poll(() => inPage).toEqual(['/parcels/track']);
		expect(native).toEqual([]);
	} finally {
		await context.close();
	}
});

test.each([...Object.keys(blocks), 'island'])(
	"a submit pressed in a %s form that holds the page's only cancelling handler is cancelled, on a first load and after a change of page",
	async (name) => {
		const arrivals = [
			(tab: Page) => tab.goto(`/${name}`),
			async (tab: Page) => {
				await tab.goto('/');
				await tab.getByRole('link', { name }).click();
				await tab.waitForURL(`**/${name}`);
				await tab.getByRole('navigation').waitFor({ state: 'detached' });
			},
		];
		for (const arrive of arrivals) {
			const { context, tab, native } = await pressWhileWiring('alone', arrive);
			try {
				await expect.poll(() => tab.getByTestId('last').textContent()).toBe('skipped');
				expect(native).toEqual([]);
			} finally {
				await context.close();
			}
		}
	},
);

test.each(Object.keys(fields))(
	'Enter in a field of a %s form while the runtime still wires its block is kept by its handler, and so is the next one',
	async (name) => {
		const context = await browser.newContext({ baseURL: app.origin });
		const tab = await context.newPage();
		try {
			await tab.goto(`/${name}`);
			// A key the page itself makes sends no form, so the test asks the browser's question: was it cancelled when it returned?
			await tab.evaluate(() => {
				new MutationObserver((_records, observer) => {
					const field = document.querySelector('[data-testid="field"]');
					if (!field) return;
					observer.disconnect();
					const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
					document.body.dataset.sends = String(field.dispatchEvent(enter));
				}).observe(document.body, { childList: true, subtree: true });
			});
			await tab.getByTestId('open').click();
			await expect.poll(() => tab.evaluate(() => document.body.dataset.sends)).toBe('false');
			await expect.poll(() => tab.getByTestId('last').textContent()).toBe('kept');
			await tab.getByTestId('field').press('Enter');
			expect(new URL(tab.url()).pathname).toBe(`/${name}`);
		} finally {
			await context.close();
		}
	},
);
