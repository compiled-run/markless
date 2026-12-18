import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import type { CompileTsrxModuleResult } from '../src/index.ts';

// The paths any code reads of an async value, and whether a @catch shows its error, decide what the served payload keeps.

async function compile(
	body: string,
	extra = '',
	importedModuleInterfaces?: Parameters<typeof compileTsrxModule>[0]['importedModuleInterfaces'],
): Promise<CompileTsrxModuleResult> {
	const source = `import { computed, state } from '@markless/core';
import { load, show } from './load.ts';
${extra}
export function App() @{
	let tick = state(0);
	const user = computed(async () => load(tick));
${body}
}`;
	return compileTsrxModule({
		filename: 'src/app.tsrx',
		source,
		buildId: 'build',
		resolverId: 'resolver',
		symbols: [],
		...(importedModuleInterfaces ? { importedModuleInterfaces } : {}),
	});
}

async function reads(body: string, extra = '') {
	const compiled = await compile(body, extra);
	return compiled.semanticGraph.servedValueReads?.find(
		(read) => read.graphNodeId === 'computed:user',
	);
}

test('member chains read their paths, from markup, handlers and other computeds alike', async () => {
	const read = await reads(`	const shout = computed(() => user.profile.name.toUpperCase());
	<main>
		@try { <p title={user?.id}>{shout}</p> } @pending { <p /> }
		<button onClick={() => console.log(user.email)}>x</button>
	</main>`);
	expect(read?.paths).toEqual([['profile', 'name'], ['id'], ['email']]);
	expect(read?.errorRead).toBe(false);
});

test('a dynamic key, a spread, an opaque call and a method on the value read it whole from there', async () => {
	expect(
		(
			await reads(`	let key = state('name');
	<main>@try { <p>{user[key]}</p> } @pending { <p /> }</main>`)
		)?.paths,
	).toEqual([[]]);
	expect(
		(await reads(`	<main>@try { <p>{show({ ...user })}</p> } @pending { <p /> }</main>`))
			?.paths,
	).toEqual([[]]);
	expect(
		(await reads(`	<main>@try { <p>{show(user.profile)}</p> } @pending { <p /> }</main>`))
			?.paths,
	).toEqual([['profile']]);
	expect(
		(await reads(`	<main>@try { <p>{user.tags.join(',')}</p> } @pending { <p /> }</main>`))
			?.paths,
	).toEqual([['tags']]);
});

test('a @for row reads every item along the row binding, key included', async () => {
	const read = await reads(
		`	<ul>@try { @for (const row of user.rows; key row.id) { <li>{row.name}</li> } } @pending { <li /> }</ul>`,
	);
	expect(read?.paths).toEqual([
		['rows', 'length'],
		['rows', '[]', 'id'],
		['rows', '[]', 'name'],
	]);
});

test('a same-module child reads what its own prop references read, destructured or through the bag', async () => {
	const extra = `function Badge({ person, other = 1 }) @{ <span>{person.name}{other}</span> }
function Card(props) @{ <span>{props.person.email}</span> }
function Loose({ ...rest }) @{ <span>{rest.person}</span> }`;
	expect(
		(
			await reads(
				`	<main>@try { <Badge person={user.profile} /> } @pending { <p /> }</main>`,
				extra,
			)
		)?.paths,
	).toEqual([['profile', 'name']]);
	expect(
		(await reads(`	<main>@try { <Card person={user} /> } @pending { <p /> }</main>`, extra))
			?.paths,
	).toEqual([['email']]);
	expect(
		(await reads(`	<main>@try { <Loose person={user} /> } @pending { <p /> }</main>`, extra))
			?.paths,
	).toEqual([[]]);
});

test('an imported child reads what its module interface says, and the whole value when the interface is missing', async () => {
	const child = await compileTsrxModule({
		filename: 'src/badge.tsrx',
		source: `export function Badge({ person }) @{ <span>{person.name}</span> }`,
		buildId: 'build',
		resolverId: 'resolver',
		symbols: [],
	});
	expect(child.moduleGraphInterface.render.components[0]?.propReads).toEqual({
		person: [['name']],
	});
	const body = `	<main>@try { <Badge person={user} /> } @pending { <p /> }</main>`;
	const extra = `import { Badge } from './badge.tsrx';`;
	const known = await compile(body, extra, { './badge.tsrx': child.moduleGraphInterface });
	expect(known.semanticGraph.servedValueReads?.[0]?.paths).toEqual([['name']]);
	expect((await reads(body, extra))?.paths).toEqual([[]]);
});

test('an error is read only where a @catch binding is used around a read of the value', async () => {
	expect(
		(
			await reads(
				`	<main>@try { <p>{user.name}</p> } @pending { <p /> } @catch { <p>failed</p> }</main>`,
			)
		)?.errorRead,
	).toBe(false);
	expect(
		(
			await reads(
				`	<main>@try { <p>{user.name}</p> } @pending { <p /> } @catch (error) { <p>failed</p> }</main>`,
			)
		)?.errorRead,
	).toBe(false);
	expect(
		(
			await reads(
				`	<main>@try { <p>{user.name}</p> } @pending { <p /> } @catch (error) { <p>{error.message}</p> }</main>`,
			)
		)?.errorRead,
	).toBe(true);
	expect(
		(
			await reads(`	const label = computed(() => user.name);
	<main>@try { <p>{label}</p> } @pending { <p /> } @catch (error) { <p>{error.message}</p> }</main>`)
		)?.errorRead,
	).toBe(true);
	expect(
		(
			await reads(
				`	<main>@try { <Child person={user} /> } @pending { <p /> }</main>`,
				`import { Child } from './child.tsrx';`,
			)
		)?.errorRead,
	).toBe(true);
});

test('a module with no async value records nothing', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/plain.tsrx',
		source: `import { state } from '@markless/core'; export function App() @{ let n = state(0); <p>{n}</p> }`,
		buildId: 'build',
		resolverId: 'resolver',
		symbols: [],
	});
	expect(compiled.semanticGraph.servedValueReads).toBeUndefined();
});
