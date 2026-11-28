import { expect, test } from 'vitest';
import { buildSemanticGraph, compileTsrxModule } from '../src/index.ts';

const page = (declarations: string, markup: string) => `
import { computed, storage } from '@markless/core';

export default function Page() @{
	let mode = storage('mode', 'day');
	${declarations}
	<main>${markup}</main>
}
`;

async function lookups(declarations: string, markup: string) {
	const { semanticGraph: graph } = await compileTsrxModule({
		filename: 'pages/page.tsrx',
		source: page(declarations, markup),
		symbols: [],
	});
	return Object.fromEntries(
		graph.graphBindings.flatMap((binding) =>
			binding.storageLookup ? [[binding.name, binding.storageLookup]] : [],
		),
	);
}

const subject = { graphNodeId: 'storage:mode', path: [] };

test('a ternary on an equality test becomes a table with an otherwise value', async () => {
	expect(await lookups('', "<p>{mode === 'night' ? 'Night' : 'Day'}</p>")).toEqual({
		marklessTemplateExpression0: {
			kind: 'lookup',
			subject,
			cases: [['night', 'Night']],
			otherwise: 'Day',
		},
	});
});

test('a computed() over equality tests, && || and ! becomes a table', async () => {
	expect(
		await lookups(
			"const label = computed(() => (mode === 'night' || mode === 'dusk') && !(mode !== 'dusk') ? 'late' : 'early');",
			'<p>{label}</p>',
		),
	).toEqual({
		label: {
			kind: 'lookup',
			subject,
			cases: [
				['night', 'early'],
				['dusk', 'late'],
			],
			otherwise: 'early',
		},
	});
});

test('a lookup keyed by the value takes each key of the fixed object as a case', async () => {
	expect(
		await lookups(
			"const icon = computed(() => ({ night: 'moon', day: 'sun' })[mode]);",
			'<i>{icon}</i>',
		),
	).toEqual({
		icon: {
			kind: 'lookup',
			subject,
			cases: [
				['night', 'moon'],
				['day', 'sun'],
			],
			otherwise: undefined,
		},
	});
});

test('a class and an aria state from a test are tables, and a style from the value is the value in fixed text', async () => {
	const found = await lookups(
		'',
		"<button class={mode === 'night' ? 'dark lit' : 'light'} aria-pressed={mode === 'night'} style={{ color: mode, margin: 0 }}>Go</button>",
	);
	expect(Object.values(found)).toEqual(
		expect.arrayContaining([
			{ kind: 'lookup', subject, cases: [['night', true]], otherwise: false },
			{
				kind: 'value',
				subject,
				format: { before: 'color:', after: ';margin:0;', empty: 'margin:0;' },
			},
		]),
	);
});

test('a computed over another table is a table over the same value', async () => {
	const found = await lookups(
		"const label = computed(() => (mode === 'night' ? 'Night' : 'Day'));\n\tconst shout = computed(() => label === 'Night' ? 'NIGHT' : `day ${label === 'Day'}`);",
		'<p>{shout}</p>',
	);
	expect(found.shout).toEqual({
		kind: 'lookup',
		subject,
		cases: [['night', 'NIGHT']],
		otherwise: 'day true',
	});
});

test('a computed that passes the value through is the value itself', async () => {
	expect((await lookups('const same = computed(() => mode);', '<p>{same}</p>')).same).toEqual({
		kind: 'value',
		subject,
	});
});

test('an @else if chain and a @switch over tests give the arm index for each value', async () => {
	const found = await lookups(
		'',
		"@if (mode === 'night') { <b>N</b> } @else if (mode === 'dusk') { <i>D</i> } @else { <u>-</u> }",
	);
	expect(Object.values(found)).toEqual([
		{
			kind: 'lookup',
			subject,
			cases: [
				['night', 0],
				['dusk', 1],
			],
			otherwise: 2,
		},
	]);
});

test('string operations, calls and other reads are refused with the reason and where', async () => {
	const found = await lookups(
		"let other = storage('size', 'big');\n\tconst loud = computed(() => mode.toUpperCase());\n\tconst both = computed(() => mode === other ? 'same' : 'not');\n\tconst called = computed(() => format(mode));",
		'<p>{loud}{both}{called}</p>',
	);
	expect(found.loud).toEqual({
		kind: 'refused',
		subject,
		reason: 'reshapes',
		source: '() => mode.toUpperCase()',
		at: expect.stringMatching(/^pages\/page\.tsrx:\d+:\d+$/),
	});
	expect(found.both).toMatchObject({ kind: 'refused', reason: 'other-reads' });
	expect(found.called).toMatchObject({ kind: 'refused', reason: 'call' });
});

test('a module with no storage() read gets no lookup at all', async () => {
	const graph = await buildSemanticGraph({
		filename: 'pages/plain.tsrx',
		source: `import { computed, state } from '@markless/core';
export default function Plain() @{
	let mode = state('day');
	const label = computed(() => (mode === 'night' ? 'Night' : 'Day'));
	<p>{label}</p>
}
`,
	});
	expect(graph.graphBindings.some((binding) => binding.storageLookup)).toBe(false);
});

test('=== and !== compare without coercion, == and != with it', async () => {
	const found = await lookups(
		"const n = computed(() => (mode === 'night' ? 1 : 0));\n\tconst strict = computed(() => (n === '1' ? 'yes' : 'no'));\n\tconst loose = computed(() => (n == '1' ? 'yes' : 'no'));",
		'<p>{strict}{loose}</p>',
	);
	expect(found.strict).toEqual({ kind: 'lookup', subject, cases: [['night', 'no']], otherwise: 'no' });
	expect(found.loose).toEqual({ kind: 'lookup', subject, cases: [['night', 'yes']], otherwise: 'no' });
});
