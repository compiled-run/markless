import { expect, test } from 'vitest';
import { compileTsrxModule } from '../../src/index.ts';

// A component inside an @if is rebuilt from what its caller passed, so its guards are answered from there too.
const guards = async (guard: string, use: string, more = '') => {
	const result = await compileTsrxModule({
		filename: 'src/page.tsui',
		source: `import { state } from '@markless/core';
type Item = { on?: boolean; kind?: string; box?: { open: boolean }; onSave?: () => void };
function Go({ on, kind, box, onSave }: Item) @{ <a href="/x" onClick={(event) => { if (${guard}) event.preventDefault(); }}>go</a> }
${more}
export default function Page() @{
	let shown = state(true);
	let live = state(false);
	let log = state('');
	<main><button onClick={() => { shown = !shown; live = !live; }}>{log}</button>@if (shown) { ${use} }</main>
}`,
		symbols: [],
	});
	const policy = result.protocolView.branches?.[0]?.armRecords?.[0]?.events[0]?.syncPolicy;
	return policy && 'when' in policy ? policy.when : policy;
};
const constant = (value: boolean) => ({ type: 'constant-truthy', value });

test.each([
	['a constant', 'on', '<Go on={true} />', constant(true)],
	['an absent prop', 'on', '<Go />', constant(false)],
	['a negated constant', '!on', '<Go on={false} />', { type: 'not', condition: constant(false) }],
	['an equality', "kind === 'b'", '<Go kind="b" />', constant(true)],
	['a field', 'box.open', '<Go box={{ open: true }} />', constant(true)],
	['live state', 'on', '<Go on={live} />', { type: 'graph-truthy', graphNodeId: 'state:live', path: [] }],
	['a function', 'onSave', "<Go onSave={() => { log = 'a'; }} />", constant(true)],
])('the guard of a component in an @if follows %s', async (_name, guard, use, when) => {
	expect(await guards(guard, use)).toEqual(when);
});

test('the guard of a component inside another one in an @if follows what the outer one was given', async () => {
	const wrap = 'function Wrap({ on }: { on: boolean }) @{ <section><Go on={on} /></section> }';
	expect(await guards('on', '<Wrap on={true} />', wrap)).toEqual(constant(true));
	expect(await guards('on', '<Wrap on={live} />', wrap)).toEqual({
		type: 'graph-truthy',
		graphNodeId: 'state:live',
		path: [],
	});
});
