import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import PropExpressions from './prop-expression-page.tsui';

let pageErrors: string[] = [];
const onError = (event: ErrorEvent) => {
	event.preventDefault();
	pageErrors.push(String(event.error ?? event.message));
};
const onRejection = (event: PromiseRejectionEvent) => {
	event.preventDefault();
	pageErrors.push(String(event.reason));
};
beforeEach(() => {
	pageErrors = [];
	window.addEventListener('error', onError);
	window.addEventListener('unhandledrejection', onRejection);
});
afterEach(() => {
	window.removeEventListener('error', onError);
	window.removeEventListener('unhandledrejection', onRejection);
	cleanup();
});

const gauges = () =>
	[...document.querySelectorAll('[data-gauge]')].map((gauge) => [
		gauge.textContent?.replace(/\s+/g, ''),
		gauge.getAttribute('data-mode'),
		gauge.getAttribute('aria-valuenow'),
	]);

const formatted = () => {
	const node = document.querySelector('[data-formatted]')!;
	return [node.textContent, node.getAttribute('data-out')];
};

const switched = () => {
	const node = document.querySelector('[data-switch]')!;
	return [node.getAttribute('data-tone'), node.getAttribute('aria-pressed')];
};

async function propExpressionsFollowTheParent() {
	expect(gauges()).toEqual([
		['H|h|H|2', 'h', '10'],
		['H|||3', 'none', '20'],
	]);
	expect(formatted()).toEqual(['#2', '#1']);
	expect(switched()).toEqual(['light', 'false']);
	document.querySelector<HTMLElement>('[data-flip]')!.click();
	await expect.poll(switched).toEqual(['dark', 'true']);
	await expect.poll(gauges).toEqual([
		['V|v|V|3', 'v', '20'],
		['H|||3', 'none', '20'],
	]);
}

// The formatter prop is an object holding a function, which the served page cannot carry to the browser.
async function formatterFollowsTheParent() {
	await expect.poll(formatted).toEqual(['#3', '#2']);
	expect(pageErrors).toEqual([]);
}

test('CSR: a child expression over its props follows the state the parent passes', async () => {
	await render(PropExpressions);
	await propExpressionsFollowTheParent();
	await formatterFollowsTheParent();
});

test('SSR: a child expression over its props follows the state the parent passes', async () => {
	await renderSSR(PropExpressions);
	await propExpressionsFollowTheParent();
});

// Known defect: after resume the derive reads an object prop the payload dropped, so it throws and the text stays.
test.fails('SSR: a child expression reading into an object prop that holds a function follows the parent', async () => {
	await renderSSR(PropExpressions);
	await propExpressionsFollowTheParent();
	await formatterFollowsTheParent();
});
