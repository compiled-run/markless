import { expect, test } from 'vitest';
import { collectDestructuredAliases } from '../src/passes/semantic-graph/collect-aliases.ts';
import {
	createMutableSemanticGraphArtifact,
	createWalkState,
} from '../src/passes/semantic-graph/types.ts';
import { parsedNodes } from './parsed-nodes.ts';

/** The graph after the aliases of a one-declaration module are collected, with `stateName` a state of it. */
function aliasGraph(source: string, stateName: string) {
	const graph = createMutableSemanticGraphArtifact('src/App.tsui');
	graph.graphBindings.push({
		id: `state:${stateName}`,
		name: stateName,
		kind: 'state',
		writable: true,
	});
	const state = createWalkState({
		filename: 'src/App.tsui',
		moduleId: 'src/App.tsui',
		source,
		graph,
		frameworkApiImports: new Map(),
	});
	const [{ declarations, kind }] = parsedNodes(source, 'VariableDeclaration');
	const [{ id, init }] = declarations;
	collectDestructuredAliases(id, init!, kind, state);
	return graph;
}

test('alias collector records destructured graph aliases and rest exclusions', () => {
	const graph = aliasGraph(
		'const { title: menuTitle, meta: { label: menuLabel }, ...menuRest } = menu;',
		'menu',
	);

	expect(graph.aliases).toEqual([
		expect.objectContaining({
			name: 'menuTitle',
			target: 'menu.title',
			declarationKind: 'const',
		}),
		expect.objectContaining({
			name: 'menuLabel',
			target: 'menu.meta.label',
			declarationKind: 'const',
		}),
		expect.objectContaining({
			name: 'menuRest',
			target: 'menu',
			declarationKind: 'const',
			excludedPaths: [['title'], ['meta']],
		}),
	]);
});

test('alias collector records array destructured graph aliases', () => {
	const graph = aliasGraph('let [firstItem, secondItem] = items;', 'items');

	expect(graph.aliases).toEqual([
		expect.objectContaining({
			name: 'firstItem',
			target: 'items.0',
			declarationKind: 'let',
		}),
		expect.objectContaining({
			name: 'secondItem',
			target: 'items.1',
			declarationKind: 'let',
		}),
	]);
});

test('alias collector reports graph destructuring defaults instead of dropping fallback semantics', () => {
	const source = 'const { title: menuTitle = "Untitled" } = menu;';
	const defaultStart = source.indexOf('menuTitle = "Untitled"');
	const graph = aliasGraph(source, 'menu');

	expect(graph.aliases).toEqual([]);
	expect(graph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED',
			severity: 'error',
			phase: 'semantic-graph',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			title: 'Graph destructuring defaults are not supported yet',
			message:
				'Cannot create graph alias "menuTitle" from "menu.title" with a default value.',
			why: 'A destructuring default must run only when the property value is undefined. The current graph alias artifact can represent a graph path, but not a fallback expression without changing JavaScript semantics.',
			primarySpan: {
				filename: 'src/App.tsui',
				start: defaultStart,
				end: defaultStart + 'menuTitle = "Untitled"'.length,
			},
			statePath: 'menu.title',
			source: 'menuTitle = "Untitled"',
			docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED',
		}),
	]);
});
