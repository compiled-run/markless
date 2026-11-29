import { describe, expect, it } from 'vitest';
import {
	createNativeViewPayload,
	NATIVE_FACT_COLLECTORS,
	type NativeViewOptions,
} from '../src/native.ts';
import { buildSemanticGraph } from '../src/passes/semantic-graph/index.ts';

const SOURCE = `import { shared, state } from '@markless/core';
const countState = shared(() => {
	const count = state({ taps: 0 });
	return { ...count, bump() { count.taps = count.taps + 1; } };
});
function Bumper() @{
	const count = countState();
	<button onClick={() => count.bump()}>Bump</button>
}
function Readout() @{
	const count = countState();
	<p>{count.taps}</p>
}
export function App() @{
	<main><Readout /><section><Bumper /></section><Readout /></main>
}`;

const nativeView = async (options: NativeViewOptions = {}) =>
	createNativeViewPayload(
		await buildSemanticGraph({
			filename: 'src/App.tsrx',
			source: SOURCE,
			nativeFacts: NATIVE_FACT_COLLECTORS,
		}),
		{
			readSource: (file) => (file === 'src/App.tsrx' ? SOURCE : undefined),
			...options,
		},
	);

describe('an app-wide shared()', () => {
	it('is one instance on a screen, which components that are not inside one another all join', async () => {
		const { payload, diagnostics } = await nativeView();
		expect(diagnostics).toEqual([]);
		const cells = payload!.cells.filter((cell) => cell.name === 'count.taps');
		expect(cells).toHaveLength(1);
		expect(cells[0]!.id.startsWith('app/')).toBe(true);
		expect(cells[0]!.app).toBe(true);
	});

	it('is held by the app across its pages: in an app, its cells are app cells', async () => {
		const { payload, diagnostics } = await nativeView({
			routes: [{ pattern: '/', params: [] }],
			resolvePath: () => undefined,
		});
		expect(diagnostics).toEqual([]);
		expect(payload!.cells.filter((cell) => cell.name === 'count.taps')).toEqual([
			expect.objectContaining({ app: true, initial: 0 }),
		]);
	});
});

describe('a shared() read directly', () => {
	it('gives the same screen as the call form', async () => {
		const direct = SOURCE.replace('const countState = shared', 'const count      = shared').replaceAll(
			'const count = countState();',
			' '.repeat('const count = countState();'.length),
		);
		const view = async (source: string) =>
			createNativeViewPayload(
				await buildSemanticGraph({
					filename: 'src/App.tsrx',
					source,
					nativeFacts: NATIVE_FACT_COLLECTORS,
				}),
				{ readSource: (file) => (file === 'src/App.tsrx' ? source : undefined) },
			);
		const [fromDirect, fromCall] = await Promise.all([view(direct), view(SOURCE)]);
		expect(fromDirect.diagnostics).toEqual([]);
		expect(fromDirect.payload!.cells.filter((cell) => cell.name === 'count.taps')).toHaveLength(1);
		expect(JSON.stringify(fromDirect.payload)).toBe(
			JSON.stringify(fromCall.payload).replaceAll('countState', 'count'),
		);
	});
});
