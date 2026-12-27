import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import ConsistentReads from './consistent-reads-page.tsui';
import PropUses from './prop-uses-page.tsui';

afterEach(cleanup);

const text = (selector: string) => document.querySelector(selector)?.textContent ?? null;
const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

async function everyPositionFollowsTheWrite() {
	expect([text('[data-named]'), text('[data-namespace]'), text('[data-local]')]).toEqual([
		'Ada Lovelace',
		'Ada Lovelace',
		'AL',
	]);
	press('[data-rename]');
	await expect
		.poll(() => [
			text('[data-named]'),
			document.querySelector('[data-named]')?.getAttribute('title'),
			text('[data-namespace]'),
			text('[data-local]'),
		])
		.toEqual(['Bo Lovelace', 'Bo Lovelace', 'Bo Lovelace', 'BL']);

	expect(text('[data-deep]')).toBe('ADA');
	press('[data-deepen]');
	await expect.poll(() => text('[data-deep]')).toBe('CY');

	expect([text('[data-picked]'), text('[data-template-pick]')]).toEqual(['Ada!', 'Ada']);
	press('[data-select]');
	await expect.poll(() => [text('[data-picked]'), text('[data-template-pick]')]).toEqual(['Bo!', 'Bo']);
	press('[data-retitle]');
	await expect.poll(() => [text('[data-picked]'), text('[data-template-pick]')]).toEqual(['Cy!', 'Cy']);

	press('[data-run]');
	await expect.poll(() => text('[data-count]')).toBe('1');
	press('[data-flip]');
	press('[data-run]');
	await expect.poll(() => text('[data-count]')).toBe('0');
}

test('CSR: a read means the same thing in text, attributes, computed() and handlers', async () => {
	await render(ConsistentReads);
	await everyPositionFollowsTheWrite();
});

test('SSR: a read means the same thing in text, attributes, computed() and handlers', async () => {
	await renderSSR(ConsistentReads);
	await everyPositionFollowsTheWrite();
});

const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const texts = (selector: string) => all(selector).map((element) => element.textContent);

async function everyUseKeepsItsOwnProps() {
	await expect
		.poll(() => all('[data-options]').map((element) => element.title))
		.toEqual(['{"hits":0}', '{"hits":0,"label":"a"}']);
	expect(texts('[data-tagged]')).toEqual(['at 50', 'All0', 'x0']);
	expect(texts('[data-plain]')).toEqual(['at 50', 'All0']);
	for (const button of all('[data-step], [data-tagged], [data-plain]')) button.click();
	await expect.poll(() => texts('[data-step]')).toEqual(['2']);
	await expect.poll(() => texts('[data-tagged]')).toEqual(['at 51', 'All1', 'x1']);
	await expect.poll(() => texts('[data-plain]')).toEqual(['at 51', 'All1']);
	all('[data-pick]')[0]!.click();
	await expect.poll(() => text('[data-last]')).toBe('at 51');
	all('[data-pick]')[1]!.click();
	await expect.poll(() => text('[data-last]')).toBe('11');
}

test('CSR: each use of a component keeps its own props in computeds and callbacks', async () => {
	await render(PropUses);
	await everyUseKeepsItsOwnProps();
});

test('SSR: each use of a component keeps its own props in computeds and callbacks', async () => {
	await renderSSR(PropUses);
	await everyUseKeepsItsOwnProps();
});
