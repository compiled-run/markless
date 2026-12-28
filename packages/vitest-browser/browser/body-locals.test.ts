import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Panel from './body-locals/arms.tsui';
import People from './body-locals/rows.tsui';
import FilledBeforeAPress from './body-locals/filled-before-a-press.tsui';
import FilledInABranch from './body-locals/filled-in-a-branch.tsui';
import TakenApart from './body-locals/taken-apart.tsui';
import WorkedOut from './body-locals/worked-out.tsui';

afterEach(() => cleanup());

const words = (root: ParentNode) => [...root.querySelectorAll('b')].map((b) => b.textContent).join(' ');
const press = (root: ParentNode, name: string) =>
	root.querySelector<HTMLElement>(`[data-${name}]`)!.click();

async function rowsReadTheirLocals(root: ParentNode) {
	const rows = () =>
		[...root.querySelectorAll('li')].map((li) => `${li.title} ${li.className}: ${words(li)}`);
	await expect
		.poll(rows)
		.toEqual(['no on: Ann! no false M 1 yes shut', 'yes on: Bo! yes true L 2 yes open']);
	press(root, 'flip');
	await expect
		.poll(rows)
		.toEqual(['yes on: Ann! yes true M 1 yes open', 'no on: Bo! no false L 2 yes shut']);
	press(root, 'all');
	await expect
		.poll(rows)
		.toEqual(['yes off: Ann! yes true M 1 no open', 'no off: Bo! no false L 2 no shut']);
	press(root, 'say');
	await expect.poll(() => root.querySelector('p')!.textContent).toBe('Ann!yesfalse');
}

async function armsReadTheirLocals(root: ParentNode) {
	const section = () => {
		const shown = root.querySelector('section');
		return shown && `${shown.title}: ${words(shown)}`;
	};
	await expect.poll(section).toBe('shut: false Ann! no 1 n1 one');
	press(root, 'flip');
	await expect.poll(section).toBe('open: true Ann! yes 1 n1 one open');
	press(root, 'more');
	await expect.poll(section).toBe('open: true Ann! yes 1 n2 many open');
	press(root, 'toggle');
	await expect.poll(section).toBe(null);
	press(root, 'flip');
	press(root, 'toggle');
	await expect.poll(section).toBe('shut: false Ann! no 1 n2 many');
}

test('CSR: a row reads every kind of local its body declares', async () => {
	await rowsReadTheirLocals((await render(People)).container);
});

test('SSR: a row reads every kind of local its body declares', async () => {
	await rowsReadTheirLocals((await renderSSR(People)).container);
});

test('CSR: an arm reads every kind of local its body declares', async () => {
	await armsReadTheirLocals((await render(Panel)).container);
});

test('SSR: an arm reads every kind of local its body declares', async () => {
	await armsReadTheirLocals((await renderSSR(Panel)).container);
});

async function variablesTakenApart(root: ParentNode) {
	const button = root.querySelector('button')!;
	expect(words(root)).toBe('11 3 Oslo 3 9 7 8 10 41 hi yes 3 4 5');
	expect(root.querySelector('[title]')!.getAttribute('title')).toBe('Oslo');
	expect(button.textContent).toBe('6');
	button.click();
	await expect.poll(() => button.textContent).toBe('7');
}

test('CSR: a page shows variables taken out of a list or an object, and a let nothing changes', async () => {
	await variablesTakenApart((await render(TakenApart)).container);
});

test('SSR: a page shows variables taken out of a list or an object, and a let nothing changes', async () => {
	await variablesTakenApart((await renderSSR(TakenApart)).container);
});

async function valuesTheBodyWorksOut(root: ParentNode) {
	const shown = 'long 10 1 3 3 6,8,12 3,4,6 10 7 big 11';
	expect(words(root)).toBe(shown);
	expect(root.querySelector('[title]')!.getAttribute('title')).toBe('long');
	press(root, 'count');
	await expect.poll(() => root.querySelector('[data-count]')!.textContent).toBe('11');
	press(root, 'add');
	await expect.poll(() => words(root)).toBe(`${shown} 12`);
}

test('CSR: a page shows variables its body goes on to change', async () => {
	await valuesTheBodyWorksOut((await render(WorkedOut)).container);
});

test('SSR: a page shows variables its body goes on to change', async () => {
	await valuesTheBodyWorksOut((await renderSSR(WorkedOut)).container);
});

async function filledValuesAfterAPress(root: ParentNode) {
	const text = (name: string) => root.querySelector(`[data-${name}]`)?.textContent;
	press(root, 'name');
	await expect.poll(() => text('seen')).toBe('1 3,4,6,1 1,3,4,6');
	press(root, 'inline');
	await expect.poll(() => text('seen')).toBe('8 7 4');
	press(root, 'open');
	await expect.poll(() => text('late')).toBe('4');
	expect(root.querySelector('[data-late]')!.getAttribute('title')).toBe('3,4,6,1');
	press(root, 'arm');
	await expect.poll(() => text('seen')).toBe('3,4,6,1');
	press(root, 'extra');
	press(root, 'open');
	await expect.poll(() => text('closed')).toBe('3,4,6,2');
	press(root, 'name');
	await expect.poll(() => text('seen')).toBe('1 3,4,6,2 2,3,4,6');
}

test('CSR: a handler and a branch that appears later see a list the body filled', async () => {
	await filledValuesAfterAPress((await render(FilledBeforeAPress)).container);
});

test('SSR: a handler and a branch that appears later see a list the body filled', async () => {
	await filledValuesAfterAPress((await renderSSR(FilledBeforeAPress)).container);
});

async function valuesFilledInABranchOrRow(root: ParentNode) {
	const text = (name: string) => root.querySelector(`[data-${name}]`)?.textContent;
	const rows = () => [...root.querySelectorAll('li')].map((row) => `${row.className}:${row.textContent}`);
	expect(text('shown')).toBe('5');
	expect(text('step-text')).toBe('first');
	expect(rows()).toEqual(['one:1', 'more:2,20']);
	press(root, 'open');
	await expect.poll(() => text('shown')).toBe('4,6,8');
	expect(root.querySelector('[data-shown]')!.getAttribute('title')).toBe('long');
	press(root, 'read');
	await expect.poll(() => text('seen')).toBe('4,6,8');
	press(root, 'add');
	await expect.poll(rows).toEqual(['one:1', 'more:2,20', 'more:3,30']);
	root.querySelectorAll('li')[2]!.click();
	await expect.poll(() => text('seen')).toBe('3+30');
	press(root, 'step');
	await expect.poll(() => text('step-text')).toBe('2');
	press(root, 'step');
	await expect.poll(() => text('step-text')).toBe('3');
	press(root, 'open');
	await expect.poll(() => text('shown')).toBe('5');
}

test('CSR: a list or let that a branch or row fills shows its final value', async () => {
	await valuesFilledInABranchOrRow((await render(FilledInABranch)).container);
});

test('SSR: a list or let that a branch or row fills shows its final value', async () => {
	await valuesFilledInABranchOrRow((await renderSSR(FilledInABranch)).container);
});
