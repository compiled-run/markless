import { expect, it } from 'vitest';
import { NATIVE_SCRIPT_ENCODING } from '../src/passes/native-script-encoding.ts';

// The phone's UTF-8 TextEncoder/TextDecoder, installed on a bare global object as on JavaScriptCore, answer as Node's do.

const installed = () => {
	const g: Record<string, unknown> = {};
	new Function('g', 'host', NATIVE_SCRIPT_ENCODING)(g, {});
	return { Decoder: g.TextDecoder as typeof TextDecoder, Encoder: g.TextEncoder as typeof TextEncoder };
};

it("decodes seeded byte sequences as Node's TextDecoder does: lenient, fatal, and streamed at any split", () => {
	const { Decoder } = installed();
	let seed = 7;
	const random = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);
	const answer = (make: () => TextDecoder, bytes: Uint8Array) => {
		try {
			return make().decode(bytes);
		} catch (error) {
			return `throws ${(error as Error).name}`;
		}
	};
	for (let n = 0; n < 3000; n++) {
		const bytes = new Uint8Array(Math.floor(random() * 12));
		for (let i = 0; i < bytes.length; i++) {
			const pick = random();
			bytes[i] =
				pick < 0.3
					? Math.floor(random() * 0x80)
					: pick < 0.6
						? 0x80 + Math.floor(random() * 0x40)
						: 0xc0 + Math.floor(random() * 0x40);
		}
		for (const fatal of [false, true])
			expect(answer(() => new Decoder('utf-8', { fatal }), bytes)).toBe(
				answer(() => new TextDecoder('utf-8', { fatal }), bytes),
			);
		const split = Math.floor(random() * (bytes.length + 1));
		const streaming = new Decoder();
		expect(
			streaming.decode(bytes.subarray(0, split), { stream: true }) + streaming.decode(bytes.subarray(split)),
		).toBe(new TextDecoder().decode(bytes));
	}
});

it("encodes as Node's TextEncoder does, lone surrogates included", () => {
	const { Encoder } = installed();
	for (const text of ['', 'a', 'é€😀', '\ud800', 'x\udc00y', '😀\ud83d', 'ü'.repeat(50)])
		expect(Array.from(new Encoder().encode(text))).toEqual(Array.from(new TextEncoder().encode(text)));
});

it('leaves an engine that has its own TextEncoder with it', () => {
	const own = function OwnEncoder() {};
	const g: Record<string, unknown> = { TextEncoder: own };
	new Function('g', 'host', NATIVE_SCRIPT_ENCODING)(g, {});
	expect(g.TextEncoder).toBe(own);
	expect(typeof g.TextDecoder).toBe('function');
});
