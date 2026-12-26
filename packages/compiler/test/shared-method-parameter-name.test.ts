import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const source = (method: string, call: string) => `
import { computed, shared, state } from '@markless/core';

export const box = shared(() => {
	const s = state({ kept: '', drafts: {} as Record<string, string>, seen: [] as string[] });
	return { ...s, ${method} };
}, { scope: 'app' });

export function Page() @{
	const b = box();
	const text = computed(() => b.drafts.one ?? '');
	let count = state(3);

	<div>
		<button type="button" onClick={() => { ${call} }}>x</button>
		<p>{text}{count}{b.kept}</p>
	</div>
}
`;

async function handler(method: string, call: string) {
	const compiled = await compileTsrxModule({ filename: 'src/box.tsui', source: source(method, call), buildId: 'build', resolverId: 'resolver', symbols: [] });
	const errors = [...compiled.semanticGraph.diagnostics, ...compiled.stateLowering.diagnostics].filter((each) => each.severity === 'error');
	const symbol = compiled.symbolResolver.symbols.find((each) => each.kind === 'event-handler');
	return { errors, module: compiled.symbolModules.modules.find((each) => each.symbolId === symbol?.id)?.source ?? '' };
}

const METHODS = [
	['written to a field', 'keep(text: string) { s.kept = text; }', "b.keep('');"],
	['a value in a copied record', 'keep(key: string, text: string) { s.drafts = { ...s.drafts, [key]: text }; }', "b.keep('one', '');"],
	['a value under its own name', 'keep(text: string) { s.drafts = { ...s.drafts, text }; }', "b.keep('');"],
	['a call argument', 'keep(text: string) { console.log(text); }', "b.keep('');"],
	['inside an object handed to a call', 'keep(text: string) { console.log({ text }, { said: text }); }', "b.keep('');"],
	['in a nested function', 'keep(text: string) { s.seen = s.seen.filter((each) => each !== text); }', "b.keep('');"],
	['after an await', 'async keep(text: string) { await Promise.resolve(); s.kept = text; }', "void b.keep('');"],
	['taken from an object', 'keep({ text }: { text: string }) { s.drafts = { ...s.drafts, one: text }; }', "b.keep({ text: '' });"],
] as const;

// The component's own `text` is not what the method's parameter of that name holds.
test.each(METHODS)('a method parameter keeps its own value when the component has the same name: %s', async (_, method, call) => {
	const { errors, module } = await handler(method, call);
	expect(errors).toEqual([]);
	expect(module).not.toContain('void context;');
	expect(module).not.toContain('computed:text');
});

test.each(METHODS)('and when the handler reads the component\'s value itself: %s', async (_, method, call) => {
	const { errors, module } = await handler(method, `const sent = text; ${call} console.info(sent);`);
	expect(errors).toEqual([]);
	expect(module.split('read("computed:text")').length - 1).toBe(1);
});
