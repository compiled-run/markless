import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const store = (name: string, body: string) => `import { element, shared, state } from '@markless/core';
export const ${name} = shared(() => { ${body} });
`;

async function pageHandler(body: string, page: string) {
	const compile = (file: string, source: string, importedModuleInterfaces = {}) =>
		compileTsrxModule({
			id: `/app/${file}`,
			moduleId: `/app/${file}`,
			filename: `/app/${file}`,
			source,
			symbols: [],
			importedModuleInterfaces,
		});
	const box = await compile('box.tsrx', store('box', body));
	const jar = await compile('jar.tsrx', store('jar', body));
	const compiled = await compile('page.tsrx', page, {
		'./box.tsrx': box.moduleGraphInterface,
		'./jar.tsrx': jar.moduleGraphInterface,
	});
	expect(
		collectTsrxModuleDiagnostics(compiled).filter((diagnostic) => diagnostic.severity === 'error'),
	).toEqual([]);
	return compiled.symbolModules.modules.find((module) => module.kind === 'event-handler')!.source;
}

const changed = (source: string) =>
	[...source.matchAll(/context\.graph\.(?:write|update)\(\{ graphNodeId: "([^"]+)"/g)].map(([, id]) => id);

const page = (press: string, own = '') => `import { state } from '@markless/core';
import { box } from './box.tsrx';
import { jar } from './jar.tsrx';
export default function Page() @{
	${own}
	const a = box();
	const b = jar();
	<main><b>{a.count}</b><i>{b.count}</i><button onClick={() => { ${press} }}>go</button></main>
}
`;

const COUNTER = 'let count = state(1); return { count, add() { count = count + 1; } };';

test('two stores whose state has the same name each change their own in one handler', async () => {
	const source = await pageHandler(COUNTER, page('a.add(); b.add();'));
	expect(changed(source)).toEqual([
		'shared:/app/box.tsrx#box/state:count',
		'shared:/app/jar.tsrx#jar/state:count',
	]);
	expect(source).not.toContain('count$');
});

test("a handler's own state keeps its name beside a store's state of the same name", async () => {
	const source = await pageHandler(
		COUNTER,
		page('count = count + 5; a.add();', 'let count = state(40);'),
	);
	expect(changed(source)).toEqual(['state:count', 'shared:/app/box.tsrx#box/state:count']);
	expect(source).not.toContain('count$');
});

test('two stores whose element handles have the same name each reach their own element', async () => {
	const source = await pageHandler(
		'const node = element<HTMLElement | undefined>(); let count = state(0); return { node, count, go() { node?.focus(); count = node?.childElementCount ?? 0; } };',
		page('a.go(); b.go();').replace('<b>', '<b ref={a.node}>').replace('<i>', '<i ref={b.node}>'),
	);
	for (const file of ['box', 'jar'])
		expect(source).toContain(`getElementHandle("shared:/app/${file}.tsrx#${file}/element:node")?.focus()`);
	expect(source).not.toContain('node$');
});

test('a store kept in a local named like its own state keeps its callback and its state', async () => {
	const family = await compileTsrxModule({
		filename: 'src/box.tsrx',
		symbols: [],
		source: `import { shared, state } from '@markless/core';
export const boxState = shared(() => {
	const box = state({ checked: false });
	return {
		...box,
		onChange: undefined as ((next: boolean) => void) | undefined,
		toggle() { box.checked = !box.checked; box.onChange?.(box.checked); },
	};
}, { scope: 'subtree' });
export function BoxRoot({ onChange, children }) @{
	const box = boxState();
	box.onChange = onChange;
	<div>{children}</div>
}
export function BoxTrigger() @{
	const box = boxState();
	<button onClick={() => box.toggle()}>{box.checked ? 'on' : 'off'}</button>
}`,
	});
	const source = family.symbolModules.modules.find((module) => module.kind === 'event-handler')!.source;
	expect(source).toContain('marklessInvokeCallbackSlot');
	expect(source).not.toContain('box$');
});

const oneFile = async (page: string) => {
	const compiled = await compileTsrxModule({
		filename: 'src/page.tsrx',
		symbols: [],
		source: `import { shared, state } from '@markless/core';
export const cartStore = shared(() => { let count = state(1); return { count, add() { count = count + 1; } }; });
export const menuState = shared(() => {
	const menu = state({ open: true });
	return {
		...menu,
		onChange: undefined as ((next: boolean) => void) | undefined,
		close() { menu.open = false; menu.onChange?.(menu.open); },
	};
}, { scope: 'subtree' });
export function MenuRoot({ onChange, children }: any) @{
	const root = menuState();
	root.onChange = onChange;
	<div>{children}</div>
}
${page}`,
	});
	expect(
		collectTsrxModuleDiagnostics(compiled).filter((diagnostic) => diagnostic.severity === 'error'),
	).toEqual([]);
	return compiled.symbolModules.modules.find((module) => module.kind === 'event-handler')!.source;
};

test('a local that only calls its store leaves its name to the state of another store', async () => {
	const source = await oneFile(`export function MenuClose() @{
	const menu = cartStore();
	const m = menuState();
	<button onClick={() => { menu.add(); m.close(); }}>{menu.count}{m.open ? 'open' : 'closed'}</button>
}`);
	expect(source).toContain('marklessInvokeCallbackSlot');
	expect(source).not.toMatch(/\bmenu\b[.$]/);
	expect(changed(source)).toEqual([
		'shared:src/page.tsrx#cartStore/state:count',
		'shared:src/page.tsrx#menuState/state:menu',
	]);
});

test("a store's callback is still called where its state's name is taken by the handler's own state", async () => {
	const source = await oneFile(`export function MenuClose() @{
	let menu = state(1);
	const m = menuState();
	<button onClick={() => { menu = menu + 1; m.close(); }}>{menu}{m.open ? 'open' : 'closed'}</button>
}`);
	expect(source).toContain('marklessInvokeCallbackSlot');
	expect(source).not.toMatch(/\bmenu\b[.$]/);
	expect(changed(source)).toEqual(['state:menu', 'shared:src/page.tsrx#menuState/state:menu']);
});
