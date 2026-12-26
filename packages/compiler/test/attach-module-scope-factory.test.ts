import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A behavior factory the file builds in a module-level const ships a module that carries the const.
test('a module-level const used in attach=, as a factory called or named or as a plain function, gets its own behavior module', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Panel.tsui',
		source: `
import { state } from '@markless/core';
import { paint, tag } from './paint.ts';

const paintCount = paint((count: number) => String(count));
const tagged = tag('on');
const stamp = (element: HTMLElement) => {
	element.dataset.stamped = 'yes';
};

export function Panel() @{
	let count = state(0);
	<section>
		<output attach={paintCount(count)} onClick={() => count++}></output>
		<span attach={tagged}>tagged</span>
		<i attach={stamp}>stamped</i>
	</section>
}`,
		symbols: [],
	});
	const behaviors = result.semanticGraph.behaviors;
	expect(behaviors.map((behavior) => behavior.moduleScopeFactory)).toEqual([true, true, true]);
	const planned = result.symbolResolver.symbols.filter((symbol) => symbol.kind === 'behavior');
	const emitted = result.symbolModules.modules.filter((module) => module.kind === 'behavior');
	expect(emitted.map((module) => module.symbolId)).toEqual(planned.map((symbol) => symbol.id));
	expect(emitted[0]?.source).toContain('const paintCount = paint(');
	expect(emitted[0]?.source).toContain('import { paint } from "./paint.ts";');
	expect(emitted[1]?.source).toContain("const tagged = tag('on');");
	expect(emitted[2]?.source).toContain('const stamp = (element) => {');
	expect(result.symbolModules.diagnostics).toEqual([]);
});

test('a factory imported or written inline is not marked as module-level', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Inline.tsui',
		source: `
import { paint } from './paint.ts';

export function Inline() @{
	<section>
		<output attach={paint((count: number) => String(count))}></output>
		<span attach={(element) => element.focus()}>focus</span>
	</section>
}`,
		symbols: [],
	});
	expect(result.semanticGraph.behaviors.map((behavior) => behavior.moduleScopeFactory)).toEqual([
		undefined,
		undefined,
	]);
});

test('a module-level binding reassigned after its declaration is not carried with its first value', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Swapped.tsui',
		source: `
import { tag } from './paint.ts';

let tagged = tag('first');
export function retag() {
	tagged = tag('second');
}

export function Swapped() @{
	<span attach={tagged}>tagged</span>
}`,
		symbols: [],
	});
	expect(result.semanticGraph.behaviors.map((behavior) => behavior.moduleScopeFactory)).toEqual([
		undefined,
	]);
});
