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
import { Count } from './store.tsrx';

export default function Page() @{
	<main><Count /></main>
}
`;

test('the client module that knows a shared() definition installs its code, and a page that only renders it installs it to resume', async () => {
	const store = await transformTsrxModule({ filename: '/workspace/app/src/store.tsrx', source: STORE, environment: 'client' });
	const page = await transformTsrxModule({
		filename: '/workspace/app/src/page.tsrx',
		source: PAGE,
		environment: 'client',
		importedModuleInterfaces: { './store.tsrx': store.moduleGraphInterface },
	});

	expect(store.code).toContain(INSTALL);
	expect(page.code).not.toContain(INSTALL);
	expect(page.virtualModules.some((module) => module.source.includes(INSTALL))).toBe(true);
});
