import { expect, test } from 'vitest';
import { transformTsrxModule } from '../src/transform.ts';

const INSTALL = 'installMarklessSharedPlane();';
const STORE = `
import { shared, state } from '@markless/core';

export const cart = shared(() => {
	const items = state({ count: 0 });
	return items;
});

export function Count() @{
	<button onClick={() => cart.count++}>{cart.count}</button>
}
`;
const PAGE = `
import { Count } from './store.tsui';

export default function Page() @{
	<main><Count /></main>
}
`;

const PLAIN = `
export function Count() @{
	<button>{'0'}</button>
}
`;
const OUTER = `
import Page from './page.tsui';

export default function Outer() @{
	<div><Page /></div>
}
`;

type Module = Awaited<ReturnType<typeof transformTsrxModule>>;
const transform = (name: string, source: string, children: Record<string, Module>, directCsr: boolean) =>
	transformTsrxModule({
		filename: `/workspace/app/src/${name}.tsui`,
		source,
		environment: 'client',
		directCsr,
		importedModuleInterfaces: Object.fromEntries(
			Object.entries(children).map(([path, child]) => [path, child.moduleGraphInterface]),
		),
	});

async function modules(store: string, directCsr: boolean) {
	const child = await transform('store', store, {}, directCsr);
	const page = await transform('page', PAGE, { './store.tsui': child }, directCsr);
	const outer = await transform('outer', OUTER, { './page.tsui': page }, directCsr);
	return { child, page, outer };
}
const installsOnResume = (module: Module) =>
	module.virtualModules.some((virtual) => virtual.source.includes(INSTALL));

test('a page drawn in the browser installs the shared() code itself, before the child that defines the value loads', async () => {
	const { child, page, outer } = await modules(STORE, true);

	expect(child.code).toContain(INSTALL);
	expect(page.code).toContain(INSTALL);
	expect(outer.code).toContain(INSTALL);
});

test('a served page that only renders the child installs the shared() code to resume, not in its own module', async () => {
	const { child, page, outer } = await modules(STORE, false);

	expect(child.code).toContain(INSTALL);
	expect(page.code).not.toContain(INSTALL);
	expect(outer.code).not.toContain(INSTALL);
	expect(installsOnResume(page)).toBe(true);
	expect(installsOnResume(outer)).toBe(true);
});

test('a page drawn in the browser whose children have no shared() value does not load the code', async () => {
	const { page, outer } = await modules(PLAIN, true);

	for (const module of [page, outer]) {
		expect(module.code).not.toContain(INSTALL);
		expect(installsOnResume(module)).toBe(false);
	}
});
