import { resolve } from 'node:path';
import { rolldown } from 'rolldown';
import { expect, test } from 'vitest';
import { PROTOCOL_LOCATOR_PATHS_ATTRIBUTE } from '../../serializer/src/protocol-locator-paths.ts';
import {
	PROTOCOL_CONTAINER_END_COMMENT,
	PROTOCOL_CONTAINER_START_COMMENT,
} from '../../serializer/src/protocol-page-markers.ts';
import { marklessServedCensus } from '../src/inline/served-census.ts';
import { servedElementTree, servedLocatorPaths } from '../src/locator-paths.ts';
import { launchBrowser } from '../../../scripts/test-utils/browser.ts';

const served =
	'<main><ul><li>a</li><li>b</li></ul><p>c</p><section><span>d</span></section><svg><linearGradient></linearGradient></svg></main>';

test('the inline census flags a page a script reordered without changing its element count', async () => {
	const paths = servedLocatorPaths(served, [{ index: 6 }, { index: 7 }])!;
	const source = marklessServedCensus
		.toString()
		.replace('__MARKLESS_PAGE_START__', JSON.stringify(PROTOCOL_CONTAINER_START_COMMENT))
		.replace('__MARKLESS_PAGE_END__', JSON.stringify(PROTOCOL_CONTAINER_END_COMMENT));
	const browser = await launchBrowser();
	try {
		const page = await browser.newPage();
		await page.setContent('<!doctype html><body></body>');
		const shifted = await page.evaluate(
			({ source, served, attribute, paths }) => {
				const census = new Function(`return ${source}`)() as (
					root: Element,
					attribute: string,
				) => Element[];
				const run = (change: (root: Element) => void) => {
					const root = document.createElement('div') as Element & {
						__marklessShifted?: number;
					};
					root.innerHTML = served;
					root.setAttribute(attribute, paths);
					change(root);
					const found = census(root, attribute);
					return { shifted: root.__marklessShifted === 1, found: found.length };
				};
				return {
					untouched: run(() => {}),
					moved: run((root) => {
						const main = root.querySelector('main')!;
						main.insertBefore(root.querySelector('section')!, main.firstChild);
					}),
					added: run((root) =>
						root.querySelector('main')!.append(document.createElement('i')),
					),
				};
			},
			{ source, served, attribute: PROTOCOL_LOCATOR_PATHS_ATTRIBUTE, paths },
		);
		expect(shifted.untouched).toEqual({
			shifted: false,
			found: servedElementTree(served).elements.length,
		});
		expect(shifted.moved).toEqual({ shifted: true, found: 0 });
		expect(shifted.added).toEqual({ shifted: true, found: 0 });
	} finally {
		await browser.close();
	}
});

// The repair works on a real page: ranges, parents and detached nodes are the browser's.
let repairSource: Promise<string> | undefined;
const bundledRepair = () =>
	(repairSource ??= rolldown({
		input: resolve(import.meta.dirname, '../src/fns/served-census-repair.ts'),
		logLevel: 'silent',
	})
		.then((bundle) => bundle.generate({ format: 'iife', name: 'repair' }))
		.then(({ output }) => output[0].code));

type RepairCase = {
	readonly html: string;
	readonly locators: ReadonlyArray<{ readonly index: number }>;
	/** Runs in the page before the boot listed it, and again after. */
	readonly early?: string;
	readonly late?: string;
	/** Served indexes to read back, by the id of the element found there. */
	readonly read: ReadonlyArray<number>;
	/** Reads `root` once the repair ran. */
	readonly inspect?: string;
};

async function repaired({ html, locators, early, late, read, inspect }: RepairCase) {
	const paths = servedLocatorPaths(html, locators)!;
	const browser = await launchBrowser();
	try {
		const page = await browser.newPage();
		await page.setContent('<!doctype html><body></body>');
		await page.addScriptTag({ content: await bundledRepair() });
		return await page.evaluate(
			({ html, attribute, paths, early, late, read, inspect }) => {
				const root = document.body as HTMLElement & {
					__marklessServed?: ArrayLike<Element>;
					__marklessCensus?: Array<Element | null>;
					__marklessShifted?: number;
				};
				const reported: string[] = [];
				addEventListener('error', (event) => {
					reported.push(event.message);
					event.preventDefault();
				});
				root.innerHTML = html;
				root.setAttribute(attribute, paths);
				const change = (code: string | undefined) =>
					code && new Function('root', code)(root);
				change(early);
				root.__marklessServed = root.querySelectorAll('*');
				root.__marklessCensus = [root, ...(root.__marklessServed as unknown as Element[])];
				root.__marklessShifted = early ? 1 : 2;
				change(late);
				(
					globalThis as unknown as {
						repair: { marklessRepairCensus(root: Element): void };
					}
				).repair.marklessRepairCensus(root);
				return {
					found: read.map((index) => root.__marklessCensus![index]?.id ?? null),
					inspected: inspect ? (new Function('root', inspect)(root) as unknown) : undefined,
					reported,
				};
			},
			{ html, attribute: PROTOCOL_LOCATOR_PATHS_ATTRIBUTE, paths, early, late, read, inspect },
		);
	} finally {
		await browser.close();
	}
}

const LIST =
	'<div><p id="above">above</p><div></div><section id="section"><span id="span">seen</span></section></div>';

test.each([
	[
		'moved before its siblings while a node was added in front',
		'list.prepend(root.querySelector("section"));list.prepend(document.createElement("i"));',
	],
	['moved before its siblings', 'list.prepend(root.querySelector("section"));'],
])('an element a script %s before the boot is found', async (_name, change) => {
	const { found } = await repaired({
		html: LIST,
		locators: [{ index: 2 }, { index: 5 }],
		early: `const list = root.firstChild;${change}`,
		read: [2, 4, 5],
	});
	expect(found).toEqual(['above', 'section', 'span']);
});

test('an element a script moved to another parent before the boot is found, its old siblings in place', async () => {
	const { found } = await repaired({
		html: '<main><section><p id="before">before</p><div id="dialog"><h2 id="title">title</h2><button id="press">press</button></div><button id="after">after</button></section></main>',
		locators: [{ index: 3 }, { index: 5 }, { index: 6 }, { index: 7 }],
		early: 'const dialog = root.querySelector("#dialog");root.prepend(document.createElement("i"));root.append(document.createElement("div"), dialog);',
		read: [3, 4, 5, 6, 7],
	});
	expect(found).toEqual(['before', 'dialog', 'title', 'press', 'after']);
});

test('two places that explain the page equally well are no place: the element is lost, not guessed', async () => {
	const { found } = await repaired({
		html: '<section><p id="own">own</p></section>',
		locators: [{ index: 2 }],
		early: 'root.firstChild.prepend(Object.assign(document.createElement("p"), { id: "outside" }));',
		read: [1, 2],
	});
	expect(found[1]).toBeNull();
});

test('a parent changed after the boot still counts the children it was served with', async () => {
	const { inspected, reported } = await repaired({
		html: '<ul id="list"><li id="a">a</li><li id="b">b</li><li id="c">c</li></ul>',
		locators: [{ index: 1 }],
		late: 'const [a, b] = root.querySelectorAll("li");b.before(document.createElement("li"));a.remove();',
		read: [1],
		inspect: 'const list = root.querySelector("ul");return [list.__marklessNodes(true), list.__marklessNodes()].map((nodes) => [...nodes].map((node) => node.id));',
	});
	expect(inspected).toEqual([
		['a', 'b', 'c'],
		['b', 'c'],
	]);
	expect(reported).toEqual([]);
});

test('a wrapper put around served nodes stands for them', async () => {
	const { inspected } = await repaired({
		html: '<label id="label"><b id="b">b</b><input id="input"></label>',
		locators: [{ index: 3 }],
		late: 'const input = root.querySelector("input");const wrapper = document.createElement("div");input.replaceWith(wrapper);wrapper.append(document.createElement("i"), input);',
		read: [1],
		inspect: 'return [...root.querySelector("label").__marklessNodes(true)].map((node) => node.id);',
	});
	expect(inspected).toEqual(['b', 'input']);
});

test('a part with a handler that was taken out is reported once, by its own tag and attributes', async () => {
	const { reported } = await repaired({
		html: '<main><section id="cart" class="open"><button m:on="click:0">add</button></section><p>rest</p></main>',
		locators: [{ index: 3 }],
		late: 'root.querySelector("section").remove();',
		read: [1],
	});
	expect(reported).toEqual([
		expect.stringContaining(
			'Code outside Markless took <section id="cart" class="open"> out of the page before the page woke.',
		),
	]);
});
