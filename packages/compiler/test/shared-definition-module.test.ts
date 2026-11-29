import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A .tsrx file that only declares shared() definitions renders nothing by design, so it builds quietly.

const compile = (source: string) =>
	compileTsrxModule({ filename: 'src/account.tsrx', source, symbols: [] });

test('a module holding only a shared() definition reports nothing', async () => {
	const compiled = await compile(`import { computed, shared, state } from '@markless/core';
export const accountState = shared(() => {
	const user = state({ name: '' });
	const signedIn = computed(() => user.name !== '');
	return { ...user, signedIn, signIn(name: string) { user.name = name; } };
});
`);
	expect(collectTsrxModuleDiagnostics(compiled)).toEqual([]);
});

test('a module with neither a component nor a shared() definition still warns that it renders nothing', async () => {
	const compiled = await compile(`export const greeting = 'hello';\n`);
	expect(collectTsrxModuleDiagnostics(compiled).map((item) => [item.severity, item.code])).toEqual([
		['warning', 'MARKLESS_PUBLIC_RENDER_ROOT_UNSUPPORTED'],
	]);
});
