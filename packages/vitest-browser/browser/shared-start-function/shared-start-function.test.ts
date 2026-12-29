import { expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import CrowdPage from './crowd-page.tsui';

const shown = (page: HTMLElement) => [
	page.querySelector('[data-folk]')?.textContent,
	page.querySelector('[data-names]')?.textContent,
	page.querySelectorAll('li').length,
];

test.each([
	['server-rendered', () => renderSSR(CrowdPage)],
	['client-rendered', () => render(CrowdPage)],
] as const)('a shared() start value made by a function is shown, changes, and is each page’s own (%s)', async (_mode, mount) => {
	const first = (await mount()).container as HTMLElement;
	expect(shown(first)).toEqual(['1,2', '0:ada,1:bo', 2]);
	first.querySelector('button')!.click();
	await expect.poll(() => shown(first)).toEqual(['1,2,9', 'changed,1:bo', 3]);
	await cleanup();

	const second = (await mount()).container as HTMLElement;
	expect(shown(second)).toEqual(['1,2', '0:ada,1:bo', 2]);
});
