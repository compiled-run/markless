import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startFixtureDev, type FixtureDevServer } from '../support/fixture-dev.ts';

// An error the reader's own code throws names the line they wrote, not the line of the compiled code that ran.

const packagesRoot = resolve(import.meta.dirname, '../../..');

const files = {
	'lib/shout.ts': `export type Loud = string;

export interface Voice {
	readonly name: string;
}

export function shout(voice: Voice | undefined): Loud {
	return voice!.name.toUpperCase(); // imported
}
`,
	'pages/setup.tsui': `import { state } from '@markless/core';

type User = { readonly name: string };
const user = undefined as unknown as User;

export default function Setup() @{
	let count = state(0);

	const first = user.name; // setup

	<main>
		<h1>{first}</h1>
		<button type="button" onClick={() => count++}>{count}</button>
	</main>
}
`,
	'pages/expression.tsui': `type User = { readonly name: string };
const user = undefined as unknown as User;

export default function Expression() @{
	<main>
		<h1>Hello</h1>
		<p title={'about ' + user.name}>words</p> // expression
	</main>
}
`,
	'pages/imported.tsui': `import { shout } from '../lib/shout.ts';

export default function Imported() @{
	const loud = shout(undefined);

	<h1>{loud}</h1>
}
`,
	'lib/saved.ts': `export function savedName(): string | null {
	return localStorage.getItem('name'); // saved
}
`,
	'pages/saved.tsui': `import { savedName } from '../lib/saved.ts';

export default function Saved() @{
	const name = savedName();

	<h1>{name}</h1>
}
`,
	'pages/wide.tsui': `const own = { document: 'mine' };

export default function Wide() @{
	const { document } = own;
	const words = document + window.innerWidth; // wide

	<h1>{words}</h1>
}
`,
	'pages/loading.tsui': `import { computed } from '@markless/core';

export default function Loading() @{
	const place = computed(async () => location.hash); // loading

	<main>
		@try { <p>{place}</p> } @pending { <p>Wait</p> }
	</main>
}
`,
	'pages/misspelled.tsui': `export default function Misspelled() @{
	const words = windo.innerWidth; // misspelled

	<h1>{words}</h1>
}
`,
	'pages/handler.tsui': `import { computed, state } from '@markless/core';

type Count = number;

export default function Handler() @{
	let count = state(0);
	const refuse = (amount: Count) => {
		throw new Error('refused ' + amount); // local
	};

	const doubled = computed(() => {
		if (count > 1) throw new Error('too many'); // computed
		return count * 2;
	});
	const shown = 'count ' + count;

	<main>
		<p>{count}</p>
		<button type="button" onClick={() => { count = 5; }}>raise</button>
		<button
			type="button"
			onClick={() => {
				const next: Count = count + 1;
				count = next;
				throw new Error('pressed'); // handler
			}}
		>
			press
		</button>
		<button type="button" onClick={() => refuse(count)}>refuse</button>
		<p title={shown}>{doubled}</p>
	</main>
}
`,
};

/** `file:line` of the line the fixture marks with this comment. */
const marked = (file: keyof typeof files, mark: string) =>
	`${file}:${files[file].split('\n').findIndex((line) => line.includes(`// ${mark}`)) + 1}`;

let root = '';
let server: FixtureDevServer | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-error-lines-'));
	for (const [name, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, name)), { recursive: true });
		await writeFile(join(root, name), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	await symlink(resolve(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	// Vite repeats a page's errors in the terminal when an agent runs it, or when asked.
	server = await startFixtureDev(root, { env: { AI_AGENT: 'test' } });
}, 60_000);

afterAll(async () => {
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

test.each([
	['setup', marked('pages/setup.tsui', 'setup')],
	['expression', marked('pages/expression.tsui', 'expression')],
	['imported', marked('lib/shout.ts', 'imported')],
])('an error in %s names its line on the page and in the terminal', async (page, place) => {
	const printed = server!.output().length;
	const response = await fetch(new URL(page, server!.origin + '/'));
	const html = await response.text();
	expect(response.status).toBe(500);
	expect(/<a class="location"[^>]*>([^<]*)</.exec(html)?.[1]).toContain(`${place}:`);
	expect(server!.output().slice(printed)).toContain(`${place}:`);
});

test.each([
	['saved', 'localStorage', 'storage(', marked('lib/saved.ts', 'saved')],
	['wide', 'window', 'attach', marked('pages/wide.tsui', 'wide')],
	['loading', 'location', 'attach', marked('pages/loading.tsui', 'loading')],
])('reading a browser global in %s says the page is drawn before the browser has it', async (page, name, way, place) => {
	const printed = server!.output().length;
	const response = await fetch(new URL(page, server!.origin + '/'));
	const html = await response.text();
	expect(response.status).toBe(500);
	expect(html).toContain('<span class="badge">MARKLESS_BROWSER_GLOBAL_BEFORE_BROWSER</span>');
	expect(html).toContain(`<h1>The page is first drawn before the browser has it, so \`${name}\` does not exist here.</h1>`);
	expect(/<h2>Suggested fix<\/h2><p>([^<]*)</.exec(html)?.[1]).toContain(way);
	expect(/<a class="location"[^>]*>([^<]*)</.exec(html)?.[1]).toContain(`${place}:`);
	const line = server!.output().slice(printed).split('\n').find((text) => text.includes('MARKLESS_BROWSER_GLOBAL_BEFORE_BROWSER:'));
	expect(line).toContain(`\`${name}\``);
	expect(line).toContain(`${place}:`);
});

test('a name no one declares stays the plain error it is', async () => {
	const response = await fetch(new URL('misspelled', server!.origin + '/'));
	const html = await response.text();
	expect(html).toContain('windo is not defined');
	expect(html).not.toContain('MARKLESS_BROWSER_GLOBAL_BEFORE_BROWSER');
});

// Each press is made on a fresh page: a page whose handler threw is not the subject here.
test.each([
	['press', marked('pages/handler.tsui', 'handler')],
	['refuse', marked('pages/handler.tsui', 'local')],
	['raise', marked('pages/handler.tsui', 'computed')],
])('an error after the %s button names its line in the terminal', async (button, place) => {
	const browser = await launchBrowser(chromium);
	try {
		const page = await browser.newPage();
		await page.goto(`${server!.origin}/handler`);
		await page.waitForLoadState('networkidle');
		const printed = server!.output().length;
		await page.getByRole('button', { name: button }).click();
		await expect.poll(() => server!.output().slice(printed), { timeout: 10_000 }).toContain(`${place}:`);
	} finally {
		await browser.close();
	}
});
