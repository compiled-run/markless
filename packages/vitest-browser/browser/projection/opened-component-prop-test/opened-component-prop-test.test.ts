import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import ListedPage from './listed-page.tsui';
import Page from './page.tsui';

// A component reads the constants its own caller passes, not those another use in its file passes, each time it works out a value.
const escaped: string[] = [];
const onError = (event: ErrorEvent) => void escaped.push(String(event.error ?? event.message));
const onRejection = (event: PromiseRejectionEvent) => void escaped.push(String(event.reason));

beforeEach(() => {
	escaped.length = 0;
	window.addEventListener('error', onError);
	window.addEventListener('unhandledrejection', onRejection);
});
afterEach(() => {
	window.removeEventListener('error', onError);
	window.removeEventListener('unhandledrejection', onRejection);
	cleanup();
});

function reader(container: ParentNode) {
	const count = () => {
		const found = container.querySelector('[data-count]');
		return found && `${found.textContent} ${found.className}`;
	};
	const press = (name: string) => container.querySelector<HTMLElement>(`[data-${name}]`)!.click();
	return { count, press };
}

async function expectClassToFollow(container: ParentNode) {
	const { count, press } = reader(container);
	for (let time = 0; time < 2; time++) {
		press('open');
		await expect.poll(count).toBe('2 full');
		press('drop');
		await expect.poll(count).toBe('1 full');
		press('drop');
		await expect.poll(count).toBe('0 bare');
		press('open');
		await expect.poll(count).toBeNull();
	}
	expect(escaped).toEqual([]);
}

test('CSR: an attribute that reads a constant prop and a changing value follows the value', async () => {
	await expectClassToFollow((await render(Page)).container as HTMLElement);
});

test('SSR resume: an attribute that reads a constant prop and a changing value follows the value', async () => {
	await expectClassToFollow((await renderSSR(Page)).container);
});

async function expectListedToFollow(container: ParentNode) {
	const { count, press } = reader(container);
	await expect.poll(count).toBe('2 full');
	press('drop');
	await expect.poll(count).toBe('1 full');
	press('drop');
	await expect.poll(count).toBe('0 bare');
	expect(escaped).toEqual([]);
}

test('CSR: a component exported in a list reads the constants its caller passes', async () => {
	await expectListedToFollow((await render(ListedPage)).container as HTMLElement);
});

test('SSR resume: a component exported in a list reads the constants its caller passes', async () => {
	await expectListedToFollow((await renderSSR(ListedPage)).container);
});
