import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium } from '@playwright/test';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// A component inside an @if ships its full render data, the same one in a fixed list only what a served page can still
// draw of it. A page with both holds it once.

const packagesRoot = resolve(import.meta.dirname, '../../..');

const files = {
	'lib/tip.tsui': `import { state } from '@markless/core';

export default function Tip({ word }: { readonly word: string }) @{
	let open = state(false);

	<div class={'tip ' + word}>
		<button type="button" onClick={() => (open = !open)}>{word}</button>
		@if (open) {
			<p>{'about ' + word}</p>
		}
	</div>
}
`,
	'lib/in-if.tsui': `import { state } from '@markless/core';
import Tip from './tip.tsui';

export default function InIf() @{
	let shown = state(true);

	<section>
		<button type="button" id="toggle" onClick={() => (shown = !shown)}>toggle</button>
		@if (shown) {
			<Tip word="branch" />
		}
	</section>
}
`,
	'lib/in-list.tsui': `import Tip from './tip.tsui';

const WORDS = ['one', 'two'];

export default function InList() @{
	<ul>
		@for (const word of WORDS; key word) {
			<li><Tip word={word} /></li>
		}
	</ul>
}
`,
	'lib/mark.tsui': `import { state } from '@markless/core';

export default function Mark({ name }: { readonly name: string }) @{
	let on = state(false);

	<b onClick={() => (on = !on)}>
		@if (on) {
			<u>{name}</u>
		}
	</b>
}
`,
	'lib/mark-in-if.tsui': `import { state } from '@markless/core';
import Mark from './mark.tsui';

export default function MarkInIf() @{
	let shown = state(true);

	<section onClick={() => (shown = !shown)}>
		@if (shown) {
			<Mark name="branch" />
		}
	</section>
}
`,
	'lib/ask.tsui': `import { computed, state } from '@markless/core';

export default function Ask() @{
	let asked = state(0);
	const answer = computed(async () => ({ words: 'answer ' + asked, tone: 'kind' }));

	<section>
		@try {
			<p id="answer" style={'--tone: ' + answer.tone}>{answer.words}</p>
		} @pending {
			<p>wait</p>
		}
		<button type="button" id="ask" onClick={() => asked++}>ask</button>
	</section>
}
`,
	'lib/told.tsui': `import { computed } from '@markless/core';

export default function Told() @{
	const answer = computed(async () => ({ words: 'told', tone: 'kind' }));

	<section>
		@try {
			<p style={'--tone: ' + answer.tone}>{answer.words}</p>
		} @pending {
			<p>wait</p>
		}
	</section>
}
`,
	'pages/both.mdx': `import InIf from '../lib/in-if.tsui';
import InList from '../lib/in-list.tsui';
import Mark from '../lib/mark.tsui';
import MarkInIf from '../lib/mark-in-if.tsui';

# Both

<InIf />

<InList />

<Mark name="alone" />

<MarkInIf />
`,
	'pages/ask.mdx': `import Ask from '../lib/ask.tsui';

# Ask

<Ask />
`,
	'pages/told.mdx': `import Told from '../lib/told.tsui';

# Told

<Told />
`,
	'pages/mark.mdx': `import Mark from '../lib/mark.tsui';

# Mark

<Mark name="alone" />
`,
};

let root = '';
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-one-form-'));
	for (const [name, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, name)), { recursive: true });
		await writeFile(join(root, name), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	await symlink(
		resolve(packagesRoot, 'router/node_modules/nitro'),
		join(root, 'node_modules/nitro'),
		'dir',
	);
	await buildFixture({ root });
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), { cwd: root });
}, 120_000);

afterAll(async () => {
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
});

test('a component every page loads whole ships once, and one a page needs only in part keeps its small form', async () => {
	const { chunks } = JSON.parse(
		await readFile(join(root, '.output/markless/build/byte-attribution.json'), 'utf8'),
	) as {
		chunks: Record<string, { modules: Array<[kind: string, id: string, bytes: number]> }>;
	};
	const forms = (file: string) =>
		Object.values(chunks)
			.flatMap(({ modules }) => modules.map(([, id]) => id))
			.flatMap((id) =>
				id.endsWith(`:lib/${file}`)
					? (/^virtual:markless:(render-data(?:-served)?):/.exec(id)?.[1] ?? [])
					: [],
			)
			.sort();
	expect(forms('tip.tsui')).toEqual(['render-data']);
	expect(forms('mark.tsui')).toEqual(['render-data', 'render-data-served']);
	// Only its own handler loads the whole of these two; a page loads that ahead for a button, and told.tsui has none.
	expect(forms('ask.tsui')).toEqual(['render-data']);
	expect(forms('told.tsui')).toEqual(['render-data', 'render-data-served']);
});

test('the component works in both places', async () => {
	const browser = await launchBrowser(chromium);
	try {
		const page = await browser.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(new URL('/both', server!.origin).href);
		for (const word of ['two', 'branch']) {
			await page.click(`.${word} button`);
			await page.waitForSelector(`.${word} p`);
			expect(await page.textContent(`.${word} p`)).toBe(`about ${word}`);
		}
		await page.click('#toggle');
		await page.waitForSelector('.branch', { state: 'detached' });
		await page.click('#toggle');
		await page.click('.branch button');
		await page.waitForSelector('.branch p');
		expect(await page.locator('.two p').count()).toBe(1);
		await page.goto(new URL('/ask', server!.origin).href);
		expect(await page.textContent('#answer')).toBe('answer 0');
		await page.click('#ask');
		await page.getByText('answer 1').waitFor();
		expect(await page.getAttribute('#answer', 'style')).toContain('--tone: kind');
		expect(errors).toEqual([]);
	} finally {
		await browser.close();
	}
});
