import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

async function valueOf(body: string, shown = '{all}') {
	const compiled = await compileTsrxModule({
		filename: '/app/page.tsui',
		symbols: [],
		source: `import { computed, state } from '@markless/core';
export default function Page() @{
	let count = state(5);
	let user = state({ name: 'Ada' });
	const all = computed(() => ${body});
	<main><button onClick={() => { count++; user.name = 'Bo'; }}>go</button><b>${shown}</b></main>
}
`,
	});
	expect(collectTsrxModuleDiagnostics(compiled)).toEqual([]);
	const derive = compiled.symbolModules.modules.find(({ kind }) => kind === 'sync-computed-derive')!;
	const url = `data:text/javascript,${encodeURIComponent(derive.source)}`;
	const module = (await import(/* @vite-ignore */ url)) as Record<string, unknown>;
	const run = Object.values(module).find((value) => typeof value === 'function') as (context: unknown) => unknown;
	const values: Record<string, unknown> = { 'state:count': 5, 'state:user': { name: 'Ada' } };
	const at = (value: unknown, path: ReadonlyArray<string> = []) =>
		path.reduce((held, key) => (held as Record<string, unknown>)[key], value);
	return run({ graph: { read: (id: string, path?: string[]) => at(values[id], path) } });
}

test.each([
	['a parameter', '[1, 2].map((count) => count * 2).concat(count)', [2, 4, 5]],
	['a parameter taken apart', '[{ count: 1 }].map(({ count }) => count).concat(count)', [1, 5]],
	['a parameter read by member', "[{ name: 'Cy' }].map((user) => user.name).concat(user.name)", ['Cy', 'Ada']],
	['a parameter given on by its own name', '[1].map((count) => ({ count })).concat({ count })', [{ count: 1 }, { count: 5 }]],
	['a name in a block', '{ const seen = [count]; { const count = 1; seen.push(count); } return seen; }', [5, 1]],
	['a loop name', '{ const seen = [count]; for (const count of [1, 2]) seen.push(count); return seen; }', [5, 1, 2]],
	['a caught value', '{ const seen = [count]; try { throw 1; } catch (count) { seen.push(count as number); } return seen; }', [5, 1]],
	['the parameter of an inner function', '{ function twice(count: number) { return count * 2; } return twice(1) + count; }', 7],
])('%s of a computed, named like a state, is its own', async (_, body, value) => {
	expect(await valueOf(body)).toEqual(value);
});
