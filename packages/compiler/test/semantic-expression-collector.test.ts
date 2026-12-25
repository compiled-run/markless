import { expect, test } from 'vitest';
import {
	collectAssignment,
	collectCollectionCall,
	collectDelete,
	collectExpressionReads,
	collectUpdate,
} from '../src/passes/semantic-graph/collect-expressions.ts';
import {
	createMutableSemanticGraphArtifact,
	createWalkState,
} from '../src/passes/semantic-graph/types.ts';
import { parsedNodes } from './parsed-nodes.ts';

function collectorOf(source: string) {
	const graph = createMutableSemanticGraphArtifact('src/App.tsui');
	const state = createWalkState({
		filename: 'src/App.tsui',
		moduleId: 'src/App.tsui',
		source,
		graph,
		frameworkApiImports: new Map(),
	});
	return { graph, state };
}

test('expression collector records graph reads and write targets', () => {
	const source =
		'count += increment;items.push(nextItem);cache.set(nextKey, nextValue);selected.add(nextItem);delete menu.open;menu.open;count++';
	const { graph, state } = collectorOf(source);
	const [assignment] = parsedNodes(source, 'AssignmentExpression');
	const [deleteMenuOpen] = parsedNodes(source, 'UnaryExpression');
	const [update] = parsedNodes(source, 'UpdateExpression');

	collectAssignment(assignment, state);
	collectExpressionReads(assignment, state);
	for (const call of parsedNodes(source, 'CallExpression')) {
		collectCollectionCall(call, state);
		collectExpressionReads(call, state);
	}
	collectDelete(deleteMenuOpen, state);
	collectExpressionReads(deleteMenuOpen, state);
	collectExpressionReads(parsedNodes(source, 'MemberExpression').at(-1), state);
	collectUpdate(update, state);

	expect(graph.stateWrites).toEqual([
		expect.objectContaining({
			target: 'count',
			operation: 'assign',
			assignmentOperator: '+=',
		}),
		expect.objectContaining({
			target: 'items',
			operation: 'call',
			method: 'push',
			argumentSources: ['nextItem'],
		}),
		expect.objectContaining({
			target: 'cache',
			operation: 'call',
			method: 'set',
			argumentSources: ['nextKey', 'nextValue'],
		}),
		expect.objectContaining({
			target: 'selected',
			operation: 'call',
			method: 'add',
			argumentSources: ['nextItem'],
		}),
		expect.objectContaining({
			target: 'menu.open',
			operation: 'delete',
		}),
		expect.objectContaining({
			target: 'count',
			operation: 'update',
		}),
	]);
	expect(graph.stateReads).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ source: 'count' }),
			expect.objectContaining({ source: 'increment' }),
			expect.objectContaining({ source: 'items' }),
			expect.objectContaining({ source: 'nextItem' }),
			expect.objectContaining({ source: 'cache' }),
			expect.objectContaining({ source: 'nextKey' }),
			expect.objectContaining({ source: 'nextValue' }),
			expect.objectContaining({ source: 'selected' }),
			expect.objectContaining({ source: 'menu.open' }),
		]),
	);
	expect(graph.stateReads).not.toEqual(
		expect.arrayContaining([expect.objectContaining({ source: 'cache.set' })]),
	);
	expect(graph.stateReads).not.toEqual(
		expect.arrayContaining([expect.objectContaining({ source: 'selected.add' })]),
	);
	expect(graph.stateReads.filter((read) => read.source === 'menu.open')).toHaveLength(1);
});

test('expression collector records update expression operator and prefix semantics', () => {
	const source = 'count++;--total';
	const { graph, state } = collectorOf(source);

	for (const update of parsedNodes(source, 'UpdateExpression')) collectUpdate(update, state);

	expect(graph.stateWrites).toEqual([
		expect.objectContaining({
			target: 'count',
			operation: 'update',
			updateOperator: '++',
			prefix: false,
		}),
		expect.objectContaining({
			target: 'total',
			operation: 'update',
			updateOperator: '--',
			prefix: true,
		}),
	]);
});

test('expression collector does not lower dynamic computed collection methods', () => {
	const source = 'items[push](nextItem)';
	const { graph, state } = collectorOf(source);
	const [dynamicMethodCall] = parsedNodes(source, 'CallExpression');

	collectCollectionCall(dynamicMethodCall, state);
	collectExpressionReads(dynamicMethodCall, state);

	expect(graph.stateWrites).toEqual([]);
	expect(graph.stateReads).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ source: 'items[push]' }),
			expect.objectContaining({ source: 'push' }),
			expect.objectContaining({ source: 'nextItem' }),
		]),
	);
});

test('expression collector lowers static computed collection method literals', () => {
	const source = "items['push'](nextItem)";
	const { graph, state } = collectorOf(source);
	const [staticMethodCall] = parsedNodes(source, 'CallExpression');

	collectCollectionCall(staticMethodCall, state);
	collectExpressionReads(staticMethodCall, state);

	expect(graph.stateWrites).toEqual([
		expect.objectContaining({
			target: 'items',
			operation: 'call',
			method: 'push',
			argumentSources: ['nextItem'],
		}),
	]);
	expect(graph.stateReads).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ source: 'items' }),
			expect.objectContaining({ source: 'nextItem' }),
		]),
	);
	expect(graph.stateReads).not.toEqual(
		expect.arrayContaining([expect.objectContaining({ source: "items['push']" })]),
	);
});

test('expression collector lowers Date setter calls as graph writes', () => {
	const source = 'currentDate.setTime(nextTime)';
	const { graph, state } = collectorOf(source);
	const [dateSetterCall] = parsedNodes(source, 'CallExpression');

	collectCollectionCall(dateSetterCall, state);
	collectExpressionReads(dateSetterCall, state);

	expect(graph.stateWrites).toEqual([
		expect.objectContaining({
			target: 'currentDate',
			operation: 'call',
			method: 'setTime',
			argumentSources: ['nextTime'],
		}),
	]);
	expect(graph.stateReads).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ source: 'currentDate' }),
			expect.objectContaining({ source: 'nextTime' }),
		]),
	);
	expect(graph.stateReads).not.toEqual(
		expect.arrayContaining([expect.objectContaining({ source: 'currentDate.setTime' })]),
	);
});

test('expression collector marks optional collection calls', () => {
	const source = 'items?.push(nextItem)';
	const { graph, state } = collectorOf(source);
	const [optionalCall] = parsedNodes(source, 'CallExpression');

	collectCollectionCall(optionalCall, state);
	collectExpressionReads(optionalCall, state);

	expect(graph.stateWrites).toEqual([
		expect.objectContaining({
			target: 'items',
			operation: 'call',
			method: 'push',
			argumentSources: ['nextItem'],
			optional: true,
		}),
	]);
	expect(graph.stateReads).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ source: 'items' }),
			expect.objectContaining({ source: 'nextItem' }),
		]),
	);
});

test('expression collector marks optional delete writes', () => {
	const source = 'delete menu?.open';
	const { graph, state } = collectorOf(source);
	const [optionalDelete] = parsedNodes(source, 'UnaryExpression');

	collectDelete(optionalDelete, state);
	collectExpressionReads(optionalDelete, state);

	expect(graph.stateWrites).toEqual([
		expect.objectContaining({
			target: 'menu?.open',
			operation: 'delete',
			optional: true,
		}),
	]);
	expect(graph.stateReads).toEqual([]);
});
