import { describe, expect, it } from 'vitest';
import { compileNativeComponent, createNativeRuntime } from '../../src/index.ts';
import { nodeScriptHost } from '../../src/engine/node.ts';

// TextEncoder, TextDecoder, AbortController and AbortSignal in a phone's script, as the web has them: added to a script
// only when the build sees it use them, and installed only where the engine lacks them.

const files: Record<string, string> = {
	'app/encoding.ts': `export function roundTrip(text: string): string {
	const bytes = new TextEncoder().encode(text);
	return Array.from(bytes).join('.') + '|' + new TextDecoder().decode(bytes);
}
export function lenient(bytes: number[]): string {
	return new TextDecoder().decode(new Uint8Array(bytes));
}
export function strict(bytes: number[]): string {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
	} catch (error) {
		return (error as Error).name;
	}
}
export function streamed(): string {
	const decoder = new TextDecoder();
	return decoder.decode(new Uint8Array([0xef, 0xbb, 0xbf, 0x61, 0xe2, 0x82]), { stream: true }) + decoder.decode(new Uint8Array([0xac, 0x62]));
}
export function keptMark(): string {
	return String(new TextDecoder('utf8', { ignoreBOM: true }).decode(new Uint8Array([0xef, 0xbb, 0xbf, 0x61])).length);
}
export function into(): string {
	const target = new Uint8Array(4);
	const { read, written } = new TextEncoder().encodeInto('a€b', target);
	return read + ',' + written + ',' + Array.from(target).join('.');
}
export function badLabel(): string {
	try {
		new TextDecoder('latin1');
		return 'made';
	} catch (error) {
		return (error as Error).name;
	}
}
`,
	'app/abort.ts': `export function aborted(): string {
	const controller = new AbortController();
	const seen: string[] = [];
	controller.signal.addEventListener('abort', () => seen.push('listener'));
	controller.signal.onabort = () => seen.push('onabort');
	controller.abort('why');
	controller.abort('again');
	let thrown = 'none';
	try {
		controller.signal.throwIfAborted();
	} catch (reason) {
		thrown = String(reason);
	}
	return [controller.signal.aborted, controller.signal.reason, seen.sort().join('+'), thrown, controller.signal instanceof AbortSignal].join(',');
}
export function defaultReason(): string {
	const controller = new AbortController();
	controller.abort();
	return (controller.signal.reason as Error).name;
}
export function already(): string {
	const signal = AbortSignal.abort('done');
	return signal.aborted + ',' + String(signal.reason);
}
export function either(): string {
	const first = new AbortController();
	const second = new AbortController();
	const any = AbortSignal.any([first.signal, second.signal]);
	second.abort('second');
	return any.aborted + ',' + String(any.reason);
}
export function cannotMake(): string {
	try {
		new (AbortSignal as unknown as new () => unknown)();
		return 'made';
	} catch (error) {
		return (error as Error).name;
	}
}
export function cancelled(): string {
	const controller = new AbortController();
	fetch('https://example.test/slow', { signal: controller.signal }).catch(() => {});
	controller.abort();
	return 'asked';
}
`,
	'app/plain.ts': `export function shout(text: string): string {
	let out = '';
	for (const char of text) out += char.toUpperCase();
	return out;
}
`,
};
const readModule = (specifier: string) => {
	const filename = `app/${specifier.replace('./', '')}`;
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

const tap = (built: Awaited<ReturnType<typeof build>>) => {
	const runtime = createNativeRuntime(built.payload!, new Map(), {}, undefined, undefined, nodeScriptHost());
	return runtime.dispatch({ event: 'activate', host: built.payload!.events[0]!.host });
};
const texts = (built: Awaited<ReturnType<typeof build>>) =>
	tap(built).flatMap((entry) => (entry.op === 'text' ? [entry.value] : []));

describe('TextEncoder and TextDecoder in a phone script', () => {
	it('encode and decode UTF-8 as the web does, surrogate pairs included', async () => {
		const built = await build("text = roundTrip('é€😀');", "import { roundTrip } from './encoding.ts';");
		expect(built.diagnostics).toEqual([]);
		expect(texts(built)).toEqual(['195.169.226.130.172.240.159.152.128|é€😀']);
	});

	it('replace what is not UTF-8 with U+FFFD, or throw a TypeError when fatal', async () => {
		const built = await build(
			"text = [lenient([0x61, 0xff, 0x62, 0xe2, 0x28]), strict([0xc3, 0x28]), strict([0xc3, 0xa9])].join('|');",
			"import { lenient, strict } from './encoding.ts';",
		);
		expect(built.diagnostics).toEqual([]);
		expect(texts(built)).toEqual(['a�b�(|TypeError|é']);
	});

	it('keep a sequence split across streamed calls, drop a leading BOM unless told not to, and encode into a buffer', async () => {
		const built = await build(
			"text = [streamed(), keptMark(), into(), badLabel()].join('|');",
			"import { streamed, keptMark, into, badLabel } from './encoding.ts';",
		);
		expect(built.diagnostics).toEqual([]);
		expect(texts(built)).toEqual(['a€b|2|2,4,97.226.130.172|RangeError']);
	});
});

describe('AbortController and AbortSignal in a phone script', () => {
	it('abort once, with its reason, its listener and onabort, as the web does', async () => {
		const built = await build(
			"text = [aborted(), defaultReason(), already(), either(), cannotMake()].join('|');",
			"import { aborted, defaultReason, already, either, cannotMake } from './abort.ts';",
		);
		expect(built.diagnostics).toEqual([]);
		expect(texts(built)).toEqual(['true,why,listener+onabort,why,true|AbortError|true,done|true,second|TypeError']);
	});

	it("cancel a fetch through the controller's signal", async () => {
		const built = await build('text = cancelled();', "import { cancelled } from './abort.ts';");
		expect(built.diagnostics).toEqual([]);
		const ops = tap(built).map((entry) => entry.op);
		expect(ops).toContain('fetch');
		expect(ops).toContain('abort');
	});
});

describe('a script that uses none of them', () => {
	it('carries none of their code', async () => {
		const built = await build("text = shout('hi');", "import { shout } from './plain.ts';");
		expect(built.diagnostics).toEqual([]);
		const source = built.payload!.script!.source;
		expect(source).not.toContain('TextDecoder');
		expect(source).not.toContain('AbortController');
	});
});
