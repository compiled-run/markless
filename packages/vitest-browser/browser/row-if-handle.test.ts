import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Late from './row-if-handle/late.tsui';
import Nested from './row-if-handle/nested.tsui';
import Served from './row-if-handle/served.tsui';

afterEach(() => cleanup());

const button = (root: ParentNode, name: string) => [...root.querySelectorAll('button')].find((each) => each.textContent === name);

const draw = { CSR: { served: () => render(Served), late: () => render(Late), nested: () => render(Nested) }, SSR: { served: () => renderSSR(Served), late: () => renderSSR(Late), nested: () => renderSSR(Nested) } };

for (const mode of ['CSR', 'SSR'] as const)
	for (const name of ['served', 'late', 'nested'] as const)
		test(`${mode} ${name}: a button in a row's component reads that component's own element`, async () => {
			const { container } = await draw[mode][name]();
			button(container, 'Add')!.click();
			for (const id of name === 'served' ? ['b', 'c', 'a'] : ['b', 'a']) {
				await expect.poll(() => button(container, `More ${id}`)).toBeTruthy();
				button(container, `More ${id}`)!.click();
				await expect.poll(() => [...container.querySelectorAll('[title=read]')].map((each) => each.textContent)).toContain(id);
			}
		});
