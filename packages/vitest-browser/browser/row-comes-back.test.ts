import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Groups from './row-comes-back/groups.tsui';
import List from './row-comes-back/list.tsui';
import Phases from './row-comes-back/phases.tsui';
import PlainRows from './row-comes-back/plain-rows.tsui';
import Rows from './row-comes-back/rows.tsui';

afterEach(() => cleanup());

const draws = {
	'CSR one list': () => render(List),
	'SSR one list': () => renderSSR(List),
	'CSR rows': () => render(Rows),
	'SSR rows': () => renderSSR(Rows),
	'CSR plain rows, one sign': () => render(PlainRows),
	'SSR plain rows, one sign': () => renderSSR(PlainRows),
	'CSR groups': () => render(Groups),
	'SSR groups': () => renderSSR(Groups),
	'CSR phases': () => render(Phases),
	'SSR phases': () => renderSSR(Phases),
};

for (const [name, draw] of Object.entries(draws))
	test(`${name}: a row drawn again shows what its child components work out from their props`, async () => {
		const { container } = await draw();
		const signs = () => [...container.querySelectorAll('svg')].map((sign) => `${sign.dataset.row} ${sign.getAttribute('aria-label')} ${sign.querySelector('path')!.getAttribute('d')}`);
		const each = /one (list|sign)$/.test(name) ? 1 : 3;
		const open = ['a', 'b'].flatMap((id) => Array(each).fill(`${id} row open! M1 1`));
		const done = Array(each).fill('c row done! M2 2');
		await expect.poll(signs).toEqual(open);
		for (let round = 0; round < 3; round++) {
			container.querySelector('button')!.click();
			await expect.poll(signs).toEqual(done);
			container.querySelector('button')!.click();
			await expect.poll(signs).toEqual(open);
		}
	});
