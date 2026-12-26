import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const compile = (source: string) => compileTsrxModule({ filename: 'src/watch.tsui', source, symbols: [] });

const page = `
export function Page() @{
	let log = state('');
	<main><Watch id="a" onSeen={(id) => (log = log + id)} /><p>{log}</p></main>
}
`;

const behaviorRows = (result: Awaited<ReturnType<typeof compile>>) =>
	(result.captureAnalysis.boundResolverRows ?? []).filter((row) => row.behavior);

test.each([
	['calls', '() => onSeen(id)'],
	['hands to a call', 'onSeen'],
])('an attach that %s a callback prop is bound to the callback its edge passes', async (_name, listener) => {
	const result = await compile(`
import { state } from '@markless/core';
function Watch({ id, onSeen }) @{ <i attach={(el) => { el.addEventListener('ping', ${listener}); }}>{id}</i> }
${page}`);
	const [row, ...rest] = behaviorRows(result);
	expect(rest).toEqual([]);
	expect(row!.captureSlots.map((slot) => slot.route.kind)).toContain('callback-route');
	expect(result.captureAnalysis.diagnostics).toEqual([]);
	expect(result.moduleGraphInterface.behaviorCallbacks).toBe(true);
});

test('an attach that only reads its props binds nothing and asks for no callback runtime', async () => {
	const result = await compile(`
import { state } from '@markless/core';
function Watch({ id, onSeen }) @{ <i attach={(el) => { el.title = id; }} onClick={() => onSeen(id)}>{id}</i> }
${page}`);
	expect(behaviorRows(result)).toEqual([]);
	expect(result.moduleGraphInterface.behaviorCallbacks).toBeUndefined();
});

test.each([
	['calls a callback prop', '{ id, onSeen }', '() => onSeen(id)'],
	['is a callback prop', '{ id, onSeen }', 'onSeen'],
	['is a callback prop read off the props', 'props', 'props.onSeen'],
])('an onVisible that %s asks for the callback runtime', async (_name, props, handler) => {
	const result = await compile(`
import { state } from '@markless/core';
function Watch(${props}) @{ <i onVisible={${handler}}>seen</i> }
${page}`);
	expect(result.moduleGraphInterface.behaviorCallbacks).toBe(true);
});

test('an attach that calls a prop its edge fills with a value no callback can be bound from stops the build', async () => {
	const result = await compile(`
import { makeSeen } from './seen.ts';
function Watch({ onSeen }) @{ <i attach={(el) => { el.addEventListener('ping', () => onSeen('a')); }}>w</i> }
export function Page() @{ <main><Watch onSeen={makeSeen('page')} /></main> }
`);
	expect(result.captureAnalysis.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
		'MARKLESS_CAPTURE_OPAQUE_PROP',
	]);
});

test('a component that renders one with an attach in a row says so, for the page that resumes from it', async () => {
	const rows = await compile(`
import { state } from '@markless/core';
function Rows() @{ let ids = state<string[]>([]); <ul>@for (const id of ids; key id) { <li attach={(el) => { el.title = id; }}>{id}</li> }</ul> }
export function Page() @{ <main><Rows /></main> }`);
	expect(rows.moduleGraphInterface.rowBehaviors).toBe(true);
	expect(rows.moduleGraphInterface.render?.components.find(({ componentName }) => componentName === 'Page')?.rowBehaviors).toBe(true);
	const plain = await compile(`
export function Page() @{ <main attach={(el) => { el.title = 'a'; }}>a</main> }`);
	expect(plain.moduleGraphInterface.rowBehaviors).toBeUndefined();
});
