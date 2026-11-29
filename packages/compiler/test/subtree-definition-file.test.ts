import { expect, test } from 'vitest';
import { widgetRootComponents } from '../src/passes/public-render/shared-seed-pass.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A subtree shared() value declared in a file with no component of its own is
// rooted by the files that use it, by the rule a declaring file would apply.

const definition = `import { shared, state } from '@markless/core';
export const tabs = shared(() => {
	const choice = state({ open: 0 });
	return choice;
}, { scope: 'subtree' });
`;

const widget = `import { tabs } from './tabs.tsrx';
export function Tabs() @{
	<div><button onClick={() => (tabs.open = tabs.open + 1)}>Next</button><Panel /></div>
}
function Panel() @{
	<p>open {tabs.open}</p>
}
`;

async function compile(definitionSource: string) {
	const [declaring, using] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/tabs.tsrx', source: definitionSource, importSource: './tabs.tsrx' },
		{ filename: 'src/tabs-ui.tsrx', source: widget },
	]);
	return { declaring: declaring!, using: using! };
}

test('the importing file roots a definition its own file never uses', async () => {
	const { declaring, using } = await compile(definition);

	expect(declaring.moduleGraphInterface.sharedDefinitions?.[0]).toMatchObject({
		exportName: 'tabs',
		unusedInDeclaringModule: true,
	});
	expect([...widgetRootComponents(using as never)]).toEqual([
		['shared:src/tabs.tsrx#tabs', 'Tabs'],
	]);
});

test('a definition its own file uses stays rooted there', async () => {
	const { declaring, using } = await compile(`${definition}
export function Own() @{
	<b>{tabs.open}</b>
}
`);

	expect(declaring.moduleGraphInterface.sharedDefinitions?.[0]?.unusedInDeclaringModule).toBeUndefined();
	expect([...widgetRootComponents(using as never)]).toEqual([]);
});
