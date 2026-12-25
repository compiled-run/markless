import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A value that changes while the page stays open is not the caller's to fix, so the arm it picks must ship a flip.

type Page = {
	readonly code?: string;
	readonly condition: string;
	readonly arm?: string;
	readonly routeRoot?: boolean;
};

const LINKED_ROWS =
	'<ul>@for (const person of people; key person.id) { <li><a href={`/people/${person.name}`}>{person.name}</a></li> }</ul>';

async function branchOf({ code = '', condition, arm = LINKED_ROWS, routeRoot = true }: Page) {
	const compiled = await compileTsrxModule({
		filename: 'pages/people.tsrx',
		source: `import { computed, state } from '@markless/core';

const PEOPLE = [{ id: 'p1', name: 'ada' }];
const pick = (name: string) => PEOPLE.filter((person) => person.name.includes(name));

function Keeper() @{
	let hits = state(0);
	<button onClick={() => hits++}>{hits}</button>
}

export default function People({ url, params }) @{
	const wanted = computed(() => url.searchParams.get('name') ?? '');
	${code}
	<main>
		<p>{wanted}</p>
		<section>@if (${condition}) { ${arm} } @else { <p>No one found</p> }</section>
	</main>
}
`,
		symbols: [],
		...(routeRoot ? { routeRoot: true } : {}),
	});
	const { armEscalationCandidates = [], propDecidedBranches = [] } = compiled.symbolModules;
	return { flips: armEscalationCandidates.length, fixed: propDecidedBranches.length };
}

const FLIPS = { flips: 1, fixed: 0 };
const FIXED = { flips: 0, fixed: 1 };

test.each<[string, Page]>([
	['a computed over the query', { code: 'const people = computed(() => pick(wanted));', condition: 'people.length' }],
	['an async computed over the query', { code: 'const people = computed(async () => pick(wanted));', condition: 'people.length' }],
	['the query read in the test', { condition: "url.searchParams.get('name') === null", arm: '<Keeper />' }],
])('an arm picked by %s flips on a page that follows its query in place', async (_, page) => {
	expect(await branchOf(page)).toEqual(FLIPS);
});

test('an arm picked by an async computed over a fixed prop flips, because a save reads the value again', async () => {
	const code = 'const people = computed(async () => pick(params.name));';
	expect(await branchOf({ code, condition: 'people.length', routeRoot: false })).toEqual(FLIPS);
});

test.each<[string, Page]>([
	['the path, which an in-place navigation keeps', { condition: "url.pathname === '/people'", arm: '<Keeper />' }],
	['another prop', { condition: 'params.name', arm: '<Keeper />' }],
	['the url of a component that is not a page', { condition: "url.searchParams.get('name') === null", arm: '<Keeper />', routeRoot: false }],
])("an arm picked by %s stays the caller's to decide", async (_, page) => {
	expect(await branchOf(page)).toEqual(FIXED);
});
