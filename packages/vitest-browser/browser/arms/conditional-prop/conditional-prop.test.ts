import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import ConditionalPropPage from './page.tsui';

// A child prop written as an inline conditional follows its condition, before and after the page resumes.
let pageErrors: string[] = [];
const onError = (event: ErrorEvent) => pageErrors.push(String(event.error ?? event.message));
const onRejection = (event: PromiseRejectionEvent) => pageErrors.push(String(event.reason));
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

type Value = string | null;
type Sources = { readonly own: Value; readonly v: Value; readonly item: Value };

const SHAPES = {
	ternary: (c: Value) => (c ? 'primary' : 'outline'),
	'ternary-expr': (c: Value) => (c ? `btn-${c}` : 'btn-outline'),
	nullish: (c: Value) => c ?? 'outline',
	and: (c: Value) => c && 'primary',
	template: (c: Value) => `btn-${c}`,
} as const;

function expected({ own, v, item }: Sources): Record<string, string | null> {
	const conditions: Record<string, Value> = {
		const: 'primary',
		state: own,
		computed: own === null ? 'primary' : null,
		prop: v,
		field: item,
	};
	const cases: Record<string, string | null> = {};
	for (const place of ['plain', 'if', 'for'])
		for (const [source, condition] of Object.entries(conditions))
			for (const [shape, kind] of Object.entries(SHAPES))
				// The other ternaries with expression arms are build errors at the prop (compiler test row-edge-inline-prop).
				if (
					shape !== 'ternary-expr' ||
					source === 'const' ||
					(place === 'if' && (source === 'prop' || source === 'field'))
				)
					cases[`${place}/${source}/${shape}`] = kind(condition) || null;
	return cases;
}

function shown(): Record<string, string | null> {
	const cases: Record<string, string | null> = {};
	for (const chip of document.querySelectorAll('[data-case]'))
		cases[chip.getAttribute('data-case')!] = chip.getAttribute('data-kind');
	return cases;
}

// Only the cases that differ, so a failure names them.
function wrong(sources: Sources): Record<string, string> {
	const want = expected(sources);
	const have = shown();
	const cases: Record<string, string> = {};
	for (const name of new Set([...Object.keys(want), ...Object.keys(have)]))
		if (want[name] !== have[name]) cases[name] = `${have[name]} (want ${want[name]})`;
	return cases;
}

function click(selector: string) {
	document.querySelector<HTMLElement>(selector)!.click();
}

async function conditionalPropsFollow() {
	const start = { own: 'primary', v: 'primary', item: 'primary' };
	expect(wrong(start)).toEqual({});
	click('[data-unrelated]');
	await expect.poll(() => document.querySelector('[data-unrelated]')?.textContent).toBe('1');
	expect(wrong(start)).toEqual({});
	click('[data-own]');
	await expect.poll(() => wrong({ ...start, own: null })).toEqual({});
	click('[data-parent]');
	await expect.poll(() => wrong({ own: null, v: null, item: null })).toEqual({});
	click('[data-own]');
	await expect.poll(() => wrong({ own: 'primary', v: null, item: null })).toEqual({});
	expect(pageErrors).toEqual([]);
}

test('CSR: an inline conditional child prop follows its condition', async () => {
	await render(ConditionalPropPage);
	await conditionalPropsFollow();
});

test('SSR: an inline conditional child prop follows its condition after resume', async () => {
	await renderSSR(ConditionalPropPage);
	await conditionalPropsFollow();
});
