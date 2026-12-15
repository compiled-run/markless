import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A computed is derived wherever its inputs move, shown or not, so an expression an arm shows holds only under its arm's tests.
async function lifted(source: string) {
	const result = await compileTsrxModule({ filename: 'src/Page.tsrx', source, symbols: [] });
	expect(result.semanticGraph.diagnostics.filter((entry) => entry.severity === 'error')).toEqual([]);
	return result.semanticGraph.graphBindings.filter((binding) =>
		binding.id.startsWith('computed:templateExpression:'),
	);
}

test('an expression an @if arm shows is only computed while the arm test holds', async () => {
	const bindings = await lifted(`
import { computed, storage } from '@markless/core';

export default function Guarded() @{
	let saved = storage('guarded', '{"title":"First"}');
	const note = computed(() => (saved ? (JSON.parse(saved) as { title: string }) : undefined));

	<main>
		@if (note) {
			<h1>{note.title.toUpperCase()}</h1>
		} @else {
			<p>Deleted</p>
		}
	</main>
}`);
	expect(bindings.map((binding) => binding.functionSource)).toEqual([
		'() => ((note)) ? note.title.toUpperCase() : undefined',
	]);
	expect(
		bindings[0]!.dependencies?.map((dependency) => [dependency.source, dependency.armGuard]),
	).toEqual([
		['note.title', undefined],
		['note', true],
	]);
});

test('expressions an @else arm and a nested @switch case show carry every enclosing test', async () => {
	const bindings = await lifted(`
import { state } from '@markless/core';

export function Profile() @{
	let person = state<{ name: { first: string }; age: number } | null>(null);
	let view = state('short');

	<article>
		@if (!person) {
			<em>Nobody</em>
		} @else {
			<dl data-age={person.age.toFixed(0)}>
				@switch (view) {
					@case 'short': {
						<dt>{person.name.first.charAt(0)}</dt>
					}
					@default: {
						<dd>{person.name.first.toUpperCase()} is {String(person.age + 1)}</dd>
					}
				}
			</dl>
		}
	</article>
}`);
	expect(bindings.map((binding) => binding.functionSource)).toEqual([
		'() => !person',
		'() => (!(!person)) ? person.age.toFixed(0) : undefined',
		"() => (!(!person) && (view) === ('short')) ? person.name.first.charAt(0) : undefined",
		"() => (!(!person) && !((view) === ('short'))) ? `${(person.name.first.toUpperCase()) ?? ''} is ${(String(person.age + 1)) ?? ''}` : undefined",
		"() => (!(!person) && !((view) === ('short'))) ? person.name.first.toUpperCase() : undefined",
		"() => (!(!person) && !((view) === ('short'))) ? String(person.age + 1) : undefined",
	]);
	for (const binding of bindings.slice(1))
		expect(
			binding.dependencies
				?.filter((dependency) => dependency.armGuard)
				.map((dependency) => dependency.source),
		).toEqual(binding.functionSource?.includes('view') ? ['person', 'view'] : ['person']);
});

const asyncArm = (arms: string) => `
import { computed } from '@markless/core';

type Found = { readonly name: string; readonly tags: ReadonlyArray<string> };
async function find(): Promise<Found | null> {
	return null;
}
function label(found: Found): string {
	return found.name.toUpperCase();
}
function Name({ name }: { readonly name: string }) @{
	<b>{name}</b>
}
function Box({ children }: { readonly children?: unknown }) @{
	<div>{children}</div>
}

export default function Page() @{
	const found = computed(async () => await find());
	<main>
		@try {
			${arms}
		} @catch (error) {
			<p>{error.message}</p>
		}
	</main>
}`;

const NONE = '@if (found === null) { <p>none</p> } @else { ';
test.fails.each([
	['a component prop', `${NONE}<Name name={label(found)} /> }`, '!(found === null)'],
	['an attribute', `${NONE}<p title={label(found)}>x</p> }`, '!(found === null)'],
	['a text', `${NONE}<p>{label(found)}</p> }`, '!(found === null)'],
	['a nested component child', `${NONE}<Box><i>{label(found)}</i></Box> }`, '!(found === null)'],
	[
		'a @switch case',
		`@switch (found === null ? 'none' : 'some') { @case 'none': { <p>none</p> } @default: { <p>{label(found)}</p> } }`,
		"!((found === null ? 'none' : 'some') === ('none'))",
	],
	['the first @if arm', `@if (found !== null) { <p>{label(found)}</p> }`, '(found !== null)'],
	[
		'a @for collection',
		`${NONE}<ul>@for (const tag of found.tags.map((tag) => tag.toUpperCase()); key tag) { <li>{tag}</li> }</ul> }`,
		'!(found === null)',
	],
])('a call over an async value in %s is only computed while its arm test holds', async (_, arms, test) => {
	const bindings = await lifted(asyncArm(arms));
	const shown = bindings.filter((binding) => !binding.functionSource?.startsWith(`() => found`));
	expect(shown.length).toBeGreaterThan(0);
	for (const binding of shown) expect(binding.functionSource).toMatch(`() => (${test}) ? `);
});

test.fails('a call passed as a component prop in an @else arm carries the arm test', async () => {
	const bindings = await lifted(`
import { state } from '@markless/core';

function Name({ name }: { readonly name: string }) @{
	<b>{name}</b>
}

export default function Page() @{
	let person = state<{ name: string } | null>(null);
	<main>
		@if (person === null) {
			<p>none</p>
		} @else {
			<Name name={person.name.toUpperCase()} />
		}
	</main>
}`);
	expect(bindings.map((binding) => binding.functionSource)).toEqual([
		'() => person === null',
		'() => (!(person === null)) ? person.name.toUpperCase() : undefined',
	]);
});
