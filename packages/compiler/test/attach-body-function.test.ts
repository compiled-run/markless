import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function compile(source: string) {
	const result = await compileTsrxModule({
		filename: '/workspace/app/pages/[place].tsrx',
		source,
		symbols: [],
	});
	return {
		captureCodes: result.captureAnalysis.diagnostics.map((diagnostic) => diagnostic.code),
		moduleCodes: result.symbolModules.diagnostics.map((diagnostic) => diagnostic.code),
		behaviors: result.symbolModules.modules
			.filter((module) => module.kind === 'behavior')
			.map((module) => module.source),
	};
}

test('a function declared in the component body is carried into the attach behavior that names it', async () => {
	const { captureCodes, moduleCodes, behaviors } = await compile(`
export default function Place() @{
	function focusIt(field: HTMLInputElement) { field.focus(); }
	<input attach={focusIt} onVisible={() => {}} />
}`);

	expect(captureCodes).toEqual([]);
	expect(moduleCodes).toEqual([]);
	expect(behaviors).toHaveLength(1);
	expect(behaviors[0]).toContain('field.focus()');
});

test('a body arrow factory called with an argument is carried with the argument as its input', async () => {
	const { captureCodes, moduleCodes, behaviors } = await compile(`
export default function Place() @{
	const tint = (color: string) => (node: HTMLElement) => { node.style.color = color; };
	<mark attach={[tint('teal')]} onVisible={() => {}}>x</mark>
}`);

	expect(captureCodes).toEqual([]);
	expect(moduleCodes).toEqual([]);
	expect(behaviors[0]).toContain('node.style.color = color');
	expect(behaviors[0]).toContain(`behaviorInputSources = ["'teal'"]`);
});

test('body functions a carried behavior calls travel with it, from a named or an inline behavior', async () => {
	const { captureCodes, moduleCodes, behaviors } = await compile(`
export default function Place() @{
	function shade() { return 'navy'; }
	function paint(box: HTMLElement) { box.style.background = shade(); }
	<div>
		<aside attach={paint} onVisible={() => {}}>a</aside>
		<footer attach={(row) => paint(row)} onVisible={() => {}}>b</footer>
	</div>
}`);

	expect(captureCodes).toEqual([]);
	expect(moduleCodes).toEqual([]);
	expect(behaviors).toHaveLength(2);
	for (const behavior of behaviors) expect(behavior).toContain("'navy'");
});

test('an inline behavior that calls a body function still reads state and props from the graph', async () => {
	const { captureCodes, moduleCodes, behaviors } = await compile(`
import { state } from '@markless/core';
export default function Place({ params }: { params: { place: string } }) @{
	let mood = state('calm');
	function join(left: string, right: string) { return left + ' ' + right; }
	<h1 attach={(host) => { host.title = join(mood, params.place); }} onVisible={() => {}}>h</h1>
}`);

	expect(captureCodes).toEqual([]);
	expect(moduleCodes).toEqual([]);
	expect(behaviors[0]).toContain('context.graph.read("state:mood")');
	expect(behaviors[0]).toContain('["params", "place"]');
});

test('a body function passed by name that names state, a prop or reset is refused with what to write instead', async () => {
	for (const fn of [
		'function label(host: HTMLElement) { host.title = mood + params.place; }',
		'function label(host: HTMLElement, word = mood) { host.title = word; }',
		'function label({ style }: HTMLElement) { style.color = mood; }',
		'function label(host: HTMLElement) { host.title = mood; arguments[0].focus(); }',
		'function label(host: HTMLElement) { host.title = String(balance); }',
	]) {
		const result = await compileTsrxModule({
			filename: '/workspace/app/pages/[place].tsrx',
			source: `
import { computed, state } from '@markless/core';
export default function Place({ params }: { params: { place: string } }) @{
	let mood = state('calm');
	const balance = computed(async () => { await null; return 1; });
	${fn}
	<h1 attach={label} onVisible={() => {}}>h</h1>
}`,
			symbols: [],
		});

		expect(result.captureAnalysis.diagnostics, fn).toEqual([
			expect.objectContaining({
				code: 'MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED',
				suggestions: [{ message: expect.stringContaining('attach={setup(value)}') }],
			}),
		]);
	}
});

test('a body function bound with let and reassigned is refused, since the initializer is not the value attached', async () => {
	const { captureCodes } = await compile(`
export default function Place() @{
	let paint = (host: HTMLElement) => { host.title = 'old'; };
	paint = (host: HTMLElement) => { host.title = 'new'; };
	<h5 attach={paint} onVisible={() => {}}>h</h5>
}`);

	expect(captureCodes).toContain('MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED');
});

test('a behavior calling a body helper that is reassigned does not carry the helper\'s initializer', async () => {
	for (const helper of [
		"let color = () => 'red';",
		"function color() { return 'red'; }",
		"var color = function () { return 'red'; };",
	]) {
		const { behaviors, captureCodes } = await compile(`
export default function Place() @{
	${helper}
	color = () => 'blue';
	function paint(host: HTMLElement) { host.style.color = color(); }
	<h6 attach={paint} onVisible={() => {}}>h</h6>
}`);

		expect(captureCodes, helper).toContain('MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED');
		expect(behaviors.some((source) => source.includes("'red'")), helper).toBe(false);
	}
});

test('a body factory whose helper reads state is refused with what to write instead', async () => {
	const result = await compileTsrxModule({
		filename: '/workspace/app/pages/[place].tsrx',
		source: `
import { state } from '@markless/core';
export default function Place() @{
	let mood = state('calm');
	const current = () => mood;
	const stamp = (prefix: string) => (host: HTMLElement) => { host.title = prefix + current(); };
	<h2 attach={stamp('now ')} onVisible={() => {}}>h</h2>
}`,
		symbols: [],
	});

	expect(result.captureAnalysis.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED',
			message: expect.stringContaining('"stamp"'),
			suggestions: [{ message: expect.stringContaining('attach={setup(value)}') }],
		}),
	]);
});

test('a function or factory declared in a @catch arm that uses reset is refused, since only an inline span binds it', async () => {
	for (const [declaration, attach] of [
		['const retryLater = () => { const timer = setTimeout(reset, 1000); return () => clearTimeout(timer); };', 'retryLater'],
		['const later = (ms: number) => () => { const timer = setTimeout(reset, ms); return () => clearTimeout(timer); };', 'later(1000)'],
	]) {
		const { captureCodes } = await compile(`
import { computed } from '@markless/core';
export default function Place() @{
	const balance = computed(async () => { await null; throw new Error('down'); });
	<div>
		@try {
			<output>{balance}</output>
		} @catch (error, reset) {
			${declaration}
			<p attach={${attach}} onVisible={() => {}}>{error.message}</p>
		}
	</div>
}`);

		expect(captureCodes, attach).toContain('MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED');
	}
});

test('a body factory whose parameter default reads state is refused, not shipped with an unbound name', async () => {
	for (const factory of [
		'(word = mood) => (host: HTMLElement) => { host.title = word; }',
		'() => (host: HTMLElement, word = mood) => { host.title = word; }',
		'() => (host: HTMLElement) => { const labels = { calm: () => "c" }; host.title = labels[mood](); }',
	]) {
		const { captureCodes } = await compile(`
import { state } from '@markless/core';
export default function Place() @{
	let mood = state('calm');
	const stamp = ${factory};
	<h3 attach={stamp()} onVisible={() => {}}>h</h3>
}`);

		expect(captureCodes, factory).toContain('MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED');
	}
});

test('a body function that holds a DOM node is still refused when an attach behavior calls it', async () => {
	const { captureCodes } = await compile(`
export default function Place() @{
	const stash = document.createElement('div');
	function keep(host: HTMLElement) { host.append(stash); }
	<section attach={keep} onVisible={() => {}}>s</section>
}`);

	expect(captureCodes).toContain('MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED');
});
