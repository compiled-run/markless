import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import DeepPage from './attach-reads-props/deep-page.tsui';
import Page from './attach-reads-props/page.tsui';

afterEach(() => cleanup());

async function opens(container: ParentNode) {
	[...container.querySelectorAll('button')].find((button) => button.textContent === 'Open')!.click();
	await expect.poll(() => container.querySelector('output')?.textContent).toBe('true:one');
}

test('CSR: attach on an element shown by a press reads the props that press changed', async () => opens((await render(Page)).container));
test('SSR: attach on an element shown by a press reads the props that press changed', async () => opens((await renderSSR(Page)).container));
test('CSR: attach reads changed props two components down', async () => opens((await render(DeepPage)).container));
test('SSR: attach reads changed props two components down', async () => opens((await renderSSR(DeepPage)).container));
