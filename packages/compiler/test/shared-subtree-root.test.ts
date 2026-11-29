import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A subtree shared() widget needs a component that can be its root, and its
// parts in other files can only join a root the definition's own file has.

const definition = `import { shared, state, type Children } from '@markless/core';

export const tabs = shared(() => {
	const value = state({ open: 'a' });
	return { ...value, show(next: string) { value.open = next; } };
}, { scope: 'subtree' });
`;

const parts = `
export function Tab({ name }: { name: string }) @{
	<button onClick={() => tabs.show(name)}>{name}</button>
}

export function Panel() @{
	<section>{tabs.open}</section>
}
`;

function errors(result: Awaited<ReturnType<typeof compileTsrxModule>>) {
	return collectTsrxModuleDiagnostics(result).filter((item) => item.severity === 'error');
}

async function compile(source: string) {
	return compileTsrxModule({ filename: 'src/tabs.tsrx', source, symbols: [] });
}

test('parts with no component that can be their root are refused, naming the wrapper', async () => {
	const result = await compile(`${definition}
export function Tabs({ children }: { children?: Children }) @{
	<div>{children}</div>
}
${parts}`);

	expect(errors(result).map((item) => [item.code, item.message, item.suggestions?.[0]?.message])).toEqual([
		[
			'MARKLESS_SHARED_SUBTREE_ROOT_MISSING',
			'"Tab" and "Panel" share the subtree value "tabs", but none of them wraps the others, so the build cannot tell where one widget ends.',
			'Read "tabs" in the component that wraps them (for example <Tabs>), or give it { scope: \'app\' } if the whole page should share it.',
		],
	]);
});

for (const [name, root] of Object.entries({
	'reads the value and wraps the parts': `export function Tabs({ children }: { children?: Children }) @{
	<div data-open={tabs.open}>{children}</div>
}`,
	'sets the starting value': `export function Tabs({ open, children }: { open: string; children?: Children }) @{
	tabs.open = open;
	<div>{children}</div>
}`,
	'renders the parts itself': `export function Tabs() @{
	<div data-open={tabs.open}><Tab name="a" /><Panel /></div>
}`,
})) {
	test(`a root that ${name} compiles`, async () => {
		expect(errors(await compile(`${definition}${parts}\n${root}\n`))).toEqual([]);
	});
}

const kept = `import { shared, state } from '@markless/core';
export const tabs = shared(() => {
	const value = state({ open: 0 });
	return value;
}, { scope: 'subtree' });
`;

const panelFile = `import { tabs } from './tabs.tsrx';
export function SplitPanel() @{
	<p>open {tabs.open}</p>
}
`;

const tabsFile = `import { tabs } from './tabs.tsrx';
import { SplitPanel } from './split-panel.tsrx';
export function SplitTabs() @{
	<div><button onClick={() => (tabs.open = tabs.open + 1)}>Next</button><SplitPanel /></div>
}
`;

test('a widget whose parts sit in two files around a definition with no component of its own is refused', async () => {
	const results = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/tabs.tsrx', source: kept, importSource: './tabs.tsrx' },
		{ filename: 'src/split-panel.tsrx', source: panelFile, importSource: './split-panel.tsrx' },
		{ filename: 'src/split-tabs.tsrx', source: tabsFile },
	]);

	expect(errors(results[1]!)).toEqual([]);
	expect(errors(results[2]!).map((item) => [item.code, item.message, item.suggestions?.[0]?.message])).toEqual([
		[
			'MARKLESS_SHARED_SUBTREE_SPLIT',
			'"SplitPanel" from "./split-panel.tsrx" starts its own copy of the subtree value "tabs" inside "SplitTabs", so one widget would hold two copies.',
			'Move "SplitPanel" into the file of "SplitTabs", so both are parts of one widget.',
		],
	]);
});

test('the split is refused when a component between the widget and the imported part does not use the value', async () => {
	const throughWrapper = `import { tabs } from './tabs.tsrx';
import { SplitPanel } from './split-panel.tsrx';
function Frame() @{
	<section><SplitPanel /></section>
}
export function SplitTabs() @{
	<div><button onClick={() => (tabs.open = tabs.open + 1)}>Next</button><Frame /></div>
}
`;
	const results = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/tabs.tsrx', source: kept, importSource: './tabs.tsrx' },
		{ filename: 'src/split-panel.tsrx', source: panelFile, importSource: './split-panel.tsrx' },
		{ filename: 'src/split-tabs.tsrx', source: throughWrapper },
	]);
	expect(errors(results[2]!).map((item) => item.code)).toEqual(['MARKLESS_SHARED_SUBTREE_SPLIT']);
});

test('a root that reads props.children counts as wrapping the parts, and as the unmentioning wrapper', async () => {
	const reads = `${definition}
export function Tabs(props: { children?: Children }) @{
	<div data-open={tabs.open}>{props.children}</div>
}
${parts}`;
	expect(errors(await compile(reads))).toEqual([]);
	const silent = `${definition}
export function Tabs(props: { children?: Children }) @{
	<div>{props.children}</div>
}
${parts}`;
	expect(errors(await compile(silent)).map((item) => item.code)).toEqual([
		'MARKLESS_SHARED_SUBTREE_ROOT_MISSING',
	]);
});
