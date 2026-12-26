import { expect, test } from 'vitest';
import { collectModuleScopeGraphCreation } from '../src/passes/semantic-graph/collect-module-scope.ts';
import {
	createMutableSemanticGraphArtifact,
	createWalkState,
} from '../src/passes/semantic-graph/types.ts';
import { parsedNodes } from './parsed-nodes.ts';

test('module-scope collector reports state and computed creation diagnostics', () => {
	const source = 'const count = state(0);';
	const initStart = source.indexOf('state(0)');
	const graph = createMutableSemanticGraphArtifact('src/App.tsrx');
	const state = createWalkState({
		filename: 'src/App.tsrx',
		moduleId: 'src/App.tsrx',
		source,
		graph,
		frameworkApiImports: new Map([['state', 'state']]),
	});

	collectModuleScopeGraphCreation(parsedNodes(source, 'VariableDeclaration')[0], state);

	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_STATE_MODULE_SCOPE',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			message: 'Cannot create "count" with state() at module scope.',
			primarySpan: {
				filename: 'src/App.tsrx',
				start: initStart,
				end: initStart + 'state(0)'.length,
			},
		}),
	]);
});
