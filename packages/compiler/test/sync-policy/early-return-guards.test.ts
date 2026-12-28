import { expect, test } from 'vitest';
import { buildSemanticGraph } from '../../src/index.ts';

// A cancel after `if (guard) return;` runs only when the guard is false, so the policy
// lifted before the handler loads must carry that guard or refuse.
function moduleWith(body: string): string {
	return `
import { state } from '@markless/core';

export function Field() @{
	let open = state(false);

	<input
		onKeyDown={(event) => {
			${body}
		}}
	/>
}
`;
}

async function policyFor(body: string) {
	const semanticGraph = await buildSemanticGraph({
		filename: 'src/Field.tsui',
		source: moduleWith(body),
	});
	return {
		syncPolicy: semanticGraph.events[0]?.syncPolicy,
		diagnostics: semanticGraph.diagnostics.map((diagnostic) => diagnostic.code),
	};
}

test('an early return guard folds into the policy as its negation', async () => {
	await expect(
		policyFor(`if (event.key !== 'Enter') return;
			event.preventDefault();`),
	).resolves.toEqual({
		syncPolicy: {
			when: { type: 'event-equals', field: 'key', value: 'Enter' },
			actions: ['preventDefault'],
		},
		diagnostics: [],
	});
});

test('several guards and the cancel statement condition combine with and', async () => {
	const { syncPolicy, diagnostics } = await policyFor(`if (event.key === 'Tab') return;
		if (!open) { return; }
		if (event.key === 'ArrowDown') event.preventDefault();`);
	expect(diagnostics).toEqual([]);
	expect(syncPolicy).toEqual({
		when: {
			type: 'and',
			conditions: [
				{ type: 'not', condition: { type: 'event-equals', field: 'key', value: 'Tab' } },
				{ type: 'graph-truthy', graphNodeId: expect.any(String), path: [] },
				{ type: 'event-equals', field: 'key', value: 'ArrowDown' },
			],
		},
		actions: ['preventDefault'],
	});
});

test('a modifier flag read alone is that flag being true', async () => {
	await expect(
		policyFor(`if (event.metaKey || event.ctrlKey) return;
			if (event.key === 's') event.preventDefault();`),
	).resolves.toEqual({
		syncPolicy: {
			when: {
				type: 'and',
				conditions: [
					{
						type: 'not',
						condition: {
							type: 'or',
							conditions: [
								{ type: 'event-equals', field: 'metaKey', value: true },
								{ type: 'event-equals', field: 'ctrlKey', value: true },
							],
						},
					},
					{ type: 'event-equals', field: 'key', value: 's' },
				],
			},
			actions: ['preventDefault'],
		},
		diagnostics: [],
	});
});

test('a stop after a guard the policy cannot read is still lifted, bounded by the guards it can', async () => {
	const { syncPolicy, diagnostics } =
		await policyFor(`if ((event.target as HTMLElement).closest('a')) return;
		if (event.key === 'Tab') return;
		event.stopPropagation();`);
	expect(diagnostics).toEqual([]);
	expect(syncPolicy).toEqual({
		when: { type: 'not', condition: { type: 'event-equals', field: 'key', value: 'Tab' } },
		actions: ['stopPropagation'],
	});
});

// The DOM part cannot run before the handler loads, so it is taken as not leaving.
test('a partly readable guard bounds the cancel by its readable part', async () => {
	const { syncPolicy, diagnostics } =
		await policyFor(`if (event.key !== 'Enter' && event.key !== ' ') return;
		const hotspot = (event.target as HTMLElement).closest('[data-part]');
		if (!hotspot || event.shiftKey) return;
		event.preventDefault();`);
	expect(diagnostics).toEqual([]);
	expect(syncPolicy).toEqual({
		when: {
			type: 'and',
			conditions: [
				{
					type: 'not',
					condition: {
						type: 'and',
						conditions: [
							{
								type: 'not',
								condition: { type: 'event-equals', field: 'key', value: 'Enter' },
							},
							{
								type: 'not',
								condition: { type: 'event-equals', field: 'key', value: ' ' },
							},
						],
					},
				},
				{
					type: 'not',
					condition: { type: 'event-equals', field: 'shiftKey', value: true },
				},
			],
		},
		actions: ['preventDefault'],
	});
});

const plain = (field: string) => ({ type: 'event-equals', field, value: true });
const not = (condition: object) => ({ type: 'not', condition });
const isOpen = { type: 'graph-truthy', graphNodeId: expect.any(String), path: [] };

test('a guard chosen by a conditional leaves on the side that is chosen', async () => {
	const { syncPolicy, diagnostics } = await policyFor(`if (event.key !== 'b' || (open ? !event.metaKey : !event.ctrlKey)) return;
		event.preventDefault();`);
	expect(diagnostics).toEqual([]);
	expect(syncPolicy).toEqual({
		when: not({
			type: 'or',
			conditions: [
				not({ type: 'event-equals', field: 'key', value: 'b' }),
				{ type: 'and', conditions: [isOpen, not(plain('metaKey'))] },
				{ type: 'and', conditions: [not(isOpen), not(plain('ctrlKey'))] },
			],
		}),
		actions: ['preventDefault'],
	});
});

test('a cancel may be decided by a conditional', async () => {
	const { syncPolicy, diagnostics } = await policyFor('if (open ? event.metaKey : event.ctrlKey) event.preventDefault();');
	expect(diagnostics).toEqual([]);
	expect(syncPolicy).toEqual({
		when: {
			type: 'or',
			conditions: [
				{ type: 'and', conditions: [isOpen, plain('metaKey')] },
				{ type: 'and', conditions: [not(isOpen), plain('ctrlKey')] },
			],
		},
		actions: ['preventDefault'],
	});
});

test('a conditional the policy cannot read whole is taken as not leaving where it cannot be read', async () => {
	const { syncPolicy, diagnostics } = await policyFor(`if (event.key !== 'ArrowDown' || (open ? !event.metaKey : (event.target as HTMLElement).closest('a'))) return;
		event.preventDefault();`);
	expect(diagnostics).toEqual([]);
	expect(syncPolicy).toEqual({
		when: not({
			type: 'or',
			conditions: [
				not({ type: 'event-equals', field: 'key', value: 'ArrowDown' }),
				{ type: 'and', conditions: [isOpen, not(plain('metaKey'))] },
			],
		}),
		actions: ['preventDefault'],
	});
});

async function stoppedAt(body: string) {
	const source = moduleWith(body);
	const { diagnostics } = await buildSemanticGraph({ filename: 'src/Field.tsui', source });
	return diagnostics.map(({ code, severity, primarySpan }) => ({
		code,
		severity,
		at: primarySpan && source.slice(primarySpan.start, primarySpan.end),
	}));
}

const stop = (at: string) => [{ code: 'MARKLESS_SYNC_POLICY_SECOND_CANCEL', severity: 'error', at }];

// Left out, each of these would let the cancel take a letter from the field it is typed into.
test.each([
	['a helper', `if (event.key !== 'b' || !isShortcut(event)) return;
			event.preventDefault();`, 'isShortcut(event)'],
	['a helper alone', `if (!isShortcut(event)) return;
			event.preventDefault();`, 'isShortcut(event)'],
	['the platform read in place', `if (event.key !== 'b' || (navigator.platform === 'MacIntel' ? !event.metaKey : !event.ctrlKey)) return;
			event.preventDefault();`, "navigator.platform === 'MacIntel'"],
	['a fallback', `if (event.key !== 'b' || (open ?? event.altKey)) return;
			event.preventDefault();`, 'open ?? event.altKey'],
	['a sign', `if (event.key !== '/' || (event.target as HTMLElement).closest('input')) return;
			event.preventDefault();`, "(event.target as HTMLElement).closest('input')"],
	['a key by its place', `if (event.code !== 'KeyB' || isTyping()) return;
			event.preventDefault();`, 'isTyping()'],
	['a later cancel with its own condition', `if (isTyping()) return;
			if (event.key === 'b' && !open) event.preventDefault();`, 'isTyping()'],
])('a cancel stops the build when %s is what keeps a typed key', async (_name, body, at) => {
	await expect(stoppedAt(body)).resolves.toEqual(stop(at));
});

test.each([
	['an else-if', `if (event.key === 'Enter') { open = true; } else if (event.key !== 'F2') return;
			event.preventDefault();`, "if (event.key === 'Enter') { open = true; } else if (event.key !== 'F2') return;"],
	['a block that sometimes leaves', `if (open) { if (event.key !== 'F2') return; }
			event.preventDefault();`, "if (open) { if (event.key !== 'F2') return; }"],
	['a loop', `for (const key of ['a', 'c']) if (event.key === key) return;
			event.preventDefault();`, "for (const key of ['a', 'c']) if (event.key === key) return;"],
])('a cancel stops the build when %s leaves for a typed key', async (_name, body, at) => {
	await expect(stoppedAt(body)).resolves.toEqual(stop(at));
});

test('a condition that cannot be read stops nothing where the keys are named and type nothing', async () => {
	await expect(
		stoppedAt(`if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
			const next = nextOf(event.currentTarget);
			if (next === null) return;
			event.preventDefault();`),
	).resolves.toEqual([]);
	await expect(
		stoppedAt(`if (isBusy() || !event.metaKey) return;
			event.preventDefault();`),
	).resolves.toEqual([]);
});
