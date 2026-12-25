import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

// Whether the app's cookie jar takes part in a request follows fetch's `credentials`, as on the web: `include` always,
// `omit` never, and `same-origin` (the default) only for the app's own origin (app.json `origin`).

const cookies = async (url: string, credentials: string | undefined, origin?: string) => {
	const init =
		credentials === undefined ? '' : `, { credentials: ${JSON.stringify(credentials)} }`;
	const { payload, diagnostics } = await compileNativeComponent({
		filename: 'app/App.tsrx',
		source: `export default function App() @{
	<button onClick={() => { void fetch(${JSON.stringify(url)}${init}); }}>Ask</button>
}
`,
		...(origin === undefined ? {} : { origin }),
	});
	expect(diagnostics).toEqual([]);
	const runtime = createNativeRuntime(
		payload!,
		new Map(),
		{},
		undefined,
		undefined,
		nodeScriptHost(),
	);
	const entries = runtime.dispatch({ event: 'activate', host: payload!.events[0]!.host });
	const asked = entries.find((entry) => entry.op === 'fetch');
	return asked?.op === 'fetch' ? asked.request.cookies : undefined;
};

describe("a phone's fetch and the app's cookie jar", () => {
	it('sends and keeps cookies for the app origin by default', async () => {
		expect(await cookies('/api/me', undefined, 'https://shop.example')).toBe(true);
		expect(
			await cookies('https://SHOP.example:443/api/me', undefined, 'https://shop.example'),
		).toBe(true);
	});

	it('leaves the jar out of a request to another origin unless credentials are included', async () => {
		expect(await cookies('https://api.example/me', undefined, 'https://shop.example')).toBe(
			false,
		);
		expect(await cookies('http://shop.example/me', 'same-origin', 'https://shop.example')).toBe(
			false,
		);
		expect(await cookies('https://api.example/me', 'include', 'https://shop.example')).toBe(
			true,
		);
		expect(await cookies('http://127.0.0.1:28761/j71/me', 'include')).toBe(true);
	});

	it('leaves the jar out when credentials are omitted, even for the app origin', async () => {
		expect(await cookies('/api/me', 'omit', 'https://shop.example')).toBe(false);
	});

	it('has no same origin to match in an app that names none', async () => {
		expect(await cookies('http://127.0.0.1:28761/j71/me', undefined)).toBe(false);
	});
});
