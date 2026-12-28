import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A page loads async values and matched values as planes, only where its records say it serves them.
async function compile(body: string) {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `import { computed, state } from '@markless/core';\n\nexport function Page() @{\n${body}\n}\n`,
		symbols: [],
	});
	return {
		records: Object.fromEntries(
			result.protocolState.computed.map((record) => [record.graphNodeId, record]),
		),
		planes: result.moduleGraphInterface.asyncPlanes,
	};
}

test('an async value no reader pairs with an input of its key holds nothing', async () => {
	const { records, planes } = await compile(`
	let month = state('may');
	const statement = computed(async () => ({ title: 'Statement for ' + month }));
	<main>
		<button onClick={() => (month = 'june')}>June</button>
		@try {
			<h3>{statement.title}</h3>
		} @pending {
			<p>Loading</p>
		}
	</main>`);
	expect(records['computed:statement']).not.toHaveProperty('holds');
	expect(planes).toEqual({ async: true });
});

test('a reader beside an input of the key, or beside a value fetched with the same input, holds both values', async () => {
	const { records, planes } = await compile(`
	let range = state('10d');
	const revenue = computed(async () => ({ total: range === '10d' ? 1 : 2 }));
	const costs = computed(async () => ({ total: range === '10d' ? 3 : 4 }));
	const perDay = computed(() => revenue.total / (range === '10d' ? 10 : 20));
	const profit = computed(() => revenue.total - costs.total);
	<main>
		@try {
			<p>{perDay} {profit}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>`);
	expect(records['computed:revenue']).toMatchObject({ holds: true });
	expect(records['computed:costs']).toMatchObject({ holds: true });
	expect(records['computed:perDay']).toMatchObject({ asyncFrom: ['computed:revenue'] });
	expect(records['computed:profit']).toMatchObject({
		asyncFrom: ['computed:revenue', 'computed:costs'],
	});
	expect(planes).toEqual({ async: true, held: true });
});

test('a module without async values names no plane, and its sync computeds carry no asyncFrom', async () => {
	const { records, planes } = await compile(`
	let count = state(1);
	const doubled = computed(() => count * 2);
	<button onClick={() => (count = count + 1)}>{doubled}</button>`);
	expect(records['computed:doubled']).not.toHaveProperty('asyncFrom');
	expect(planes).toBeUndefined();
});

test('a module composing a child that serves async values names the plane for it', async () => {
	const child = await compileTsrxModule({
		filename: 'src/Lookup.tsui',
		source: `import { computed } from '@markless/core';

export function Lookup() @{
	const mug = computed(async () => ({ name: 'mug' }));
	@try {
		<b>{mug.name}</b>
	} @pending {
		<i>Loading</i>
	}
}
`,
		symbols: [],
	});
	const parent = await compileTsrxModule({
		filename: 'src/Shelf.tsui',
		source: `import { Lookup } from './Lookup.tsui';

export function Shelf() @{
	<section><Lookup /></section>
}
`,
		symbols: [],
		importedModuleInterfaces: { './Lookup.tsui': child.moduleGraphInterface },
	});
	expect(child.moduleGraphInterface.asyncPlanes).toEqual({ async: true });
	expect(parent.moduleGraphInterface.asyncPlanes).toEqual({ async: true });
});

const block =(inner: string, pending = '') => `@try {
		<div>${inner}</div>
	}${pending} @catch (error) {
		<p>{error.message}</p>
	}`;
const PENDING = ` @pending {
		<p>Loading</p>
	}`;

test('only a @try that holds one without @pending names the plane that waits for it', async () => {
	const values = `
	const mug = computed(async () => ({ name: 'mug' }));
	const price = computed(async () => ({ euros: 4 }));`;
	const planesOf = async (markup: string) => (await compile(`${values}\n	<main>${markup}</main>`)).planes;
	expect(await planesOf(block(`{mug.name}${block('{price.euros}')}`, PENDING))).toEqual({ async: true, blocking: true });
	expect(await planesOf(block(`{mug.name}${block('{price.euros}', PENDING)}`))).toEqual({ async: true });
	expect(await planesOf(`${block('{mug.name}', PENDING)}${block('{price.euros}')}`)).toEqual({ async: true });
});

test('a @try around a component of another file waits for the @try without @pending in it', async () => {
	const child = await compileTsrxModule({
		filename: 'src/Price.tsui',
		source: `import { computed } from '@markless/core';

export function Price() @{
	const price = computed(async () => ({ euros: 4 }));
	${block('{price.euros}')}
}
`,
		symbols: [],
	});
	const parentPlanes = async (markup: string) =>
		(
			await compileTsrxModule({
				filename: 'src/Shelf.tsui',
				source: `import { computed } from '@markless/core';
import { Price } from './Price.tsui';

export function Shelf() @{
	const mug = computed(async () => ({ name: 'mug' }));
	<section>${markup}</section>
}
`,
				symbols: [],
				importedModuleInterfaces: { './Price.tsui': child.moduleGraphInterface },
			})
		).moduleGraphInterface.asyncPlanes;
	expect(child.moduleGraphInterface.asyncPlanes).toEqual({ async: true });
	expect(await parentPlanes(block('{mug.name}<Price />', PENDING))).toEqual({ async: true, blocking: true });
	expect(await parentPlanes(`${block('{mug.name}', PENDING)}<Price />`)).toEqual({ async: true });
});

test('a @try that loads nothing itself waits for one inside its own content, and only then', async () => {
	const waits = async (markup: string, statement = '') => {
		const compiled = await compileTsrxModule({
			filename: 'src/Shelf.tsui',
			source: `import { computed } from '@markless/core';

function Price() @{
	const price = computed(async () => ({ euros: 4 }));
	${block('{price.euros}')}
}

function Covered() @{
	const price = computed(async () => ({ euros: 4 }));
	${block(block('{price.euros}'), PENDING)}
}

export function Shelf() @{
	const mug = computed(async () => ({ name: 'mug' }));
	${statement}
	<main>${markup}</main>
}
`,
			symbols: [],
		});
		const own = compiled.semanticGraph.asyncBoundaries.find((boundary) => boundary.componentName === 'Shelf')!;
		const arm = compiled.renderData.boundaries.find((boundary) => boundary.boundaryId === own.id)!;
		return { waits: own.waitsForInner === true, shows: arm.initiallyServedArm === 0 ? 'content' : 'pending' };
	};
	const waiting = { waits: true, shows: 'pending' };
	const atOnce = { waits: false, shows: 'content' };
	expect(await waits(block(block('{mug.name}'), PENDING))).toEqual(waiting);
	expect(await waits(block('<Price />', PENDING))).toEqual(waiting);
	expect(await waits(block('<h2>Mugs</h2>', PENDING))).toEqual(atOnce);
	expect(await waits(block('<Price />'))).toEqual(atOnce);
	expect(await waits(block(block('{mug.name}', PENDING), PENDING))).toEqual(atOnce);
	expect(await waits(block('<h2>Mugs</h2>', ' @pending {\n\t\t<Price />\n\t}'))).toEqual(atOnce);

	expect(await waits(block(block('<h2>Mugs</h2>'), PENDING))).toEqual(atOnce);
	expect(await waits(block(block('<Price />'), PENDING))).toEqual(waiting);
	expect(await waits(block('<Covered />', PENDING))).toEqual(atOnce);

	const failing = "const save = async () => { await null; throw new Error('not saved'); };";
	const button = '<button onClick={save}>Save</button>';
	expect(await waits(block(button, PENDING), failing)).toEqual(atOnce);
	expect(await waits(block(`${button}<Price />`, PENDING), failing)).toEqual(waiting);
});

// The page sends no value for a computed only a child's prop reads. Content the child loads later derives it, with code only such a page names.
test('a computed handed to a child with async values names the plane for values the page does not send', async () => {
	const child = await compileTsrxModule({
		filename: 'src/Ticket.tsui',
		source: `import { computed } from '@markless/core';

export function Ticket({ address }: { readonly address: string }) @{
	const job = computed(async () => ({ title: 'Job' }));
	@try {
		<a href={address}>{job.title}</a>
	} @pending {
		<i>Loading</i>
	}
}

export function Plain({ address }: { readonly address: string }) @{
	<a href={address}>Open</a>
}
`,
		symbols: [],
	});
	const page = async (body: string, imported = child.moduleGraphInterface) =>
		(
			await compileTsrxModule({
				filename: 'src/Page.tsui',
				source: `import { computed, state } from '@markless/core';
import { Ticket } from './Ticket.tsui';

export function Page() @{
	let open = state('7');
	const address = computed(() => '/jobs?open=' + open);
	${body}
}
`,
				symbols: [],
				importedModuleInterfaces: { './Ticket.tsui': imported },
			})
		).moduleGraphInterface.asyncPlanes;

	expect(child.moduleGraphInterface.asyncPlanes).toEqual({ async: true });
	expect(await page('<main><Ticket address={address} /></main>')).toEqual({ async: true, unsent: true });
	// Sent as it is: a state, a fixed text, or a computed shown only beside the child.
	expect(await page('<main><Ticket address={open} /></main>')).toEqual({ async: true });
	expect(await page('<main><p>{address}</p><Ticket address="/jobs" /></main>')).toEqual({ async: true });
	// A child without async values settles nothing.
	const { asyncPlanes: _planes, ...still } = child.moduleGraphInterface;
	expect(await page('<main><Ticket address={address} /></main>', still)).toBeUndefined();
});
