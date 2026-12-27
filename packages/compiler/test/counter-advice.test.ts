import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const page = (code: string, element: string, head = '') =>
	`${head}export default function Page() @{\n\t${code}\n\t<main>${element}</main>\n}\n`;

async function errors(source: string) {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source,
		buildId: 'test-build',
		resolverId: 'test-resolver',
		symbols: [],
	});
	return collectTsrxModuleDiagnostics(result)
		.filter(({ severity }) => severity === 'error')
		.map(({ code, suggestions }) => ({
			code,
			fix: suggestions[0]?.message.match(/`(.*?)`/)?.[1],
		}));
}

test.each([
	[
		'a counter',
		'let count = 0;',
		'<button onClick={() => count++}>{count}</button>',
		'let count = state(0)',
	],
	[
		'an assignment',
		'let count = 1;',
		'<button onClick={() => { count = count + 1; }}>{count}</button>',
		'let count = state(1)',
	],
	[
		'a list',
		'let list = [1];',
		'<button onClick={() => { list = [...list, 2]; }}>{list.length}</button>',
		'let list = state([1])',
	],
	[
		'one the page does not show',
		'let count = 0;',
		'<button onClick={() => { count++; }}>go</button>',
		'let count = state(0)',
	],
])(
	'%s in a plain variable is told at once to be let and state()',
	async (_name, code, element, fix) => {
		expect((await errors(page(code, element)))[0]).toEqual({
			code: 'MARKLESS_HANDLER_READS_RENDER_LOCAL',
			fix,
		});
	},
);

test('every message about the counter gives advice that works', async () => {
	const found = await errors(
		page('const count = 0;', '<button onClick={() => count++}>{count}</button>'),
	);
	expect(found[0]).toEqual({
		code: 'MARKLESS_STATE_STALE_LOCAL_WRITE',
		fix: 'let count = state(...)',
	});
	const head = "import { state } from '@markless/core';\n";
	expect(
		await errors(
			page('let count = state(0);', '<button onClick={() => count++}>{count}</button>', head),
		),
	).toEqual([]);
});

const PRESS = '<button onClick={() => setCount(count + 1)}>{count}</button>';

async function refusals(source: string) {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source,
		buildId: 'test-build',
		resolverId: 'test-resolver',
		symbols: [],
	});
	return collectTsrxModuleDiagnostics(result).map(({ message, primarySpan, suggestions }) => ({
		at: source.slice(primarySpan?.start, primarySpan?.end),
		message,
		fix: suggestions[0]?.message,
	}));
}

test.each([
	[
		'a pair',
		'const [count, setCount] = makeCount(0);',
		PRESS,
		'makeCount(0)',
		'let count = state(0)',
	],
	[
		'an object',
		'const { count, setCount } = makeCount();',
		PRESS,
		'makeCount()',
		'let count = state(...)',
	],
	[
		'a function for the first value',
		'const [count, setCount] = makeCount(() => 0);',
		PRESS,
		'makeCount(() => 0)',
		'let count = state(...)',
	],
	[
		'the function as the handler',
		'const [count, setCount] = makeCount(0);',
		'<button onClick={setCount}>{count}</button>',
		'makeCount(0)',
		'let count = state(0)',
	],
	[
		'two buttons',
		'const [count, setCount] = makeCount(0);',
		`${PRESS}${PRESS}`,
		'makeCount(0)',
		'let count = state(0)',
	],
])(
	'a changing value from a function nobody declared is told to be state(): %s',
	async (_name, code, element, at, spelled) => {
		expect(await refusals(page(code, element))).toEqual([
			{
				at,
				message: expect.stringContaining(
					'This file neither declares nor imports `makeCount`',
				),
				fix: `For a value that changes, write \`${spelled}\`, with \`state\` from \`@markless/core\`. Assign to \`count\` where you call \`setCount\`.`,
			},
		]);
	},
);

test('without a changing value the advice is to import or declare the function', async () => {
	const [refused] = await refusals(
		page('const { width } = measure();', '<button onClick={() => alert(width)}>go</button>'),
	);
	expect(refused?.fix).toBe(
		'Import `measure` or declare it in this file. If it is a global of the browser, call it inside the handler.',
	);
});

test.each([
	['declares', 'const makeCount = (n: number) => [n, () => {}];\n'],
	['imports', "import { makeCount } from 'some-package';\n"],
])('a function the file %s keeps the message about the local', async (_name, head) => {
	const [refused] = await refusals(page('const [count, setCount] = makeCount(0);', PRESS, head));
	expect(refused?.message).toContain(
		'The `onClick` handler reads `setCount`, a local of the component body',
	);
});

test('a global called in the component body is not refused', async () => {
	expect(await refusals(page('const copy = structuredClone([1]);', '<b>{copy[0]}</b>'))).toEqual(
		[],
	);
});
