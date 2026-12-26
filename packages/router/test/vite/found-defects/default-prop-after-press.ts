import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from './shared-app.ts';

// A prop with a default is read by a handler and by what the markup shows; a press makes the browser work the latter out.
const shapes = ['fixed', 'live', 'deeper', 'row', 'shown', 'late'] as const;
const place = {
	fixed: '<Field kind="fixed" />',
	live: '<Field kind={live} />',
	deeper: '<Outer kind="deeper" />',
	row: '<div>@for (const row of rows; key row.id) { <Field kind="row" /> }</div>',
	shown: '@if (shown) { <Field kind="shown" /> }',
	late: '@try { <Field kind={late} /> } @pending { <p>wait</p> }',
};

const files = {
	'lib/default-prop/field.tsui': `import { computed, state } from '@markless/core';

export function Field({ kind = '' }: { readonly kind?: string }) @{
	let opened = state(false);
	let answered = state(false);
	let asked = state('');
	const about = computed(() => ({ kind }));
	const waiting = computed(() => !!kind && !answered);
	const empty = computed(() => opened && !waiting);
	<section>
		<button type="button" data-open onClick={() => { opened = true; asked = \`asked \${about.kind}\`; }}>open</button>
		<button type="button" data-answer onClick={() => (answered = true)}>answer</button>
		<output>{asked}</output>
		<p data-shows><b>{empty ? 'empty' : 'not empty'}</b>, <i>{waiting ? 'waiting' : 'not waiting'}</i></p>
	</section>
}
`,
	'lib/default-prop/outer.tsui': `import { Field } from './field.tsui';

export function Outer({ kind }: { readonly kind: string }) @{
	<article><Field kind={kind} /></article>
}
`,
	'pages/default-prop/index.tsui': `import { Link } from '@markless/router';

export default function Start() @{
	<main>${shapes.map((shape) => `<p><Link href="/default-prop/${shape}">${shape}</Link></p>`).join('')}</main>
}
`,
	...Object.fromEntries(
		shapes.map((shape) => [
			`pages/default-prop/${shape}.tsui`,
			`import { computed, state } from '@markless/core';
import { Link } from '@markless/router';
import { Field } from '../../lib/default-prop/field.tsui';
import { Outer } from '../../lib/default-prop/outer.tsui';

export default function Page() @{
	const rows = state([{ id: 'only' }]);
	let shown = state(true);
	let live = state('live');
	const late = computed(async () => 'late');
	<main>${place[shape]}<Link href="/default-prop">start</Link></main>
}
`,
		]),
	),
};

function tests({ visit }: SharedApp) {
	test.each(shapes)('a prop with a default keeps its given value after a press: %s', async (shape) => {
		await visit(`/default-prop/${shape}`, async (page) => {
			const shows = () => page.locator('[data-shows]').textContent({ timeout: 1_000 }).catch(() => 'nothing');
			for (const load of ['first load', 'change of page']) {
				await expect.poll(shows, { message: load }).toBe('not empty, waiting');
				await page.click('[data-open]');
				await expect.poll(() => page.locator('output').textContent(), { message: load }).toBe(`asked ${shape}`);
				// The wrong value arrives in a later pass than the press.
				await page.waitForTimeout(200);
				expect(await shows(), load).toBe('not empty, waiting');
				await page.click('[data-answer]');
				await expect.poll(shows, { message: load }).toBe('empty, not waiting');
				await page.click('text=start');
				await page.click(`text=${shape}`);
			}
		});
	});
}

export const defaultPropAfterPress: FoundDefects = { files, tests };
