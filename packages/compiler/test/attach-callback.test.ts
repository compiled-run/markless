import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const compile = (source: string) => compileTsrxModule({ filename: 'src/watch.tsrx', source, symbols: [] });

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
