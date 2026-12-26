import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findCodeBlocks } from '../../tooling/code-blocks.ts';
import {
	changedSpan,
	labelPieces,
	lineInsert,
	markBox,
	rewroteTogether,
	rewrittenNodes,
	showsText,
	sourceHas,
} from './playground/checklist.ts';
import { bootLive } from './playground/live.ts';

const text = (value: string) => ({ nodeType: 3, nodeValue: value }) as unknown as Node;
const element = (attributes: Record<string, string>) =>
	({ nodeType: 1, getAttribute: (name: string) => attributes[name] ?? null }) as unknown as Node;
const added = (...nodes: Node[]) => nodes as unknown as NodeList;
const none = added();

describe('the steps a <Code> block ticks by itself', () => {
	it('places a "Do it for me" line under the line a step names, and nowhere once the code has it', () => {
		const code = 'shared(\n\t() => {},\n);\n';
		const place = lineInsert(code, 2, "{ scope: 'subtree' },")!;
		const next = code.slice(0, place.at) + place.value + code.slice(place.at);
		expect(next).toBe("shared(\n\t() => {},\n\t{ scope: 'subtree' },\n);\n");
		expect(lineInsert(next, 2, "{ scope: 'subtree' },")).toBeUndefined();
		expect(lineInsert('a\n', 9, 'b')).toEqual({ at: 1, value: '\nb' });
	});

	it('ticks a source step once the code holds the text, spaces ignored', () => {
		expect(sourceHas('onClick={() => shots++}', 'shots += 2')).toBe(false);
		expect(sourceHas('onClick={() => shots+=2}', 'shots += 2')).toBe(true);
		expect(sourceHas('onClick={() => shots  +=\n 2}', 'shots += 2')).toBe(true);
	});

	it('ticks a shows step only for an element whose whole text matches', () => {
		expect(showsText(['Latte for Marcus', 'Add a shot'], 'One more')).toBe(false);
		expect(showsText(['One more and more'], 'One more')).toBe(false);
		expect(showsText(['\n\t One  more \n'], 'One more')).toBe(true);
	});

	it('ticks a rewrites step when one update writes the same text in enough places', () => {
		expect(rewroteTogether(['5'], 2)).toBe(false);
		expect(rewroteTogether(['5', '6'], 2)).toBe(false);
		expect(rewroteTogether(['5', ' 5 '], 2)).toBe(true);
		expect(rewroteTogether(['', ''], 2)).toBe(false);
	});

	it('counts close as done: case, emoji and quote style never matter', () => {
		expect(showsText(['Done'], 'Done 🎉')).toBe(true);
		expect(showsText(['done 🎉'], 'Done 🎉')).toBe(true);
		expect(sourceHas(`let status = state("Queued");`, "state('Queued 📋')")).toBe(true);
		expect(sourceHas(`let status = state('Brewing ⏳');`, "state('Queued 📋')")).toBe(false);
	});

	it('prints backticked label text as code', () => {
		expect(labelPieces('Change `shots++` to `shots += 2`.')).toEqual([
			{ id: 0, text: 'Change ', code: false },
			{ id: 1, text: 'shots++', code: true },
			{ id: 2, text: ' to ', code: false },
			{ id: 3, text: 'shots += 2', code: true },
			{ id: 4, text: '.', code: false },
		]);
	});
});

describe('the update marks', () => {
	it('marks text rewritten in place and changed attributes, not whole new elements', () => {
		const number = text('Extra shots: 10');
		const replaced = text('Total: 4');
		const pressed = element({ 'aria-pressed': 'true' });
		const same = element({ class: 'a' });
		const nodes = rewrittenNodes([
			{ type: 'characterData', target: number, addedNodes: none, removedNodes: none, oldValue: 'Extra shots: 8', attributeName: null },
			{ type: 'characterData', target: number, addedNodes: none, removedNodes: none, oldValue: 'Extra shots: 9', attributeName: null },
			{ type: 'characterData', target: text('x'), addedNodes: none, removedNodes: none, oldValue: 'x', attributeName: null },
			{ type: 'childList', target: element({}), addedNodes: added(replaced, element({}), text('  ')), removedNodes: none, oldValue: null, attributeName: null },
			{ type: 'attributes', target: pressed, addedNodes: none, removedNodes: none, oldValue: 'false', attributeName: 'aria-pressed' },
			{ type: 'attributes', target: same, addedNodes: none, removedNodes: none, oldValue: 'a', attributeName: 'class' },
		]);
		expect(nodes).toEqual([
			{ node: number, span: [13, 15] },
			{ node: replaced },
			{ node: pressed },
		]);
	});

	it('diffs text that replaced text in one write against what it replaced', () => {
		const swapped = text('Extra shots: 5');
		const same = text('Latte');
		const nodes = rewrittenNodes([
			{ type: 'childList', target: element({}), addedNodes: added(swapped), removedNodes: added(text('Extra shots: 4')), oldValue: null, attributeName: null },
			{ type: 'childList', target: element({}), addedNodes: added(same), removedNodes: added(text('Latte')), oldValue: null, attributeName: null },
		]);
		expect(nodes).toEqual([{ node: swapped, span: [13, 14] }]);
	});

	it('narrows a text rewrite to the characters that changed', () => {
		expect(changedSpan('Extra shots: 3', 'Extra shots: 4')).toEqual([13, 14]);
		expect(changedSpan('Count 9', 'Count 10')).toEqual([6, 8]);
		expect(changedSpan('11', '111')).toEqual([0, 3]);
		expect(changedSpan('Age 8', 'Age 28')).toEqual([4, 6]);
		expect(changedSpan('a b c', 'a x c')).toEqual([2, 3]);
	});

	it('places a mark over the rect in the layer, framed results shifted by the frame', () => {
		const rect = { left: 10, top: 20, width: 8, height: 16 };
		expect(markBox(rect, { left: 100, top: 50 }, { left: 90, top: 40 })).toEqual({
			left: 17,
			top: 29,
			width: 14,
			height: 18,
		});
		expect(markBox({ ...rect, width: 0 }, { left: 0, top: 0 }, { left: 0, top: 0 })).toBeUndefined();
	});
});

describe('the What is Markless demo', () => {
	const page = readFileSync(new URL('../../pages/index.mdx', import.meta.url), 'utf8');
	const [first] = findCodeBlocks(page, 'index.mdx');

	it('gives each step one thing the page can check', () => {
		const list = /steps=\{(\[.*\])\}/.exec(first!.attributes)![1];
		const steps = new Function(`return ${list}`)() as Array<Record<string, unknown>>;
		expect(steps.map(({ label: _label, ...check }) => Object.keys(check))).toEqual([['shows'], ['source']]);
	});

	it('starts from code each step can be checked against', () => {
		const breakfast = first!.files[0]!.code;
		expect(breakfast).toContain('Another egg');
		expect(sourceHas(breakfast, 'state(true)')).toBe(false);
		expect(sourceHas(breakfast.replace('state(false)', 'state(true)'), 'state(true)')).toBe(true);
	});
});

describe('the checker attaching to a started block', () => {
	afterEach(() => vi.unstubAllGlobals());

	const result = (...texts: string[]) => ({ querySelectorAll: () => texts.map((textContent) => ({ textContent })), addEventListener() {} });
	function block(found: Record<string, unknown>, shows: string, check: Record<string, string> = { stepShows: shows }, early?: string) {
		const marks = new Set<string>();
		const step = {
			dataset: check,
			hasAttribute: (name: string) => marks.has(name),
			setAttribute: (name: string) => marks.add(name),
			querySelector: () => null,
		};
		const box = {
			querySelector: (selector: string) => found[selector] ?? null,
			querySelectorAll: (selector: string) => (selector === '[data-code-step]' ? [step] : []),
			addEventListener() {},
			setAttribute() {},
			dataset: early === undefined ? {} : { codeEarlyPresses: early },
		};
		return { box: box as unknown as HTMLElement, done: () => marks.has('data-done') };
	}

	it('ticks a shows step for the press that started the block', () => {
		vi.stubGlobal('MutationObserver', class { observe() {} });
		const started = block({ '[data-code-stage]': result('Born 1999', 'Age 25') }, 'Age 25');
		bootLive(started.box);
		expect(started.done()).toBe(true);
	});

	it('reads the framed result too', () => {
		vi.stubGlobal('MutationObserver', class { observe() {} });
		const root = result('Age 25');
		const frame = { contentDocument: { querySelector: () => root, addEventListener() {} } };
		const started = block({ '[data-code-stage]': result('Age 24'), 'iframe.code-frame': frame }, 'Age 25');
		bootLive(started.box);
		expect(started.done()).toBe(true);
	});

	it('leaves a step undone while its text is not showing', () => {
		vi.stubGlobal('MutationObserver', class { observe() {} });
		const started = block({ '[data-code-stage]': result('Age 24') }, 'Age 25');
		bootLive(started.box);
		expect(started.done()).toBe(false);
	});

	it('ticks a presses step from the presses made before it attached and the ones after', () => {
		vi.stubGlobal('MutationObserver', class { observe() {} });
		const listeners = new Map<string, (event: unknown) => void>();
		const stage = { ...result('92s, paused'), addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener) };
		const started = block({ '[data-code-stage]': stage }, '', { stepPresses: 'Skip 10s', stepTimes: '2' }, 'Skip 10s');
		bootLive(started.box);
		expect(started.done()).toBe(false);
		const button = (textContent: string) => ({ type: 'pointerdown', target: { closest: () => ({ textContent }) } });
		listeners.get('pointerdown')!(button('Play or pause'));
		expect(started.done()).toBe(false);
		listeners.get('pointerdown')!(button('Skip 10s'));
		expect(started.done()).toBe(true);
	});

	it('ticks quietly what restored code already does, and aloud once the reader acts', () => {
		vi.stubGlobal('MutationObserver', class { observe() {} });
		const done = new Map<string, string>();
		const listeners = new Map<string, () => void>();
		const step = (name: string, stepSource: string) => ({
			dataset: { stepSource },
			hasAttribute: () => done.has(name),
			setAttribute: (_: string, value: string) => done.set(name, value),
			querySelector: () => null,
		});
		const input = { value: 'goes % 2' };
		const steps = [step('restored', 'goes % 2'), step('typed', 'goes % 4')];
		const box = {
			querySelector: () => null,
			querySelectorAll: (selector: string) =>
				selector === '[data-code-step]' ? steps : selector === '[data-code-input]' ? [input] : [],
			addEventListener: (type: string, listener: () => void) => listeners.set(type, listener),
			setAttribute() {},
			dataset: {},
		};
		bootLive(box as unknown as HTMLElement);
		expect(done.get('restored')).toBe('quiet');
		expect(done.has('typed')).toBe(false);
		listeners.get('keydown')!();
		input.value += '\ngoes % 4';
		listeners.get('input')!();
		expect(done.get('typed')).toBe('');
	});
});
