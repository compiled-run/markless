import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A component definition names the cells that are one node per page, so a browser render never qualifies them by instance.

const errors = (compiled: Awaited<ReturnType<typeof compileTsrxModule>>) =>
	[...compiled.semanticGraph.diagnostics, ...compiled.stateLowering.diagnostics].filter(
		(diagnostic) => diagnostic.severity === 'error',
	);

const pageCellIds = (compiled: Awaited<ReturnType<typeof compileTsrxModule>>, name: string) =>
	compiled.publicRenderModule.componentDefinitions.find((definition) => definition.name === name)
		?.pageCellIds;

const account = (scope: string) => `import { shared, state } from '@markless/core';
export const accountState = shared(() => {
	const user = state({ name: '' });
	return { ...user };
}${scope});
`;

const avatar = `import { accountState } from './account.tsrx';
export function Avatar() @{
	const account = accountState();
	<span>{account.name}</span>
}
`;

async function compileAvatar(scope: string) {
	const [, compiled] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/account.tsrx', source: account(scope), importSource: './account.tsrx' },
		{ filename: 'src/avatar.tsrx', source: avatar },
	]);
	expect(errors(compiled!)).toEqual([]);
	return compiled!;
}

test('an app-scoped shared() cell an imported reader declares is a page cell', async () => {
	for (const scope of ['', ", { scope: 'app' }", ", { scope: 'container' }"])
		expect(pageCellIds(await compileAvatar(scope), 'Avatar')).toEqual([
			'shared:src/account.tsrx#accountState/state:user',
		]);
});

test('a subtree-scoped shared() cell is not a page cell', async () => {
	expect(pageCellIds(await compileAvatar(", { scope: 'subtree' }"), 'Avatar')).toBeUndefined();
});

test('a storage() cell is a page cell and a state() cell is not', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/lamp.tsrx',
		source: `import { state, storage } from '@markless/core';
export function Lamp() @{
	let glow = storage('room', 'off');
	const taps = state({ n: 0 });
	<p onClick={() => { taps.n = taps.n + 1; glow = 'on'; }}>{glow}{taps.n}</p>
}
`,
		buildId: 'build',
		resolverId: 'resolver',
		symbols: [],
	});
	expect(errors(compiled)).toEqual([]);
	expect(pageCellIds(compiled, 'Lamp')).toEqual(['storage:room']);
});

test('a component with no page cell carries no list', async () => {
	const compiled = await compileTsrxModule({
		filename: 'src/plain.tsrx',
		source: `import { state } from '@markless/core';
export function Plain() @{
	const taps = state({ n: 0 });
	<p onClick={() => { taps.n = taps.n + 1; }}>{taps.n}</p>
}
`,
		buildId: 'build',
		resolverId: 'resolver',
		symbols: [],
	});
	expect(errors(compiled)).toEqual([]);
	expect(pageCellIds(compiled, 'Plain')).toBeUndefined();
});

test('a component reading the definition directly by name lists the same page cell', async () => {
	const [, compiled] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/account.tsrx', source: account(''), importSource: './account.tsrx' },
		{
			filename: 'src/avatar.tsrx',
			source: `import { accountState } from './account.tsrx';
export function Avatar() @{
	<span>{accountState.name}</span>
}
`,
		},
	]);
	expect(errors(compiled!)).toEqual([]);
	expect(pageCellIds(compiled!, 'Avatar')).toEqual(['shared:src/account.tsrx#accountState/state:user']);
});
