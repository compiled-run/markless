import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A function of this module that creates no graph state returns a plain value; only one that can hand state back is a state helper.

const HELPER_CODE = 'MARKLESS_STATE_HELPER_RETURN_UNSUPPORTED';

function errorCodes(result: Awaited<ReturnType<typeof compileTsrxModule>>) {
	return collectTsrxModuleDiagnostics(result)
		.filter((item) => item.severity === 'error')
		.map((item) => item.code);
}

async function compile(source: string) {
	return compileTsrxModule({ filename: 'src/helpers.tsrx', source, symbols: [], importedModuleInterfaces: {} });
}

const plainHelpers = `
import { shared, state } from '@markless/core';

function describe(id: string) {
	return { label: id.toUpperCase(), size: id.length };
}
function pairOf(id: string) {
	return [id, id.length] as const;
}
function wrapped(id: string) {
	return describe(id);
}
`;

test.each([
	['destructured in a shared() method', `
export const card = shared(() => {
	const s = state({ label: '' });
	return { ...s, show(id: string) { const { label, size } = describe(id); s.label = label + size; } };
});
export default function Card() @{
	const c = card();
	<button onClick={() => c.show('ab')}>{c.label}</button>
}`],
	['kept whole in a component body', `
export default function Card() @{
	const info = describe('ab');
	<p>{info.label}</p>
}`],
	['destructured in a component body', `
export default function Card() @{
	const { label } = describe('ab');
	<p>{label}</p>
}`],
	['array-destructured in a component body', `
export default function Card() @{
	const [name, size] = pairOf('ab');
	<p>{name}{size}</p>
}`],
	['destructured in a handler', `
export default function Card() @{
	const s = state({ label: '' });
	<button onClick={() => { const { label } = wrapped('ab'); s.label = label; }}>{s.label}</button>
}`],
])('a plain helper return %s compiles', async (_label, body) => {
	const result = await compile(`${plainHelpers}${body}`);
	expect(errorCodes(result)).toEqual([]);
});

test('the shared() method that destructures a plain helper return writes the derived value', async () => {
	const result = await compile(`${plainHelpers}
export const card = shared(() => {
	const s = state({ label: '' });
	return { ...s, show(id: string) { const { label, size } = describe(id); s.label = label + size; } };
});
export default function Card() @{
	const c = card();
	<button onClick={() => c.show('ab')}>{c.label}</button>
}`);

	const handler = result.symbolModules.modules.find((item) => item.kind === 'event-handler')!.source;
	const writes: unknown[] = [];
	new Function(handler.replace('export function symbol_0', 'return function symbol_0'))()({
		graph: { write: (write: { value: unknown }) => writes.push(write.value) },
	});
	expect(writes).toEqual(['AB2']);
});

test.each([
	['directly', `function counters() { const n = state({ v: 1 }); return { n }; }`],
	['through another helper', `function inner() { return state({ v: 1 }); } function counters() { const n = inner(); return { n }; }`],
])('a helper that creates state %s and returns it in an object is still refused', async (_label, helper) => {
	const result = await compile(`
import { state } from '@markless/core';
${helper}
export default function Card() @{
	const { n } = counters();
	<p>{n.v}</p>
}`);
	expect(errorCodes(result)).toContain(HELPER_CODE);
});
