import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime, nativeShownTexts } from '../src/index.ts';
import { nodeScriptHost } from '../src/node-engine.ts';

// A screen that shows an async value holds the app's changes connection when the app's server sends new answers; an
// answer pushed after a write replaces the shown value with no request, as the web page's connection does.

const source = `import { computed, state } from '@markless/core';
export default function App() @{
	let id = state(5);
	const job = computed(async ({ signal }) => (await fetch('/api/jobs/' + id, { signal })).text());
	<main>
		<button onClick={() => id++}>Next</button>
		@try {
			<p>{job}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`;

async function mount(changes = true) {
	const { payload, diagnostics } = await compileNativeComponent({
		filename: 'app/App.tsrx',
		source,
		origin: 'https://dispatch.example',
		...(changes ? { changes: true } : {}),
	});
	expect(diagnostics).toEqual([]);
	const runtime = createNativeRuntime(payload!, new Map(), {}, undefined, undefined, nodeScriptHost());
	const journal = [...runtime.start()];
	const shown = () => nativeShownTexts(payload!, runtime.texts());
	return { runtime, payload: payload!, journal, shown };
}

const answered = (id: number, body: string) => ({
	event: 'response' as const,
	id,
	response: { status: 200, statusText: 'OK', headers: [['content-type', 'text/plain']] as [string, string][], body },
});
const pushed = (value: string) => ({
	event: 'socket' as const,
	events: [{ id: 1, type: 'message' as const, data: JSON.stringify({ at: 'p1.2', values: [{ graphNodeId: 'computed:job', value }] }) }],
});
const opened = { event: 'socket' as const, events: [{ id: 1, type: 'open' as const, protocol: '', extensions: '' }] };

describe('a phone screen with an async value', () => {
	it('opens the changes connection when its value starts loading', async () => {
		const { journal } = await mount();
		expect(journal).toContainEqual(
			expect.objectContaining({
				op: 'socket',
				url: expect.stringMatching(/^wss:\/\/dispatch\.example\/_markless\/changes\?page=%2F&viewer=n\w+$/),
			}),
		);
	});

	it('shows a pushed answer with no request', async () => {
		const { runtime, journal, shown } = await mount();
		runtime.dispatch(opened);
		runtime.dispatch(answered((journal.find((entry) => entry.op === 'fetch') as { id: number }).id, 'job 5: open'));
		expect(shown()).toContain('job 5: open');
		const after = runtime.dispatch(pushed('job 5: paid'));
		expect(shown()).toContain('job 5: paid');
		expect(after.filter((entry) => entry.op === 'fetch')).toEqual([]);
	});

	it('takes a pushed answer in place of a load still running', async () => {
		const { runtime, shown } = await mount();
		runtime.dispatch(opened);
		const after = runtime.dispatch(pushed('job 5: paid'));
		expect(shown()).toContain('job 5: paid');
		expect(after).toContainEqual(expect.objectContaining({ op: 'abort' }));
	});

	it('keeps its own load once the person moved it to other inputs', async () => {
		const { runtime, payload, shown } = await mount();
		runtime.dispatch(opened);
		const next = runtime.dispatch({ event: 'activate', host: payload.events[0]!.host });
		const fetched = next.find((entry) => entry.op === 'fetch') as { id: number };
		runtime.dispatch(answered(fetched.id, 'job 6: open'));
		runtime.dispatch(pushed('job 5: paid'));
		expect(shown()).toContain('job 6: open');
	});

	it('holds no connection, and carries none of its code, when the app sends no new answers', async () => {
		const { journal, payload } = await mount(false);
		expect(journal.filter((entry) => entry.op === 'socket')).toEqual([]);
		expect(payload.script?.services).not.toContain('socket');
		const parts = [payload.script?.source ?? '', ...(payload.script?.shared ?? []).map((part) => part.source)].join('');
		expect(parts).not.toContain('_markless/changes');
	});

	it('adds nothing to a screen with no async value', async () => {
		const plain = `import { state } from '@markless/core';
export default function App() @{
	let count = state(0);
	<button onClick={() => { void fetch('/api/count').then(() => count++); }}>{count}</button>
}
`;
		const build = (changes: boolean) =>
			compileNativeComponent({ filename: 'app/App.tsrx', source: plain, origin: 'https://dispatch.example', ...(changes ? { changes } : {}) });
		expect(JSON.stringify((await build(true)).payload)).toBe(JSON.stringify((await build(false)).payload));
	});
});
