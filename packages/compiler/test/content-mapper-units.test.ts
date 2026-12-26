import { expect, test } from 'vitest';
import { connect } from '../src/content-mapper/connection.ts';
import { exportStub } from '../src/content-mapper/export-stub.ts';
import { ContentMapper } from '../src/content-mapper/mapper.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function framed(message: object): Uint8Array {
	const body = encoder.encode(JSON.stringify(message));
	const header = encoder.encode(`Content-Length: ${body.length}\r\n\r\n`);
	const bytes = new Uint8Array(header.length + body.length);
	bytes.set(header);
	bytes.set(body, header.length);
	return bytes;
}

/** Each body the connector sends for these bytes, which arrive `size` at a time. */
function replies(bytes: Uint8Array, size: number): unknown[] {
	const sent: string[] = [];
	const receive = connect(new ContentMapper(), (chunk) => sent.push(decoder.decode(chunk)));
	for (let start = 0; start < bytes.length; start += size)
		receive(bytes.slice(start, start + size));
	return sent
		.filter((text) => !text.startsWith('Content-Length'))
		.map((text): unknown => JSON.parse(text));
}

test.each([1, 7, 10_000])(
	'a request that arrives %i bytes at a time, accents included, is answered once',
	(size) => {
		const params = {
			fileName: '/app/Été.tsui',
			content: 'export function Été() @{\n\t<p>été</p>\n}\n',
		};
		const request = framed({ jsonrpc: '2.0', id: 4, method: 'transform', params });
		const both = new Uint8Array(request.length * 2);
		both.set(request);
		both.set(request, request.length);
		const answers = replies(both, size);
		expect(answers).toHaveLength(2);
		expect(answers[1]).toMatchObject({ id: 4, result: { extension: '.tsx', diagnostics: [] } });
		expect(JSON.stringify(answers[1])).toContain('<p>été</p>');
	},
);

test('a request the connector does not know is an error, and a notification has no answer', () => {
	expect(replies(framed({ jsonrpc: '2.0', id: 1, method: 'shutdown' }), 50)).toMatchObject([
		{ id: 1, error: { code: -32601 } },
	]);
	expect(replies(framed({ jsonrpc: '2.0', method: 'initialized' }), 50)).toEqual([]);
});

test('an option in the content mapper entry is reported, for there are none', () => {
	expect(
		new ContentMapper().openProject({ compiler: '@markless/compiler/editor' })
			.optionDiagnostics,
	).toMatchObject([{ path: ['compiler'] }]);
	expect(new ContentMapper().openProject(undefined).optionDiagnostics).toBeUndefined();
});

test('a file that stops compiling keeps every name it exported, for the files that import it', () => {
	const stub = exportStub(`export const { a, b: [c] } = { a: 1, b: [2] };
export default 1;
export type Row = { id: number };
export { c as 'x-y' };
export * from './all.ts';
export * as ns from './ns.ts';
export { q as r, type T } from './named.ts';
`);
	for (const name of ['a', 'c', 'default', 'Row', '"x-y"'])
		expect(stub).toContain(` as ${name} };`);
	expect(stub).toContain('export * from "./all.ts";');
	expect(stub).toContain('export * as ns from "./ns.ts";');
	expect(stub).toContain('export { q as r } from "./named.ts";');
	expect(stub).toContain('export type { T as T } from "./named.ts";');
	expect(exportStub(undefined)).toBe('export {};\n');
});

test('a file no repair can read is a stub with the names of its last good text and the error', () => {
	const mapper = new ContentMapper();
	mapper.transform('/app/a.tsui', 'export function Card() @{\n\t<p>ok</p>\n}\n');
	const broken = mapper.transform(
		'/app/a.tsui',
		'export function Card() @{\n\t<p title=>ok</p>\n}\n',
	);
	expect(broken.extension).toBe('.ts');
	expect(broken.text).toContain(' as Card };');
	expect(broken.diagnostics).toHaveLength(1);
});
