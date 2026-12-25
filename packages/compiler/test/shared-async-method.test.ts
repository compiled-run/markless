import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A shared() method written `async` is copied into the calling handler as an async function.

const account = `import { shared, state } from '@markless/core';
export const accountState = shared(() => {
	const user = state({ name: '', status: 'out' });
	return {
		...user,
		async signIn(name: string) {
			user.status = 'loading';
			const response = await fetch('/api/login?name=' + name);
			user.name = await response.text();
			user.status = 'in';
		},
	};
});
export function Here() @{
	const account = accountState();
	<button onClick={() => account.signIn('ada')}>{account.status}</button>
}
`;

const errors = (result: Parameters<typeof collectTsrxModuleDiagnostics>[0]) =>
	collectTsrxModuleDiagnostics(result).filter((item) => item.severity === 'error');

async function compileApp(page: string) {
	const [accountModule, pageModule] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/account.tsrx', source: account, importSource: './account.tsrx' },
		{ filename: 'src/page.tsrx', source: page },
	]);
	return { accountModule: accountModule!, pageModule: pageModule! };
}

const handlerSource = (result: Awaited<ReturnType<typeof compileApp>>['pageModule']) =>
	result.symbolModules.modules.find((item) => item.kind === 'event-handler')?.source ?? '';

const awaitedWrites = [
	'context.graph.write({ graphNodeId: "shared:src/account.tsrx#accountState/state:user", path: ["status"], value: \'loading\' })',
	'await (context.releaseQueue?.(), response.text())',
	'path: ["status"], value: \'in\'',
];

test('the method records that it is async', async () => {
	const { accountModule } = await compileApp(`export default function Page() @{ <span>x</span> }`);
	const signIn = accountModule.semanticGraph.sharedDefinitions[0]?.returnProperties?.find(
		(property) => property.name === 'signIn',
	);
	expect(signIn).toMatchObject({ kind: 'method', async: true });
});

test('a call in the defining file becomes an async function with every write lowered', async () => {
	const { accountModule } = await compileApp(`export default function Page() @{ <span>x</span> }`);
	expect(errors(accountModule)).toEqual([]);
	const source = handlerSource(accountModule);
	expect(source).toContain('(async (name) => {');
	for (const part of awaitedWrites) expect(source).toContain(part);
});

test('a call from another file compiles the same way', async () => {
	const { pageModule } = await compileApp(`import { accountState } from './account.tsrx';
export default function Page() @{
	const account = accountState();
	<button onClick={() => account.signIn('bo')}>{account.status}</button>
}
`);
	expect(errors(pageModule)).toEqual([]);
	const source = handlerSource(pageModule);
	expect(source).toContain('(async (name) => {');
	for (const part of awaitedWrites) expect(source).toContain(part);
});

test('a handler that awaits the call runs its own next write after the method finishes', async () => {
	const { pageModule } = await compileApp(`import { accountState } from './account.tsrx';
export default function Page() @{
	const account = accountState();
	<button onClick={async () => { await account.signIn('bo'); account.status = 'done'; }}>{account.status}</button>
}
`);
	expect(errors(pageModule)).toEqual([]);
	const source = handlerSource(pageModule);
	const call = source.indexOf('await (async (name) => {');
	expect(call).toBeGreaterThan(-1);
	expect(source.indexOf("value: 'done'")).toBeGreaterThan(source.indexOf("value: 'in'"));
});

test('an async method called on the definition directly, with no call to it, compiles the same way', async () => {
	const { pageModule } = await compileApp(`import { accountState } from './account.tsrx';
export default function Page() @{
	<button onClick={() => accountState.signIn('bo')}>{accountState.status}</button>
}
`);
	expect(errors(pageModule)).toEqual([]);
	const source = handlerSource(pageModule);
	expect(source).toContain('(async (name) => {');
	for (const part of awaitedWrites) expect(source).toContain(part);
});
