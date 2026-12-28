import { expect, test } from 'vitest';
import { readWorkspaceModule } from '../../src/harness/rung.ts';
import { compileNativeComponent } from '../../src/index.ts';

// An element's attach behavior runs on phones as data: its own run when the element shows, its cleanup when it leaves.
const page = (attach: string, extra = '') => `import { state } from '@markless/core';
${extra}
export function Panel() @{
	let count = state(0);
	<section>
		<p onIdle={() => {}} attach={${attach}}>Panel</p>
		<p>{count}</p>
	</section>
}
`;

const compile = (source: string) => compileNativeComponent({ filename: 'src/panel.tsui', source });

test('an inline behavior and the cleanup it returns become the element’s attach and detach handlers', async () => {
	const { payload, diagnostics } = await compile(
		page('(element) => { count += 1; return () => { count -= 1; }; }'),
	);
	expect(diagnostics).toEqual([]);
	const bound = payload!.events.filter((event) => event.event === 'attach' || event.event === 'detach');
	expect(bound.map((event) => [event.host, event.event])).toEqual([
		['h1', 'attach'],
		['h1', 'detach'],
	]);
	const ops = (id: string) => payload!.handlers.find((handler) => handler.id === id)?.ops;
	expect(ops(bound[0]!.handler)).toEqual([
		{ op: 'assign', cell: 'state:count', value: { binary: '+', left: { cell: 'state:count' }, right: { literal: 1 } } },
	]);
	expect(ops(bound[1]!.handler)).toEqual([
		{ op: 'assign', cell: 'state:count', value: { binary: '-', left: { cell: 'state:count' }, right: { literal: 1 } } },
	]);
});

test('a behavior with no cleanup binds attach alone', async () => {
	const { payload, diagnostics } = await compile(page('() => { count += 1; }'));
	expect(diagnostics).toEqual([]);
	expect(payload!.events.filter((event) => event.event === 'attach' || event.event === 'detach').map((event) => event.event)).toEqual(['attach']);
});

test('a behavior named rather than written inline is refused by name', async () => {
	const { payload, diagnostics } = await compile(
		page('focusIt', 'function focusIt(element: HTMLElement) { element.focus(); }'),
	);
	expect(payload).toBeNull();
	expect(diagnostics.map((diagnostic) => diagnostic.message)).toContainEqual(
		expect.stringContaining('the attach behavior `focusIt` is not a function written inline'),
	);
});

// A behavior that only a script can run (it hands a callback to a plain store) runs as the page's script.
const watching = `const watchers = new Set<(name: string) => void>();
const feed = {
	watch(name: string, heard: (name: string) => void) {
		watchers.add(heard);
		heard(name);
		return () => {
			watchers.delete(heard);
		};
	},
};`;
const scripted = '(element) => { const stop = feed.watch(element.getAttribute("data-name") ?? "none", () => { count += 1; }); return () => { stop(); count -= 1; }; }';

test('a behavior that needs a script runs as the page’s script with its element, and its cleanup there too', async () => {
	const { payload, diagnostics } = await compile(page(scripted, watching));
	expect(diagnostics).toEqual([]);
	const bound = payload!.events.filter((event) => event.event === 'attach' || event.event === 'detach');
	expect(bound.map((event) => [event.host, event.event])).toEqual([
		['h1', 'attach'],
		['h1', 'detach'],
	]);
	const [attach, detach] = bound.map((event) => payload!.handlers.find((handler) => handler.id === event.handler)!.ops);
	expect(attach).toEqual([
		expect.objectContaining({
			op: 'script',
			type: 'markless:attach',
			bindings: expect.objectContaining({ 'attached element': { elements: { literal: 'h1' } } }),
		}),
	]);
	// The cleanup runs what the attach run returned: the same function and names, as a detach.
	expect(detach).toEqual([{ ...attach![0], type: 'markless:detach' }]);
});

test('a behavior that needs a script inside a list row is refused by name', async () => {
	const source = `import { state } from '@markless/core';
${watching}
export function Panel() @{
	let count = state(0);
	let names = state(['a', 'b']);
	<ul>
		@for (const name of names; key name) {
			<li onIdle={() => {}} attach={${scripted}}>{name}</li>
		}
	</ul>
}
`;
	const { payload, diagnostics } = await compile(source);
	expect(payload).toBeNull();
	expect(diagnostics.map((diagnostic) => diagnostic.message)).toContainEqual(
		expect.stringContaining('a phone runs for an attach only outside a list row so far'),
	);
});

test('an error part counts itself as data, so one in a list row builds', async () => {
	const { payload, diagnostics } = await compileNativeComponent({
		filename: 'packages/mobile/test/apps/errors.tsui',
		source: `import { state } from '@markless/core';
import { textbox } from '@markless/ui';
export default function App() @{
	const rows = state([{ id: 'a', wrong: true }]);
	<ul>
		@for (const row of rows; key row.id) {
			<li>
				<textbox.root>
					<textbox.input />
					@if (row.wrong) { <textbox.error>Wrong</textbox.error> }
				</textbox.root>
			</li>
		}
	</ul>
}
`,
		readModule: readWorkspaceModule,
	});
	expect(diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
	const bound = payload!.events.filter(({ event }) => event === 'attach' || event === 'detach');
	expect(bound.map(({ event }) => event)).toEqual(['attach', 'detach']);
	for (const { handler } of bound)
		expect(payload!.handlers.find(({ id }) => id === handler)!.ops.map(({ op }) => op)).not.toContain('script');
});
