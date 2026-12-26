import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function handlerSource(handler: string) {
	const compiled = await compileTsrxModule({
		filename: 'src/Page.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';
function takeLast(list: string[]) { return list.pop() ?? ''; }
export default function Page() @{
	let sent = state(['hi', 'there']);
	let kept = state(['x']);
	let draft = state('');
	let box = state<{ text?: string }>({ text: '' });
	<div>
		<button onClick={async () => { ${handler} }}>undo</button>
		<output>{draft}{box.text}{sent.length}{kept.length}</output>
	</div>
}`,
	});
	expect(compiled.symbolModules.diagnostics).toEqual([]);
	return compiled.symbolModules.modules.find((module) => module.kind === 'event-handler')!.source;
}

test.each([
	["draft = sent.pop() ?? '';"],
	['draft = String(sent.pop());'],
	['draft += sent.pop();'],
	['box.text = sent.pop();'],
	['kept.push(sent.pop()!);'],
	['kept = [...kept, sent.pop()!];'],
	['draft = await Promise.resolve(sent.pop()!);'],
	['draft = `${sent.pop()}!`;'],
])('%s changes the list through the graph', async (handler) => {
	const source = await handlerSource(handler);
	expect(source).toMatch(/graph\.call\(\{\s*graphNodeId: "state:sent"[^}]*method: "pop"/);
	expect(source).not.toMatch(/graph\.read\("state:sent"\)\??\.pop/);
});

test.each([['draft = takeLast(sent);'], ['kept.push(takeLast(sent));'], ['draft = `${takeLast(sent)}`;']])(
	'%s marks the list the helper changed',
	async (handler) => {
		expect(await handlerSource(handler)).toMatch(/marklessChanged[^;]*"state:sent"/);
	},
);

test('a call that only might change the list adds nothing to an assigned value', async () => {
	expect(await handlerSource('draft = globalThis.unknown.last(sent);')).not.toContain('marklessChanged');
});

test('a delete inside an assigned value goes through the graph', async () => {
	expect(await handlerSource('draft = String(delete box.text);')).toMatch(/graph\.delete\(/);
});

test('a list assigned from its own changed value stays one update', async () => {
	const source = await handlerSource('sent = [...sent, sent.pop()!];');
	expect(source).toContain('graph.update(');
	expect(source).not.toContain('graph.call(');
});
