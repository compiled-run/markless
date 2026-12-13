import { expect, test } from 'vitest';
import { setupCalls, type MessageFields } from '../src/build-time-setup/candidates.ts';

// A page that starts a worker and posts it messages built from values the build can list says, per field, which values
// the worker receives; a call in the worker's message handler whose arguments are those fields is then one candidate
// per combination, read in the worker.

const page = [
	"import { LOOKS } from './looks.ts';",
	"const MAP = 'valley';",
	'function prepared(name: string, look: string, detail: boolean) {',
	'\tlet worker: Worker;',
	'\ttry {',
	"\t\tworker = new Worker(new URL('./land-worker.ts', import.meta.url), { type: 'module' });",
	'\t} catch {',
	'\t\treturn;',
	'\t}',
	'\tworker.onmessage = (event) => show(event.data);',
	'\tworker.postMessage({ name, look, detail });',
	'}',
	'export function open(query: URLSearchParams) {',
	"\tconst asked = query.get('look');",
	"\tconst look = LOOKS.includes(asked as never) ? (asked as string) : 'a';",
	"\tprepared(MAP, look, query.get('detail') !== '0');",
	'}',
].join('\n');

const worker = [
	"import { landPart } from './land.ts';",
	'self.onmessage = async (event: MessageEvent<{ name: string; look: string; detail?: boolean }>) => {',
	'\tconst { name, look } = event.data;',
	'\tconst detail = event.data.detail ?? true;',
	'\tself.postMessage(await landPart(name, look, detail));',
	'};',
].join('\n');

const calls = (found: ReturnType<typeof setupCalls>) =>
	found.calls.map((call) => ['exportName' in call ? call.exportName : call.local.name, call.args]);

test("the page's messages list each field from constants, listed values and a parameter's call sites", () => {
	const { posted } = setupCalls(page, '/app/page.ts', { './looks.ts': { LOOKS: ['a', 'b'] } });
	expect(posted.map(({ start: _start, ...rest }) => rest)).toEqual([
		{ specifier: './land-worker.ts', fields: { name: ['valley'], look: ['a', 'b'], detail: [true, false] } },
	]);
	expect(page.slice(posted[0]!.start!.start, posted[0]!.start!.end)).toMatch(/^new Worker\(new URL\('\.\/land-worker\.ts', import\.meta\.url\)[^;]*\)$/);
});

test('a call in the handler taking those fields is one candidate per combination', () => {
	const messages: MessageFields = { name: ['valley'], look: ['a', 'b'], detail: [true, false] };
	const found = setupCalls(worker, '/app/land-worker.ts', {}, messages);
	expect(calls(found)).toEqual([
		['landPart', ['valley', 'a', true]],
		['landPart', ['valley', 'a', false]],
		['landPart', ['valley', 'b', true]],
		['landPart', ['valley', 'b', false]],
	]);
	expect(found.calls[0]!.finite?.indices).toEqual([0, 1, 2]);
	expect(found.refused).toEqual([]);
});

test('without the messages, or with a field the pages do not list, the call is refused and says which field', () => {
	expect(setupCalls(worker, '/app/land-worker.ts').refused.map(({ reason }) => reason)).toEqual([
		'argument field `name` of the messages this worker receives comes from no page the build saw start it',
	]);
	const unlisted = setupCalls(worker, '/app/land-worker.ts', {}, { name: ['valley'], look: null, detail: [true] });
	expect(unlisted.refused.map(({ reason }) => reason)).toEqual([
		'argument field `look` of the messages this worker receives is not listed at every place that posts them',
	]);
});

test('a field a page cannot list, a worker handed elsewhere and an exported function keep the messages unknown', () => {
	const posted = (source: string) => setupCalls(source, '/app/page.ts').posted.map(({ start: _start, ...rest }) => rest);
	expect(
		posted(
			[
				"const w = new Worker(new URL('./w.ts', import.meta.url));",
				'export function go(size: number) { w.postMessage({ size, mode: "fast" }); }',
			].join('\n'),
		),
	).toEqual([{ specifier: './w.ts', fields: { size: null, mode: ['fast'] } }]);
	expect(
		posted(["const w = new Worker(new URL('./w.ts', import.meta.url));", 'keep(w);', 'w.postMessage({ a: 1 });'].join('\n')),
	).toEqual([{ specifier: './w.ts', fields: null }]);
	expect(
		posted(
			[
				"const w = new Worker(new URL('./w.ts', import.meta.url));",
				'w.postMessage({ a: 1, b: true });',
				'w.postMessage({ a: 2 });',
			].join('\n'),
		),
	).toEqual([{ specifier: './w.ts', fields: { a: [1, 2], b: null } }]);
});

test('a kept result the worker also posts back is passed on, since a post copies it; a post that transfers its buffers is not', () => {
	const messages: MessageFields = { name: ['valley'], look: ['a', 'b'] };
	const handler = (post: string) =>
		[
			"import { dressPart, landPart } from './land.ts';",
			'self.onmessage = async (event: MessageEvent<{ name: string; look: string }>) => {',
			'\tconst name = event.data.name;',
			'\tconst look = event.data.look;',
			'\tconst land = await landPart(name, look);',
			`\t${post}`,
			'\tself.postMessage({ dressed: dressPart(land, look) });',
			'};',
		].join('\n');
	const copied = setupCalls(handler('(self as unknown as Worker).postMessage({ ok: true, land, parts: [land.A] });'), '/app/land-worker.ts', {}, messages);
	expect(calls(copied)).toEqual([
		['landPart', ['valley', 'a']],
		['landPart', ['valley', 'b']],
		['dressPart', [null, 'a']],
		['dressPart', [null, 'b']],
	]);
	expect(copied.refused).toEqual([]);
	for (const post of ['self.postMessage({ land }, [land.A.buffer]);', 'keep(land);'])
		expect(setupCalls(handler(post), '/app/land-worker.ts', {}, messages).refused.map(({ reason }) => reason)).toEqual([
			'argument `land` is also used by code the build does not run, which could change it',
		]);
});
