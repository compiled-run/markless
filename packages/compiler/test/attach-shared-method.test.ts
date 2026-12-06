import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// An inline attach function holds no shared() instance at run time, so a method it calls is inlined the way a handler's is.

const station = `
import { shared, state } from '@markless/core';

export const station = shared(() => {
	const s = state({ signal: '', owner: '' });
	return {
		...s,
		tune() {
			if (s.signal !== '') return;
			s.signal = 'on';
			return () => {
				s.signal = 'off';
			};
		},
		claim(el: { id: string }) {
			s.owner = el.id;
		},
	};
});
`;

const radio = (importLine: string) => `
${importLine}

export default function Radio() @{
	const s = station();
	<main attach={() => s.tune()}>
		<section attach={(el) => s.claim(el)} onIdle={() => {}}>{s.owner}</section>
		<button onClick={() => {}}>{s.signal}</button>
	</main>
}
`;

function errors(result: Awaited<ReturnType<typeof compileTsrxModule>>) {
	return collectTsrxModuleDiagnostics(result).filter((item) => item.severity === 'error');
}

function behaviors(result: Awaited<ReturnType<typeof compileTsrxModule>>) {
	return result.symbolModules.modules.filter((item) => item.kind === 'behavior').map((item) => item.source);
}

function runBehavior(source: string, values: Record<string, unknown>, element: unknown) {
	const writes: Array<[string, unknown]> = [];
	const behavior = new Function(source.replace(/export function (symbol_\d+)/, 'return function $1'))();
	const result = behavior({
		element,
		graph: {
			read: (_id: string, path: ReadonlyArray<string>) => values[path.join('.')],
			write: (write: { path: ReadonlyArray<string>; value: unknown }) => {
				values[write.path.join('.')] = write.value;
				writes.push([write.path.join('.'), write.value]);
			},
		},
	});
	return { writes, result };
}

test('an attach calling a shared() method of its own module compiles, runs the body, and returns its cleanup', async () => {
	const result = await compileTsrxModule({
		filename: 'src/radio.tsrx',
		source: `${station}${radio('')}`,
		symbols: [],
	});

	expect(errors(result)).toEqual([]);
	const tune = behaviors(result).find((source) => source.includes('"signal"'));
	const claim = behaviors(result).find((source) => source.includes('"owner"'));
	const values: Record<string, unknown> = { signal: '' };
	const first = runBehavior(tune!, values, {});
	expect(first.writes).toEqual([['signal', 'on']]);
	expect(typeof first.result).toBe('function');
	(first.result as () => void)();
	expect(values.signal).toBe('off');

	expect(runBehavior(tune!, { signal: 'on' }, {}).writes).toEqual([]);
	expect(runBehavior(claim!, {}, { id: 'panel' }).writes).toEqual([['owner', 'panel']]);
});

test('an attach calling a shared() method defined in another file compiles and runs the body', async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/station.tsrx', importSource: './station.tsrx', source: station },
		{ filename: 'src/radio.tsrx', source: radio(`import { station } from './station.tsrx';`) },
	]);

	const page = results.at(-1)!;
	expect(errors(page)).toEqual([]);
	const tune = behaviors(page).find((source) => source.includes('"signal"'));
	expect(runBehavior(tune!, { signal: '' }, {}).writes).toEqual([['signal', 'on']]);
});

test("an attach copying another file's method carries that file's import", async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/tone.ts',
			importSource: './tone.ts',
			source: `export function tone(name: string) { return '~' + name; }\n`,
		},
		{
			filename: 'src/dial.tsrx',
			importSource: './dial.tsrx',
			source: `
import { shared, state } from '@markless/core';
import { tone } from './tone.ts';

export const dial = shared(() => {
	const d = state({ label: '' });
	return { ...d, start() { d.label = tone('start'); } };
});
`,
		},
		{
			filename: 'src/knob.tsrx',
			source: `
import { dial } from './dial.tsrx';

export default function Knob() @{
	const d = dial();
	<div attach={() => d.start()}><button onClick={() => {}}>{d.label}</button></div>
}
`,
		},
	]);

	const knob = results.at(-1)!;
	expect(errors(knob)).toEqual([]);
	expect(behaviors(knob)[0]).toContain('import { tone } from "./tone.ts";');
});
