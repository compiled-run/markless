import { expect, test } from 'vitest';
import {
	analyzeModuleFunctionExports,
	collectTsrxModuleDiagnostics,
	compileTsrxModule,
} from '../src/index.ts';

type Values = Record<string, unknown>;
type Path = ReadonlyArray<string>;
type Run = (context: object) => unknown;

const at = (value: unknown, path: Path = []) =>
	path.reduce<unknown>((inner, key) => (inner as Values | undefined)?.[key], value);
const withAt = (value: unknown, [key, ...rest]: Path, next: unknown): unknown => {
	if (key === undefined) return next;
	const copy = (Array.isArray(value) ? [...value] : { ...(value as Values) }) as Values;
	copy[key] = withAt(copy[key], rest, next);
	return copy;
};

const change = 'export function change(target) { target.n = 9; }';
const importedFunctionWrites = {
	'./change.ts': analyzeModuleFunctionExports({ filename: 'src/change.ts', source: change })
		.writes,
};

async function run(
	source: string,
	kind: 'event-handler' | 'behavior' | 'callback-prop',
	locals: Values,
	more: Values = {},
): Promise<Values> {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source,
		symbols: [],
		importedModuleInterfaces: {},
		importedFunctionWrites,
	});
	expect(
		collectTsrxModuleDiagnostics(compiled).filter(({ severity }) => severity === 'error'),
	).toEqual([]);
	const emitted = compiled.symbolModules.modules.find(
		(candidate) => candidate.kind === kind,
	)!.source;
	const module = (await import(
		`data:text/javascript,${encodeURIComponent(
			emitted
				.replaceAll(
					/@markless\/web\/fns\/([\w-]+)/g,
					(_, name: string) =>
						new URL(`../../web/src/fns/${name}.ts`, import.meta.url).href,
				)
				.replaceAll('./labels.ts', 'data:text/javascript,export%20const%20label=%22L%22')
				.replaceAll('./change.ts', `data:text/javascript,${encodeURIComponent(change)}`),
		)}`
	)) as Record<string, unknown>;
	const values: Values = {
		...more,
		'state:count': 5,
		'state:out': 0,
		'state:box': { n: 1 },
		'state:list': [{ n: 1 }, { n: 2 }],
	};
	const changed: string[] = [];
	const cell = (id: string, path?: Path) => at(values[id], path);
	const write = (id: string, path: Path = [], value: unknown) => {
		values[id] = withAt(values[id], path, value);
		return value;
	};
	const code = Object.values(module).find((value): value is Run => typeof value === 'function')!;
	await code({
		element: {},
		event: { type: 'click' },
		args: ['given'],
		locals,
		graph: {
			read: cell,
			changed: ({ graphNodeId, path }: { graphNodeId: string; path: Path }) =>
				changed.push([graphNodeId, ...path].join('.')),
			write: ({
				graphNodeId,
				path,
				value,
			}: {
				graphNodeId: string;
				path?: Path;
				value: unknown;
			}) => write(graphNodeId, path, value),
			update: (input: {
				graphNodeId: string;
				path?: Path;
				update: (value: unknown) => unknown;
			}) =>
				write(
					input.graphNodeId,
					input.path,
					input.update(cell(input.graphNodeId, input.path)),
				),
		},
	});
	return {
		count: values['state:count'],
		out: values['state:out'],
		box: values['state:box'],
		list: values['state:list'],
		changed,
	};
}

const page = (functions: string, element: string) => `import { state } from '@markless/core';
export default function Page() @{
	let count = state(5);
	let out = state<unknown>(0);
	let box = state({ n: 1 });
	let list = state([{ n: 1 }, { n: 2 }]);
	const rows = [{ id: 1, n: 7 }, { id: 2, n: 8 }];
	${functions}
	<main><p>{out}{count}{box.n}</p>${element}</main>
}`;

// [what has the name, functions of the component, the handler, count and out afterwards]
const ownNames: ReadonlyArray<readonly [string, string, string, number, unknown]> = [
	[
		'a parameter',
		'function tick(count: number) { count++; out = count; }',
		'() => { count++; tick(10); }',
		6,
		11,
	],
	[
		'an assigned parameter',
		'function tick(count: number) { count = 3; out = count; }',
		'() => { count = 4; tick(10); }',
		4,
		3,
	],
	[
		'a local variable',
		'function tick() { let count = 1; count++; out = count; }',
		'() => { count++; tick(); }',
		6,
		2,
	],
	[
		'a nested function',
		'function tick() { function count() { return 9; } out = count(); }',
		'() => { count++; tick(); }',
		6,
		9,
	],
	[
		'a parameter of a nested function',
		'',
		'() => { count++; const add = (count: number) => { count++; out = count; }; add(10); }',
		6,
		11,
	],
	[
		'an unused parameter',
		'function read() { return count; }',
		'() => { const get = (count: number) => read(); out = get(1); }',
		5,
		5,
	],
	[
		'a destructured name',
		'function tick({ count }: { count: number }) { count++; out = count; }',
		'() => { count++; tick({ count: 10 }); }',
		6,
		11,
	],
	[
		'a destructured name with a default',
		'function tick({ count = 20 }: { count?: number }) { count++; out = count; }',
		'() => { count++; tick({}); }',
		6,
		21,
	],
	[
		'a destructured variable',
		'function tick() { let { count } = { count: 30 }; count++; out = { count }; }',
		'() => { count++; tick(); }',
		6,
		{ count: 31 },
	],
	[
		'a rest name',
		'function tick(...count: number[]) { out = count.length; }',
		'() => { count++; tick(1, 2); }',
		6,
		2,
	],
	[
		'a catch name',
		'function tick() { try { throw 40; } catch (count) { count++; out = count; } }',
		'() => { count++; tick(); }',
		6,
		41,
	],
	[
		'a loop variable',
		'function tick() { let sum = 0; for (let count = 0; count < 3; count++) sum += count; out = sum; }',
		'() => { count++; tick(); }',
		6,
		3,
	],
	[
		'a class',
		'function tick() { class count { n = 2; } out = new count().n; }',
		'() => { count++; tick(); }',
		6,
		2,
	],
	[
		'a variable beside a function that reads the state',
		'function read() { return count; }',
		'() => { let count = 1; count++; out = read() * 10 + count; }',
		5,
		52,
	],
	[
		'the handler own parameter',
		'function read() { return count; }',
		'(count) => { out = [read(), typeof count]; }',
		5,
		[5, 'object'],
	],
	[
		'a variable in one block',
		'',
		'() => { if (rows.length > 0) { let count = 1; count++; out = count; } count++; }',
		6,
		2,
	],
	[
		'a parameter two functions deep',
		'function add(count: number) { count++; return count; } function tick() { count++; out = add(count); }',
		'() => { tick(); }',
		6,
		7,
	],
];

test.each(ownNames)(
	'%s named as a state is its own variable in a handler',
	async (_, functions, handler, count, out) => {
		const source = page(functions, `<button onClick={${handler}}>x</button>`);
		expect(await run(source, 'event-handler', {})).toMatchObject({ count, out });
	},
);

test.each(ownNames)(
	'%s named as a state is its own variable in attach',
	async (_, functions, handler, count, out) => {
		const source = page(functions, `<i attach={${handler}}>x</i>`);
		expect(await run(source, 'behavior', {})).toMatchObject({ count, out });
	},
);

// [the row, functions of the component, the handler, count, out and box afterwards]
const rowNames: ReadonlyArray<
	readonly [string, string, string, string, number, unknown, unknown?]
> = [
	[
		'the row item',
		'const count of rows; key count.id',
		'function read() { return count; }',
		'() => { out = [read(), count.id]; }',
		5,
		[5, 1],
	],
	[
		'the row item, for a write',
		'const count of rows; key count.id',
		'function bump() { count = count + 1; out = count; }',
		'() => { bump(); }',
		6,
		6,
	],
	[
		'the row item, for an update',
		'const count of rows; key count.id',
		'function bump() { count++; }',
		'() => { bump(); out = count.n; }',
		6,
		7,
	],
	[
		'the row item, for a member',
		'const box of rows; key box.id',
		'function set() { box.n = box.n + 1; }',
		'() => { set(); out = box.n; }',
		5,
		7,
		{ n: 2 },
	],
	[
		'the row index',
		'const row of rows; index count; key row.id',
		'function read() { return count; }',
		'() => { out = [read(), count]; }',
		5,
		[5, 0],
	],
	[
		'a part of the row item',
		'const { id, n: count } of rows; key id',
		'function read() { return count; }',
		'() => { out = [read(), count]; }',
		5,
		[5, 7],
	],
	[
		'the row item, for a handler by name',
		'const count of rows; key count.id',
		'function bump() { count++; out = count; }',
		'bump',
		6,
		6,
	],
];

test.each(
	(['onClick', 'attach'] as const).flatMap((attribute) =>
		rowNames
			// A function named by itself in attach takes no state.
			.filter(([, , , handler]) => attribute === 'onClick' || handler !== 'bump')
			.map((shape) => [attribute, ...shape] as const),
	),
)(
	'%s: a function reads the state when %s has its name',
	async (attribute, _, row, functions, handler, count, out, box = { n: 1 }) => {
		const source = page(
			functions,
			`<ul>@for (${row}) { <li><button ${attribute}={${handler}}>x</button></li> }</ul>`,
		);
		const item = { id: 1, n: 7 };
		// A destructured item has a name the compiler makes up.
		const anyName: Values = new Proxy({}, { get: () => item });
		const locals = row.includes('index')
			? { row: item, count: 0 }
			: row.includes('{')
				? anyName
				: { count: item, box: item };
		const kind = attribute === 'attach' ? 'behavior' : 'event-handler';
		expect(await run(source, kind, locals)).toMatchObject({ count, out, box });
	},
);

test.each([
	['event-handler', 'onClick'],
	['behavior', 'attach'],
] as const)(
	'a loop variable named as a state still changes the state it holds: %s',
	async (kind, attribute) => {
		const code =
			'() => { for (const count of list) count.n = 4; const found = list.find((count) => count.n === 4); out = [count, found?.n]; }';
		const values = await run(page('', `<i ${attribute}={${code}}>x</i>`), kind, {});
		expect(values).toMatchObject({ count: 5, out: [5, 4], list: [{ n: 4 }, { n: 4 }] });
	},
);

// [what happens, functions of the component, the handler, what is different afterwards]
const rowAndState: ReadonlyArray<readonly [string, string, string, Values]> = [
	[
		'the state is set, then the row',
		'function set() { box.n = 3; }',
		'() => { set(); box.n = 4; }',
		{ box: { n: 3 }, list: [{ n: 1 }, { n: 4 }] },
	],
	[
		'the state is counted up, then the row',
		'function set() { box.n++; }',
		'() => { set(); box.n++; }',
		{ box: { n: 2 }, list: [{ n: 1 }, { n: 3 }] },
	],
	[
		'an imported function changes the state',
		'function set() { change(box); }',
		'() => { set(); }',
		{ box: { n: 9 }, changed: ['state:box.n'] },
	],
	[
		'an imported function changes the state, then the row',
		'function set() { change(box); }',
		'() => { set(); change(box); }',
		{ box: { n: 9 }, changed: ['state:box.n', 'state:list.1.n'] },
	],
];

test.each(
	(['onClick', 'attach'] as const).flatMap((attribute) =>
		rowAndState.map((shape) => [attribute, ...shape] as const),
	),
)('%s in a row named as a state: %s', async (attribute, _, functions, handler, expected) => {
	const source = `import { change } from './change.ts';\n${page(
		functions,
		`<ul>@for (const box of list; key box.n) { <li><button ${attribute}={${handler}}>x</button></li> }</ul>`,
	)}`;
	const kind = attribute === 'attach' ? 'behavior' : 'event-handler';
	expect(await run(source, kind, { box: { n: 2 } })).toMatchObject(expected);
});

test('an imported function changes the state beside a variable of the handler with its name', async () => {
	const handler = '() => { { const box = { go: change }; box.go({ n: 1 }); } change(box); }';
	const source = `import { change } from './change.ts';\n${page('', `<button onClick={${handler}}>x</button>`)}`;
	expect(await run(source, 'event-handler', {})).toMatchObject({
		box: { n: 9 },
		changed: ['state:box.n'],
	});
});

// [what the file has under the row's name, the file, the row, functions of the component, the handler, out afterwards]
const fileNames: ReadonlyArray<readonly [string, string, string, string, string, unknown]> = [
	[
		'a constant',
		'const label = "L";',
		'const label of rows; key label.id',
		'function read() { return label; }',
		'() => { out = [read(), label.id]; }',
		['L', 1],
	],
	[
		'a constant only the function reads',
		'const label = "L";',
		'const label of rows; key label.id',
		'function read() { return label; }',
		'() => { out = read(); }',
		'L',
	],
	[
		'an object',
		'const label = { n: 3 };',
		'const label of rows; key label.id',
		'function read() { return label.n; }',
		'() => { out = [read(), label.n]; }',
		[3, 7],
	],
	[
		'a constant put in an object',
		'const label = "L";',
		'const label of rows; key label.id',
		'function read() { return { label }; }',
		'() => { out = [read(), { label: label.id }]; }',
		[{ label: 'L' }, { label: 1 }],
	],
	[
		'a function given as a value',
		'function label() { return "L"; }',
		'const label of rows; key label.id',
		'function read() { return [1].map(label); }',
		'() => { out = [read(), label.id]; }',
		[['L'], 1],
	],
	[
		'an import',
		'import { label } from "./labels.ts";',
		'const label of rows; key label.id',
		'function read() { return label; }',
		'() => { out = [read(), label.id]; }',
		['L', 1],
	],
	[
		'a constant with the name of the row index',
		'const place = "L";',
		'const row of rows; index place; key row.id',
		'function read() { return place; }',
		'() => { out = [read(), place]; }',
		['L', 0],
	],
	[
		'a constant with the name of a part of the row item',
		'const n = "L";',
		'const { id, n } of rows; key id',
		'function read() { return n; }',
		'() => { out = [read(), n]; }',
		['L', 7],
	],
	[
		'a constant that a value of the component reads',
		'const label = "L";',
		'const label of rows; key label.id',
		'const text = label + "!"; function read() { return text; }',
		'() => { out = [read(), label.id]; }',
		['L!', 1],
	],
	[
		'a constant, beside a parameter with the same name',
		'const label = "L";',
		'const label of rows; key label.id',
		'function read() { const twice = (label: string) => label + label; return twice(label); }',
		'() => { out = [read(), label.id]; }',
		['LL', 1],
	],
	[
		'a constant with the longer spelling already taken',
		'const label = "L"; const label$file = "M";',
		'const label of rows; key label.id',
		'function read() { return label + label$file; }',
		'() => { out = [read(), label.id]; }',
		['LM', 1],
	],
];

test.each(
	(['onClick', 'attach', 'onPick'] as const).flatMap((attribute) =>
		fileNames.map((shape) => [attribute, ...shape] as const),
	),
)(
	'%s: a function reads the value of the file when a row has its name: %s',
	async (attribute, _, file, row, functions, handler, out) => {
		const element =
			attribute === 'onPick'
				? `<Child onPick={${handler}} />`
				: `<button ${attribute}={${handler}}>x</button>`;
		const child =
			'function Child({ onPick }: { onPick: () => void }) @{ <button onClick={() => onPick()}>c</button> }';
		const source = `${file}\n${attribute === 'onPick' ? child : ''}\n${page(
			functions,
			`<ul>@for (${row}) { <li>${element}</li> }</ul>`,
		)}`;
		const item = { id: 1, n: 7 };
		const anyName: Values = new Proxy({}, { get: () => item });
		const locals = row.includes('index')
			? { row: item, place: 0 }
			: row.includes('{')
				? anyName
				: { label: item };
		const kind = (
			{ attach: 'behavior', onClick: 'event-handler', onPick: 'callback-prop' } as const
		)[attribute];
		expect(await run(source, kind, locals)).toMatchObject({ out });
	},
);

test('a handler named by itself reads the value of the file, not the row', async () => {
	const source = `const label = "L";\n${page(
		'function read() { out = label; }',
		'<ul>@for (const label of rows; key label.id) { <li><button onClick={read}>x</button></li> }</ul>',
	)}`;
	expect(await run(source, 'event-handler', { label: { id: 1 } })).toMatchObject({ out: 'L' });
});

test('a function of the file that has the name of a row and changes a state tells the page', async () => {
	const source = `function change(target: { n: number }) { target.n = 9; }\n${page(
		'function set() { change(box); }',
		'<ul>@for (const change of rows; key change.id) { <li><button onClick={() => { set(); out = change.id; }}>x</button></li> }</ul>',
	)}`;
	expect(await run(source, 'event-handler', { change: { id: 1 } })).toMatchObject({
		box: { n: 9 },
		out: 1,
		changed: ['state:box.n'],
	});
});

// [the handler, functions of the component, out afterwards]
const ownBesideFile: ReadonlyArray<readonly [string, string, string, unknown]> = [
	['an unread variable', '() => { const label = 1; out = read(); }', '', 'L'],
	['a variable', '() => { const label = 1; out = [read(), label]; }', '', ['L', 1]],
	['a variable of a block', '() => { { let label = 1; label++; } out = read(); }', '', 'L'],
	[
		'a parameter of a nested function',
		'() => { const pair = (label: number) => [label, read()]; out = pair(2); }',
		'',
		[2, 'L'],
	],
	[
		'a variable of another function',
		'() => { out = [two(), read()]; }',
		'function two() { const label = 2; return label; }',
		[2, 'L'],
	],
	[
		'a field with the longer spelling',
		'() => { out = [read(), { label$file: 1, label: 2 }.label$file]; }',
		'',
		['L', 1],
	],
];

test.each(
	(['onClick', 'attach'] as const).flatMap((attribute) =>
		[true, false].flatMap((inRow) =>
			ownBesideFile.map((shape) => [attribute, inRow, ...shape] as const),
		),
	),
)(
	'%s, in a row of that name %s: a function reads the constant beside %s with its name',
	async (attribute, inRow, _, handler, functions, out) => {
		const button = `<button ${attribute}={${handler}}>x</button>`;
		const source = `const label = "L";\n${page(
			`function read() { return label; } ${functions}`,
			inRow
				? `<ul>@for (const label of rows; key label.id) { <li>${button}</li> }</ul>`
				: button,
		)}`;
		const kind = attribute === 'attach' ? 'behavior' : 'event-handler';
		expect(await run(source, kind, { label: { id: 1 } })).toMatchObject({ out });
	},
);

test.each([
	['a constant of the file', 'const label = "L";', '', 'L'],
	['a state', '', 'let label = state(5);', 5],
])(
	'a function that calls itself by a name of its own runs beside %s of that name',
	async (_, file, body, read) => {
		const values = await run(
			`${file}\n${page(
				`${body} const down = function label(n: number): number { return n > 0 ? label(n - 1) : 7; }; function read() { return label; }`,
				'<button onClick={() => { out = [down(2), read()]; }}>x</button>',
			)}`,
			'event-handler',
			{},
			{ 'state:label': 5 },
		);
		expect(values).toMatchObject({ out: [7, read] });
	},
);
