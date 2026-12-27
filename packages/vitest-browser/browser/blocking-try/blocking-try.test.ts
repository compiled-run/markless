import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { answer, asked, fail, isWaiting, reset } from './answers.ts';
import Page from './page.tsui';

// A @try without @pending has nothing to show while it loads, so the one around it keeps its @pending until then.

let errors: string[] = [];
const onError = (event: ErrorEvent) => errors.push(event.message);
const onRejection = (event: PromiseRejectionEvent) => errors.push(String(event.reason));

beforeEach(() => {
	reset();
	errors = [];
	addEventListener('error', onError);
	addEventListener('unhandledrejection', onRejection);
});
afterEach(async () => {
	removeEventListener('error', onError);
	removeEventListener('unhandledrejection', onRejection);
	await cleanup();
	expect(errors).toEqual([]);
});

const text = (selector: string) => document.querySelector(selector)?.textContent;
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();
const loading = (name: string) => expect.poll(() => isWaiting(name)).toBe(true);
const shown = () => ({ wait: text('[data-wait]'), team: text('h2') });

const pages = [
	['CSR', () => render(Page)],
	['SSR', () => renderSSR(Page)],
] as const;

for (const [name, open] of pages) {
	test(`${name}: the outer @pending stays until the block inside has its answer, and the page stays live`, async () => {
		await open();
		press('[data-inline]');
		await loading('team 1');
		answer('team 1', 'Reds');
		await loading('members 1');
		press('[data-press]');
		await expect.poll(() => text('[data-press]')).toBe('Pressed 1');
		expect(shown()).toEqual({ wait: 'Loading', team: undefined });

		const together: Array<string | undefined> = [];
		const watcher = new MutationObserver(() => {
			if (text('h2')) together.push(text('[data-members]'));
		});
		watcher.observe(document.body, { subtree: true, childList: true, characterData: true });
		answer('members 1', 'Ann and Bo');
		await expect.poll(() => text('[data-members]')).toBe('Ann and Bo');
		watcher.disconnect();
		expect(new Set(together)).toEqual(new Set(['Ann and Bo']));
		expect(shown()).toEqual({ wait: undefined, team: 'Reds' });
		expect(asked).toEqual(['team 1', 'members 1']);
	});

	test(`${name}: a block in a child component is waited for, and the child works after`, async () => {
		await open();
		press('[data-child]');
		await loading('team 1');
		answer('team 1', 'Reds');
		await loading('crew of Reds');
		expect(shown()).toEqual({ wait: 'Loading', team: undefined });
		answer('crew of Reds', 'Cy');
		await expect.poll(() => text('[data-crew]')).toBe('Cy');
		expect(text('[data-cheer]')).toBe('Cheer 1');
		press('[data-cheer]');
		await expect.poll(() => text('[data-cheer]')).toBe('Cheer 2');
		expect(asked).toEqual(['team 1', 'crew of Reds']);
	});
}

test('a block inside that fails shows its own @catch in the content around it', async () => {
	await render(Page);
	press('[data-inline]');
	await loading('team 1');
	answer('team 1', 'Reds');
	await loading('members 1');
	fail('members 1', 'no members');
	await expect.poll(() => text('[data-members-failed]')).toBe('no members');
	expect(shown()).toEqual({ wait: undefined, team: 'Reds' });
});

test('a block inside with its own @pending is not waited for', async () => {
	await render(Page);
	press('[data-patient]');
	await loading('team 1');
	answer('team 1', 'Reds');
	await expect.poll(() => text('[data-members-wait]')).toBe('Members on their way');
	expect(shown()).toEqual({ wait: undefined, team: 'Reds' });
	await loading('members 1');
	answer('members 1', 'Ann and Bo');
	await expect.poll(() => text('[data-members]')).toBe('Ann and Bo');
});

test('a new input while the block inside loads shows only the new answers', async () => {
	await render(Page);
	press('[data-inline]');
	await loading('team 1');
	answer('team 1', 'Reds');
	await loading('members 1');
	press('[data-next]');
	await loading('team 2');
	answer('members 1', 'Ann and Bo');
	await loading('members 2');
	expect(shown()).toEqual({ wait: 'Loading', team: undefined });
	answer('team 2', 'Blues');
	answer('members 2', 'Di');
	await expect.poll(() => text('[data-members]')).toBe('Di');
	expect(shown()).toEqual({ wait: undefined, team: 'Blues' });
});

test('a panel closed while the block inside loads stays closed, and opens again with new content', async () => {
	await render(Page);
	press('[data-child]');
	await loading('team 1');
	answer('team 1', 'Reds');
	await loading('crew of Reds');
	press('[data-child]');
	await expect.poll(() => text('[data-panel]')).toBeUndefined();
	answer('crew of Reds', 'late');
	reset();
	press('[data-child]');
	await loading('team 1');
	expect(shown()).toEqual({ wait: 'Loading', team: undefined });
	answer('team 1', 'Greens');
	await loading('crew of Greens');
	expect(shown()).toEqual({ wait: 'Loading', team: undefined });
	answer('crew of Greens', 'Ed');
	await expect.poll(() => text('[data-crew]')).toBe('Ed');
	expect(text('h2')).toBe('Greens');
});
