import { expect, test } from 'vitest';
import { collectScriptSharedDefinitionDiagnostics } from '../src/index.ts';

// shared() is compiled only in .tsrx files, so a plain script module that calls it is refused by name.

const diagnose = (source: string, filename = 'src/account.ts') =>
	collectScriptSharedDefinitionDiagnostics({ filename, source });

test('a shared() definition in a .ts file is refused at the call, naming the definition', () => {
	const source = `import { shared, state } from '@markless/core';
export const accountState = shared(() => {
	const user = state({ name: '' });
	return { ...user };
});
`;
	const [diagnostic, ...rest] = diagnose(source);
	expect(rest).toEqual([]);
	expect(diagnostic).toMatchObject({
		code: 'MARKLESS_SHARED_DEFINITION_IN_SCRIPT',
		severity: 'error',
		primarySpan: { filename: 'src/account.ts', start: source.indexOf('shared(() =>') },
	});
	expect(diagnostic?.message).toContain('"accountState"');
	expect(diagnostic?.suggestions[0]?.message).toContain('src/account.tsrx');
});

test('a renamed import of shared() is still refused', () => {
	expect(
		diagnose(`import { shared as defineShared } from '@markless/core';
export const cartState = defineShared(() => ({}));
`).map((item) => item.code),
	).toEqual(['MARKLESS_SHARED_DEFINITION_IN_SCRIPT']);
});

test('a .js file is refused the same way', () => {
	expect(
		diagnose(`import { shared } from '@markless/core';\nexport const a = shared(() => ({}));\n`, 'src/a.js').map(
			(item) => item.code,
		),
	).toEqual(['MARKLESS_SHARED_DEFINITION_IN_SCRIPT']);
});

test('a script that imports nothing from @markless/core, or only types, is untouched', () => {
	expect(diagnose(`export function shared() { return 1; }\nexport const x = shared();\n`)).toEqual([]);
	expect(diagnose(`import type { SharedDefinition } from '@markless/core';\nexport type A = SharedDefinition<number>;\n`)).toEqual([]);
	expect(diagnose(`export const authClient = { signIn() {} };\n`)).toEqual([]);
});

test('a local function or parameter named like the import is not the import', () => {
	expect(
		diagnose(`import { shared } from '@markless/core';
export function wrap(shared: () => number) { return shared(); }
export function inner() {
	const shared = () => 1;
	return shared();
}
`),
	).toEqual([]);
});

test('a parenthesized or asserted call of the import is refused too', () => {
	expect(
		diagnose(`import { shared } from '@markless/core';
export const a = (shared)(() => ({}));
export const b = (shared as typeof shared)(() => ({}));
`).map((item) => item.code),
	).toEqual(['MARKLESS_SHARED_DEFINITION_IN_SCRIPT', 'MARKLESS_SHARED_DEFINITION_IN_SCRIPT']);
});

test('a satisfies-wrapped call and a namespace call of shared() are refused too', () => {
	expect(
		diagnose(`import { shared } from '@markless/core';
import * as core from '@markless/core';
export const a = (shared satisfies typeof shared)(() => ({}));
export const b = core.shared(() => ({}));
export const c = core.state;
`).map((item) => item.code),
	).toEqual(['MARKLESS_SHARED_DEFINITION_IN_SCRIPT', 'MARKLESS_SHARED_DEFINITION_IN_SCRIPT']);
});

test('a namespace of another package with a shared member is not the framework', () => {
	expect(diagnose(`import * as lib from './lib.ts';
export const a = lib.shared(() => ({}));
`)).toEqual([]);
});
