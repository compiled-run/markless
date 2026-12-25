import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

// Dependency code (under node_modules) that reads a global the phone lacks, past a check the build cannot prove (effect's
// FetchHttpClient builds a ReadableStream only once its feature test passed), builds with a warning naming the line. The
// read throws a ReferenceError naming the global and the line, should a phone ever reach it. The app's own code is refused.

const files: Record<string, string> = {
	'node_modules/stream-body/index.js': `let supported;
function detect() {
	try {
		new ReadableStream({});
		return true;
	} catch {
		return false;
	}
}
function streamed(body) {
	return new ReadableStream({ start(controller) { controller.enqueue(body); controller.close(); } });
}
export function send(body) {
	supported ??= detect();
	if (supported && typeof body !== 'string') return streamed(body);
	return 'sent ' + String(body);
}
export function stream(body) {
	return streamed(body);
}
`,
	'app/own.ts': `export function ownStream() {
	return new ReadableStream({});
}
`,
};
const readModule = (specifier: string) => {
	const filename =
		specifier === 'stream-body'
			? 'node_modules/stream-body/index.js'
			: `app/${specifier.replace('./', '')}`;
	return filename in files ? { filename, source: files[filename]! } : undefined;
};
const build = (body: string, imports: string) =>
	compileNativeComponent({
		filename: 'app/App.tsrx',
		source: `import { state } from '@markless/core';
${imports}
export default function App() @{
	let text = state('none');
	<button onClick={() => { ${body} }}>{text}</button>
}
`,
		readModule,
	});

const textsAfterTap = (built: Awaited<ReturnType<typeof build>>) => {
	const runtime = createNativeRuntime(
		built.payload!,
		new Map(),
		{},
		undefined,
		undefined,
		nodeScriptHost(),
	);
	return runtime
		.dispatch({ event: 'activate', host: built.payload!.events[0]!.host })
		.flatMap((entry) => (entry.op === 'text' ? [entry.value] : []));
};

const messages = (built: Awaited<ReturnType<typeof build>>) =>
	built.diagnostics.map((d) => `${d.severity} ${d.code} ${d.message}`);

const warning = `warning MARKLESS_NATIVE_DEPENDENCY_GLOBAL node_modules/stream-body/index.js reads \`ReadableStream\`, which a phone's script engine does not provide; it is dependency code, so the build keeps it, and a phone that reaches this read throws a ReferenceError naming it`;

describe('dependency code that reads a global a phone lacks', () => {
	it('builds with a warning naming the read, and runs the branch its own check takes', async () => {
		const built = await build("text = send('hi');", "import { send } from 'stream-body';");
		expect(messages(built)).toEqual([warning]);
		expect(built.diagnostics[0]!.primarySpan).toMatchObject({
			filename: 'node_modules/stream-body/index.js',
		});
		expect(textsAfterTap(built)).toEqual(['sent hi']);
	});

	it('throws a ReferenceError naming the global and its line when a phone reaches the read', async () => {
		const built = await build(
			"try { text = typeof stream('x'); } catch (error) { text = error instanceof ReferenceError ? error.message : 'other'; }",
			"import { stream } from 'stream-body';",
		);
		expect(messages(built)).toEqual([warning]);
		expect(textsAfterTap(built)).toEqual([
			"ReadableStream is not available in a phone's script engine; stream-body/index.js:11 reads it, dependency code the build kept with a warning",
		]);
	});

	it("still refuses the same read in the app's own code", async () => {
		expect(
			messages(
				await build('text = String(ownStream());', "import { ownStream } from './own.ts';"),
			),
		).toEqual([
			"error MARKLESS_NATIVE_JAVASCRIPT app/own.ts uses `ReadableStream`, which a phone's script engine does not provide",
		]);
	});
});
