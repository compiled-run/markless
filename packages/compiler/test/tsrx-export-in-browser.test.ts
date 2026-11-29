import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A .tsrx file's browser build carries its components, not its other exports, so browser code importing one is refused by name.

const lib = `import { shared, state } from '@markless/core';
export const client = { go() { return 1; } };
export const LABEL = 'x';
export function helper() { return 2; }
export const counterState = shared(() => {
	const s = state({ n: 0 });
	return { ...s, bump() { s.n = s.n + 1; } };
});
export function Badge() @{ <span>badge</span> }
`;

async function compilePage(page: string) {
	const [, compiled] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/lib.tsrx', source: lib, importSource: './lib.tsrx' },
		{ filename: 'src/page.tsrx', source: page },
	]);
	return collectTsrxModuleDiagnostics(compiled!).filter((item) => item.severity === 'error');
}

test.each([
	['a const object', 'client', 'client.go()'],
	['a primitive const', 'LABEL', 'LABEL.length'],
	['a function', 'helper', 'helper()'],
])('%s a .tsrx exports, used in a handler, is refused by name', async (_label, name, use) => {
	const errors = await compilePage(`import { state } from '@markless/core';
import { ${name} } from './lib.tsrx';
export default function Home() @{
	const s = state({ v: 0 });
	<button onClick={() => { s.v = Number(${use}); }}>{s.v}</button>
}
`);
	expect(errors.map((item) => item.code)).toEqual(['MARKLESS_TSRX_EXPORT_NOT_IN_BROWSER']);
	expect(errors[0]?.message).toContain(`"${name}"`);
	expect(errors[0]?.message).toContain('./lib.tsrx');
	expect(errors[0]?.suggestions[0]?.message).toContain('.ts file');
});

test('a component and a shared() definition imported from a .tsrx still compile', async () => {
	expect(
		await compilePage(`import { Badge, counterState } from './lib.tsrx';
export default function Home() @{
	const counter = counterState();
	<main>
		<Badge />
		<button onClick={() => counter.bump()}>{counter.n}</button>
	</main>
}
`),
	).toEqual([]);
});

test('a value read in markup is refused too, since the browser render reads it', async () => {
	const errors = await compilePage(`import { LABEL } from './lib.tsrx';
export default function Home() @{
	<p>{LABEL}</p>
}
`);
	expect(errors.map((item) => item.code)).toEqual(['MARKLESS_TSRX_EXPORT_NOT_IN_BROWSER']);
	expect(errors[0]?.message).toContain('"LABEL"');
});
