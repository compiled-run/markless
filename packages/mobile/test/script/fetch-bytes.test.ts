import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

const build = (body: string) =>
	compileNativeComponent({
		filename: 'app/App.tsrx',
		source: `import { state } from '@markless/core';
export default function App() @{
	let text = state('none');
	<button onClick={async () => { ${body} }}>{text}</button>
}
`,
	});

const run = async (body: string, answer: string) => {
	const built = await build(body);
	expect(built.diagnostics).toEqual([]);
	const runtime = createNativeRuntime(built.payload!, new Map(), {}, undefined, undefined, nodeScriptHost());
	const first = runtime.dispatch({ event: 'activate', host: built.payload!.events[0]!.host });
	const texts = first.flatMap((entry) => (entry.op === 'text' ? [entry.value] : []));
	const request = first.find((entry) => entry.op === 'fetch');
	if (!request || request.op !== 'fetch') return { request: undefined, texts };
	const after = runtime.dispatch({
		event: 'response',
		id: request.id,
		response: {
			status: 200,
			statusText: 'OK',
			headers: [
				['X-B', 'two'],
				['content-type', 'text/plain; charset=utf-8'],
				['x-b', 'three'],
			],
			body: answer,
		},
	});
	return { request: request.request, texts: after.flatMap((entry) => (entry.op === 'text' ? [entry.value] : [])) };
};

describe("a phone script's fetch with bytes", () => {
	it('sends a body of UTF-8 bytes as its text and reads the answer back as bytes, with iterable headers', async () => {
		const { request, texts } = await run(
			`const response = await fetch('https://example.test/echo', { method: 'POST', body: new TextEncoder().encode('héllo ✓ 𝄞') });
			const bytes = new Uint8Array(await response.arrayBuffer());
			text = [new TextDecoder().decode(bytes), bytes.length, [...response.headers].map((pair) => pair.join('=')).join(';'), [...response.headers.keys()].join(','), [...response.headers.values()].join(',')].join(' | ');`,
			'réponse ✓',
		);
		expect(request?.body).toBe('héllo ✓ 𝄞');
		expect(texts).toEqual([
			'réponse ✓ | 12 | content-type=text/plain; charset=utf-8;x-b=two, three | content-type,x-b | text/plain; charset=utf-8,two, three',
		]);
	});

	it('sends an ArrayBuffer and a view into a larger buffer as their own bytes', async () => {
		const { request } = await run(
			`const all = new TextEncoder().encode('xxabcxx');
			await fetch('https://example.test/echo', { method: 'POST', body: new Uint8Array(all.buffer, 2, 3) });`,
			'',
		);
		expect(request?.body).toBe('abc');
		const whole = await run(
			`await fetch('https://example.test/echo', { method: 'POST', body: new TextEncoder().encode('whole').buffer });`,
			'',
		);
		expect(whole.request?.body).toBe('whole');
	});

	it('refuses, as a rejected fetch, bytes that are not UTF-8 text', async () => {
		const { request, texts } = await run(
			`try { await fetch('https://example.test/echo', { method: 'POST', body: new Uint8Array([0xff, 0x41]) }); text = 'sent'; } catch (error) { text = error.message; }`,
			'',
		);
		expect(request).toBeUndefined();
		expect(texts).toEqual([expect.stringContaining('a phone sends a text body (a string, or bytes that are UTF-8 text)')]);
	});
});
