import { expect, test } from 'vitest';
import type { Page } from '@playwright/test';
import { pollIn, type RowSet } from './rows-app.ts';

type Shape = {
	readonly imports: string;
	readonly row: string;
	readonly head?: string;
	readonly open: string;
	readonly close: string;
};

const jobProps = '{ job }: { readonly job: { readonly id: string; readonly title: string } }';

const shapes: Record<string, Shape> = {
	plain: {
		imports: '',
		row: `function Row(${jobProps}) @{
	<li data-testid="row"><span data-testid="title">{job.title}</span></li>
}`,
		open: '<ul>',
		close: '</ul>',
	},
	page: {
		imports: `import { shared } from '@markless/core';`,
		row: `const board = shared(() => {
	const label = state('jobs');
	return { label };
}, { scope: 'subtree' });

function Row(${jobProps}) @{
	const b = board();

	<li data-testid="row" data-board={b.label}><span data-testid="title">{job.title}</span></li>
}`,
		head: '	const b = board();',
		open: '<section data-label={b.label}><ul>',
		close: '</ul></section>',
	},
	sibling: {
		imports: `import { shared } from '@markless/core';`,
		row: `const board = shared(() => {
	const label = state('jobs');
	return { label };
}, { scope: 'subtree' });

export function Board() @{
	const b = board();

	<p>{b.label}</p>
}

function Row(${jobProps}) @{
	<li data-testid="row"><span data-testid="title">{job.title}</span></li>
}`,
		open: '<ul>',
		close: '</ul>',
	},
	table: {
		imports: `import { table } from '@markless/ui';`,
		row: `function Row(${jobProps}) @{
	<table.item value={job.id} data-testid="row"><td data-testid="title">{job.title}</td></table.item>
}`,
		open: '<table.root><tbody>',
		close: '</tbody></table.root>',
	},
	gridlist: {
		imports: `import { gridlist } from '@markless/ui';`,
		row: `function Row(${jobProps}) @{
	<gridlist.item value={job.id} data-testid="row"><span data-testid="title">{job.title}</span></gridlist.item>
}`,
		open: '<gridlist.root><div role="none">',
		close: '</div></gridlist.root>',
	},
};

const pressPage = (
	name: string,
	shape: Shape,
	seeded: boolean,
) => `import { state } from '@markless/core';
${shape.imports}

${shape.row}

export default function ${name}() @{
	let jobs = state<ReadonlyArray<{ readonly id: string; readonly title: string }>>(${seeded ? `[{ id: 'seed', title: 'Seed' }]` : '[]'});
${shape.head ?? ''}

	<main>
		<button type="button" data-testid="add" onClick={() => (jobs = [...jobs, { id: 'j' + jobs.length, title: 'Job ' + jobs.length }])}>Add</button>
		${shape.open}
			@for (const job of jobs; key job.id) {
				<Row job={job} />
			}
		${shape.close}
	</main>
}
`;

const refetchPage = (
	name: string,
	shape: Shape,
) => `import { computed, state } from '@markless/core';
${shape.imports}
import { loadJobs } from '../src/jobs.ts';

${shape.row}

export default function ${name}() @{
	let polls = state(0);
	const jobs = computed(async () => {
		polls;
		return await loadJobs();
	});
${shape.head ?? ''}

	<main>
		<button type="button" data-testid="refetch" onClick={() => polls++}>Refetch</button>
		@try {
			${shape.open}
				@for (const job of jobs; key job.id) {
					<Row job={job} />
				}
			${shape.close}
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`;

const jobsModule = `export async function loadJobs(): Promise<ReadonlyArray<{ readonly id: string; readonly title: string }>> {
	const added = typeof window !== 'undefined' && (globalThis as { __jobAdded?: true }).__jobAdded;
	return added ? [{ id: 'remote', title: 'Remote job' }] : [];
}
`;

const files: Record<string, string> = { 'src/jobs.ts': jobsModule };
for (const [name, shape] of Object.entries(shapes)) {
	const title = name[0]!.toUpperCase() + name.slice(1);
	files[`pages/press-${name}.tsui`] = pressPage(`Press${title}Page`, shape, false);
	files[`pages/seeded-${name}.tsui`] = pressPage(`Seeded${title}Page`, shape, true);
	files[`pages/refetch-${name}.tsui`] = refetchPage(`Refetch${title}Page`, shape);
}

const titles = (page: Page) => page.getByTestId('title').allTextContents();

const names = Object.keys(shapes);

// A row component reading a widget rooted above its list (a page-level shared(), a family root), or beside a component reading a subtree shared() the page never renders, builds the rows the list gains after resume.
export const emptyList: RowSet = {
	files,
	tests({ mode, visit }) {
		const poll = pollIn(mode);

		test.each(names)(
			'%s: a list that starts empty builds its first row on a press, then the next',
			async (name) => {
				await visit(`/press-${name}`, async (page) => {
					expect(await page.getByTestId('row').count()).toBe(0);
					await page.getByTestId('add').click();
					await poll(() => titles(page)).toEqual(['Job 0']);
					await page.getByTestId('add').click();
					await poll(() => titles(page)).toEqual(['Job 0', 'Job 1']);
				});
			},
		);

		test.each(names)(
			'%s: a list that starts empty builds its first row when a refetch brings one',
			async (name) => {
				await visit(`/refetch-${name}`, async (page) => {
					expect(await page.getByTestId('row').count()).toBe(0);
					await page.evaluate(() => {
						(globalThis as { __jobAdded?: true }).__jobAdded = true;
					});
					await page.getByTestId('refetch').click();
					await poll(() => titles(page)).toEqual(['Remote job']);
				});
			},
		);

		test.each(names)(
			'%s: a list that starts with a row builds the next one after it',
			async (name) => {
				await visit(`/seeded-${name}`, async (page) => {
					expect(await titles(page)).toEqual(['Seed']);
					await page.getByTestId('add').click();
					await poll(() => titles(page)).toEqual(['Seed', 'Job 1']);
				});
			},
		);
	},
};
