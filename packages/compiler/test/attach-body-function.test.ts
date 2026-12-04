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

test('a body function behavior that reads state and props reads them from the graph', async () => {
	const { captureCodes, moduleCodes, behaviors } = await compile(`
import { state } from '@markless/core';
export default function Place({ params }: { params: { place: string } }) @{
	let mood = state('calm');
	function label(host: HTMLElement) { host.title = mood + ' ' + params.place; }
	<h1 attach={label} onVisible={() => {}}>h</h1>
}`);

	expect(captureCodes).toEqual([]);
	expect(moduleCodes).toEqual([]);
	expect(behaviors[0]).toContain('context.graph.read("state:mood")');
	expect(behaviors[0]).toContain('["params", "place"]');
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

test('a function declared in a @catch arm and passed to attach binds the arm\'s reset', async () => {
	const result = await compileTsrxModule({
		filename: '/workspace/app/pages/[place].tsrx',
		source: `
import { computed } from '@markless/core';
export default function Place() @{
	const balance = computed(async () => { await null; throw new Error('down'); });
	<div>
		@try {
			<output>{balance}</output>
		} @catch (error, reset) {
			const retryLater = () => { const timer = setTimeout(reset, 1000); return () => clearTimeout(timer); };
			<p attach={retryLater} onVisible={() => {}}>{error.message}</p>
		}
	</div>
}`,
		symbols: [],
	});

	expect(result.captureAnalysis.diagnostics).toEqual([]);
	expect(result.semanticGraph.behaviors.map((behavior) => behavior.catchResets)).toEqual([
		[{ name: 'reset', boundaryId: 'boundary:0' }],
	]);
	const behavior = result.symbolModules.modules.find((module) => module.kind === 'behavior');
	expect(behavior?.source).toContain('@markless/web/fns/catch-reset');
});

test('a factory declared in a @catch arm that uses reset is refused, since only a lowered span binds it', async () => {
	const { captureCodes } = await compile(`
import { computed } from '@markless/core';
export default function Place() @{
	const balance = computed(async () => { await null; throw new Error('down'); });
	<div>
		@try {
			<output>{balance}</output>
		} @catch (error, reset) {
			const later = (ms: number) => () => { const timer = setTimeout(reset, ms); return () => clearTimeout(timer); };
			<p attach={later(1000)} onVisible={() => {}}>{error.message}</p>
		}
	</div>
}`);

	expect(captureCodes).toContain('MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED');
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

test('a named body function whose parameter default reads state is refused, since defaults do not lower', async () => {
	const { captureCodes } = await compile(`
import { state } from '@markless/core';
export default function Place() @{
	let mood = state('calm');
	function stamp(host: HTMLElement, word = mood) { host.title = word; }
	<h4 attach={stamp} onVisible={() => {}}>h</h4>
}`);

	expect(captureCodes).toContain('MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED');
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
