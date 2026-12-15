import { describe, expect, test } from 'vitest';
import {
	analyzeModule,
	findAll,
	messageField,
	parameterArguments,
	workerMessageFacts,
} from '../src/index.ts';

// A page that starts a worker names the worker's module and says what it posts to it; the worker's module says what it
// receives and what it posts back. Each is read from bindings and references, so a shadowing name or a worker handed to
// other code is never taken for one.

type Node = { readonly start: number; readonly end: number; readonly type: string } & Record<string, unknown>;

function facts(source: string) {
	const module = analyzeModule(source, { path: '/app/page.ts' });
	const text = (node: { start: number; end: number }) => source.slice(node.start, node.end);
	return { module, text, ...workerMessageFacts(module) };
}

describe('the workers a module starts', () => {
	test('names the module, the messages posted and the reply handlers', () => {
		const { starts, text } = facts(
			[
				"const tiles = new Worker(new URL('./tiles.ts', import.meta.url), { type: 'module' });",
				'tiles.onmessage = (event) => show(event.data);',
				'tiles.postMessage({ size: 256 });',
				'tiles.postMessage({ size: 512 });',
			].join('\n'),
		);
		expect(starts.map(({ specifier, posted, replyHandlers }) => ({
			specifier,
			posted: posted?.map(text),
			replies: replyHandlers.map(text),
		}))).toEqual([
			{
				specifier: './tiles.ts',
				posted: ['{ size: 256 }', '{ size: 512 }'],
				replies: ['(event) => show(event.data)'],
			},
		]);
	});

	test('follows a name declared without a value and written once, through type wrappers', () => {
		const { starts } = facts(
			[
				'let worker: Worker;',
				"try { worker = new Worker(new URL('./land.ts', import.meta.url)); } catch { worker = undefined as never; }",
				"(worker as Worker).addEventListener('message', function reply(event) { return event; });",
				'worker.postMessage({ look: "a" });',
			].join('\n'),
		);
		expect(starts).toHaveLength(1);
		// A second write could swap in another worker, so what is posted is no longer known.
		expect(starts[0]!.posted).toBeNull();
		const once = facts(
			[
				'let worker: Worker;',
				"try { worker = new Worker(new URL('./land.ts', import.meta.url)); } catch {}",
				"(worker as Worker).addEventListener('message', function reply(event) { return event; });",
				'worker.terminate();',
				'worker.postMessage({ look: "a" });',
			].join('\n'),
		);
		expect(once.starts[0]!.posted?.map(once.text)).toEqual(['{ look: "a" }']);
		expect(once.starts[0]!.replyHandlers).toHaveLength(1);
	});

	test('a worker handed to other code posts what the analysis cannot see', () => {
		const { starts } = facts(
			[
				"const worker = new Worker(new URL('./w.ts', import.meta.url));",
				'keep(worker);',
				'worker.postMessage(1);',
			].join('\n'),
		);
		expect(starts[0]!.posted).toBeNull();
	});

	test('a ?worker import names its module; a local Worker class and a URL not from import.meta.url do not', () => {
		const imported = facts(
			["import Tiles from './tiles.ts?worker&inline';", 'const tiles = new Tiles();', 'tiles.postMessage(2);'].join('\n'),
		);
		expect(imported.starts.map(({ specifier }) => specifier)).toEqual(['./tiles.ts']);
		const shadowed = facts(
			[
				'class Worker { constructor(url: URL) {} }',
				"new Worker(new URL('./a.ts', import.meta.url));",
				"new globalThis.Worker(new URL('./b.ts', location.href));",
			].join('\n'),
		);
		expect(shadowed.starts).toEqual([]);
	});

	test("a SharedWorker names its module; its port's messages are not followed", () => {
		const { starts } = facts(
			["const shared = new SharedWorker(new URL('./s.ts', import.meta.url));", 'shared.port.postMessage(1);'].join('\n'),
		);
		expect(starts.map(({ specifier, posted, shared }) => ({ specifier, posted, shared }))).toEqual([
			{ specifier: './s.ts', posted: null, shared: true },
		]);
	});
});

describe('a module loaded as a worker', () => {
	const source = [
		'import { tile } from "./tile.ts";',
		'self.onmessage = async (event: MessageEvent<{ size: number; mode: string }>) => {',
		'\tconst { size, mode: kind } = event.data;',
		'\tconst late = event.data.late ?? true;',
		'\t(self as unknown as Worker).postMessage(tile(size, event.data.mode, kind, late));',
		'};',
		'addEventListener("message", (other) => postMessage(other.data.size));',
		'function local(self: { postMessage(value: number): void }) { self.postMessage(3); }',
	].join('\n');

	test('receives in its handlers and replies with each global postMessage', () => {
		const { messageHandlers, replies, text } = facts(source);
		expect(messageHandlers).toHaveLength(2);
		expect(replies.map(text)).toEqual(['tile(size, event.data.mode, kind, late)', 'other.data.size']);
	});

	test('reads the fields of the message an argument takes', () => {
		const { module, messageHandlers, text } = facts(source);
		const call = (findAll(module.program, 'CallExpression') as unknown as Node[]).find(
			(node) => text(node).startsWith('tile('),
		)!;
		const fields = (call.arguments as Node[]).map((argument) =>
			messageField(module, argument as never, messageHandlers),
		);
		// `late` is a `const` the page could not list from the message alone; its value is the `??` of one.
		expect(fields).toEqual(['size', 'mode', 'mode', null]);
		expect(messageField(module, call.arguments[0] as never, [])).toBeNull();
	});
});

describe('the values a parameter takes', () => {
	test('are the arguments of every call of a function the module keeps to itself', () => {
		const { module, text } = facts(
			[
				'function start(look: string, detail: boolean) { return [look, detail]; }',
				'start("a", true);',
				'start(LOOKS.includes(q) ? q : "b", q !== "0");',
				'export function shared(n: number) { return n; }',
				'shared(1);',
				'const passed = (n: number) => n;',
				'passed(1);',
				'keep(passed);',
			].join('\n'),
		);
		const param = (name: string) => module.bindings.find((binding) => binding.name === name)!;
		expect(parameterArguments(module, param('look'))?.map(text)).toEqual(['"a"', 'LOOKS.includes(q) ? q : "b"']);
		expect(parameterArguments(module, param('detail'))?.map(text)).toEqual(['true', 'q !== "0"']);
		expect(parameterArguments(module, module.bindings.filter((binding) => binding.name === 'n')[0]!)).toBeNull();
		expect(parameterArguments(module, module.bindings.filter((binding) => binding.name === 'n')[1]!)).toBeNull();
	});
});
