import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const page = (body: string, attach: string, beside = '') => `import { state } from '@markless/core';
export default function Page({ step }: { step: number }) @{
	let seconds = state(1);
	${body}
	<main><i attach={${attach}} />${beside}<p>{seconds}</p></main>
}
`;

async function compile(source: string) {
	const compiled = await compileTsrxModule({ filename: 'src/Page.tsui', source, symbols: [] });
	return {
		errors: collectTsrxModuleDiagnostics(compiled).filter(
			({ severity }) => severity === 'error',
		),
		behavior:
			compiled.symbolModules.modules.find(({ kind }) => kind === 'behavior')?.source ?? '',
	};
}

/** What `seconds` holds once the behavior module ran on an element. */
async function secondsAfter(source: string) {
	const { errors, behavior } = await compile(source);
	expect(errors).toEqual([]);
	const module = await import(
		`data:text/javascript;charset=utf-8,${encodeURIComponent(
			behavior.replaceAll(
				/@markless\/web\/fns\/([\w-]+)/g,
				(_match, name: string) =>
					new URL(`../../web/src/fns/${name}.ts`, import.meta.url).href,
			),
		)}`
	);
	const values = new Map<string, unknown>([
		['state:seconds', 1],
		['prop:props', { step: 5 }],
	]);
	const read = (id: string, path: ReadonlyArray<string> = []) =>
		path.reduce((value, key) => (value as Record<string, unknown>)[key], values.get(id));
	const graph = {
		read,
		write: ({ graphNodeId, value }: { graphNodeId: string; value: unknown }) =>
			values.set(graphNodeId, value),
		update: ({
			graphNodeId,
			update,
		}: {
			graphNodeId: string;
			update: (value: unknown) => unknown;
		}) => values.set(graphNodeId, update(values.get(graphNodeId))),
	};
	const run = Object.values(module).find((value) => typeof value === 'function') as (
		context: unknown,
	) => unknown;
	await run({ element: {}, graph });
	return values.get('state:seconds');
}

const TICK = 'function tick() { seconds++; }';

test.each([
	['also given to onClick by name', TICK, '() => tick()', '<button onClick={tick}>b</button>', 2],
	['on its own', TICK, '() => tick()', '', 2],
	['a const arrow', 'const tick = () => { seconds++; };', '() => tick()', '', 2],
	['handed on', TICK, '() => [0, 0].forEach(tick)', '', 3],
	[
		'calling another that reads a prop',
		'function add(by: number) { seconds += by; } function tick() { add(step); }',
		'() => tick()',
		'<button onClick={tick}>b</button>',
		6,
	],
	[
		'with a default read from state',
		'function set(to = seconds + 9) { seconds = to; }',
		'() => set()',
		'',
		10,
	],
])(
	'an inline attach behavior runs a body function that uses state: %s',
	async (_name, body, attach, beside, seconds) => {
		expect(await secondsAfter(page(body, attach, beside))).toBe(seconds);
	},
);

test('a body function that uses state is refused as a factory, also when onClick names it', async () => {
	const { errors } = await compile(page(TICK, 'tick', '<button onClick={tick}>b</button>'));
	expect(errors[0]).toMatchObject({
		code: 'MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED',
		suggestions: [{ message: expect.stringContaining('attach={(element) => setup(element)}') }],
	});
});

test.each([
	[
		'a parameter',
		'let other = state(0); function tick(seconds: number) { seconds++; other = seconds; }',
		'<i attach={() => { seconds++; tick(10); }} />',
	],
	[
		'a variable of the function',
		'let other = state(0); function tick() { let seconds = 0; seconds++; other = seconds; }',
		'<i attach={() => { seconds++; tick(); }} />',
	],
	[
		'the row',
		TICK,
		'@for (const seconds of [1, 2]; key seconds) { <i attach={() => tick()} /> }',
	],
])(
	'a name of the component that %s has as well is refused, not mixed up',
	async (_name, body, markup) => {
		const source = page(body, '() => {}').replace('<i attach={() => {}} />', markup);
		const { errors } = await compile(source);
		expect(errors[0]!.message).toContain('`seconds` means two things in this `attach`');
		expect(errors[0]!.suggestions![0]!.message).toContain('Rename the other `seconds`');
	},
);

test('a parameter named like a state that nothing here uses is left alone', async () => {
	const body = 'let other = state(0); function tick(other: number) { seconds = other; }';
	expect(await secondsAfter(page(body, '() => tick(7)'))).toBe(7);
});
