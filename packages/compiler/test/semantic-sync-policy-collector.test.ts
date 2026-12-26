import { expect, test } from 'vitest';
import {
	extractSyncPolicy,
	hasSyncEventPolicyCandidate,
} from '../src/passes/semantic-graph/collect-sync-policy.ts';
import { createMutableSemanticGraphArtifact } from '../src/passes/semantic-graph/types.ts';
import { parsedNodes } from './parsed-nodes.ts';

test('sync-policy collector extracts graph and event-field guard policy', () => {
	const source = `(event) => {
	if (menu.open && event.key === 'Escape') {
		event.preventDefault();
		event.stopPropagation();
	}
}`;
	const [handler] = parsedNodes(source, 'ArrowFunctionExpression');
	const graph = createMutableSemanticGraphArtifact('src/App.tsrx');
	graph.graphBindings.push({
		id: 'state:menu',
		name: 'menu',
		kind: 'state',
		writable: true,
	});

	expect(hasSyncEventPolicyCandidate(handler)).toBe(true);
	expect(extractSyncPolicy(handler, { graph, source })).toEqual({
		when: {
			type: 'and',
			conditions: [
				{
					type: 'graph-truthy',
					graphNodeId: 'state:menu',
					path: ['open'],
				},
				{
					type: 'event-equals',
					field: 'key',
					value: 'Escape',
				},
			],
		},
		actions: ['preventDefault', 'stopPropagation'],
	});
});

test('sync-policy collector extracts bare unconditional action policy', () => {
	const source = '(event) => { event.preventDefault(); }';
	const [handler] = parsedNodes(source, 'ArrowFunctionExpression');
	const graph = createMutableSemanticGraphArtifact('src/App.tsrx');

	expect(hasSyncEventPolicyCandidate(handler)).toBe(true);
	expect(extractSyncPolicy(handler, { graph, source })).toEqual({
		when: { type: 'constant-truthy', value: true },
		actions: ['preventDefault'],
	});
});
