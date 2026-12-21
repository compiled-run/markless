import { expect, test } from 'vitest';
import { buildSemanticGraph } from '../src/index.ts';

// An attach call's arguments reach the behavior as values the browser reads (state, props, constants, row fields);
// a function written as an argument is none of those, so the behavior would be handed undefined.
const refusedOf = (graph: Awaited<ReturnType<typeof buildSemanticGraph>>) =>
	graph.diagnostics.filter((diagnostic) => diagnostic.code === 'MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED');

test('a function written as an attach call argument is refused, naming the inline form', async () => {
	const source = `
import { element, state } from '@markless/core';
import { anchorTo, track } from './place.ts';

export function Popover() @{
	let open = state(true);
	let width = state(3);
	const opener = element<HTMLButtonElement>();

	<main>
		<button el={opener}>Open</button>
		<div data-a attach={anchorTo(opener, () => (open = false))}>a</div>
		<div data-b attach={[track(width), anchorTo(opener, function () { open = false; })]}>b</div>
		<div data-c attach={(el) => anchorTo(opener, () => (open = false))(el)}>c</div>
		<div data-d attach={track(width, 'wide')}>d</div>
	</main>
}
`;
	const graph = await buildSemanticGraph({ filename: 'src/Popover.tsrx', source });
	const refused = refusedOf(graph);

	expect(refused.map((diagnostic) => diagnostic.source)).toEqual([
		'() => (open = false)',
		'function () { open = false; }',
	]);
	expect(refused[0]).toMatchObject({
		severity: 'error',
		phase: 'semantic-graph',
		primarySpan: {
			filename: 'src/Popover.tsrx',
			start: source.indexOf('() => (open = false)'),
			end: source.indexOf('() => (open = false)') + '() => (open = false)'.length,
		},
		docsUrl: 'https://markless.dev/errors/MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED',
	});
	expect(refused[0]!.suggestions?.[0]?.message).toContain(
		'attach={(el) => anchorTo(opener, () => (open = false))(el)}',
	);
});

test('a function argument of an attach call in a @for row is refused once', async () => {
	const graph = await buildSemanticGraph({
		filename: 'src/Rows.tsrx',
		source: `
import { state } from '@markless/core';
import { onPress } from './press.ts';

export function Rows() @{
	let rows = state([{ id: 'a' }]);
	let picked = state('');

	<ul>
		@for (const row of rows; key row.id) {
			<li onIdle={() => {}} attach={onPress(row.id, () => (picked = row.id))}>{row.id}</li>
		}
	</ul>
}
`,
	});

	expect(
		graph.diagnostics
			.filter((diagnostic) => diagnostic.code.includes('BEHAVIOR'))
			.map((diagnostic) => [diagnostic.code, diagnostic.source]),
	).toEqual([['MARKLESS_BEHAVIOR_SYMBOL_EMIT_UNSUPPORTED', '() => (picked = row.id)']]);
});
