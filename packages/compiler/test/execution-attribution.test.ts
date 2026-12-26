import { expect, test } from 'vitest';
import { linkCompilerPasses } from '../src/pass-registry.ts';
import { computeExecutionAttribution } from '../src/passes/link/attribution.ts';

// The linker owns resolution and encoding; the pass reads them as inputs.
const resolveSpecifier = (parent: string, specifier: string) =>
	specifier.startsWith('.')
		? `${parent.slice(0, parent.lastIndexOf('/'))}/${specifier.replace(/^\.\//, '')}`
		: specifier;
const encodeSource = (source: string) => encodeURIComponent(source);

test('execution-attribution is registered as a link pass with its artifact boundary', () => {
	expect(linkCompilerPasses).toContainEqual({
		passId: 'execution-attribution',
		description: expect.stringContaining('execution scope tables'),
		consumes: ['moduleManifests', 'childTable'],
		produces: ['executionAttribution'],
	});
});

test('two module manifests and a child table produce the fixture route keys and scopes', () => {
	const artifact = computeExecutionAttribution({
		moduleManifests: [
			// The queried transform variant merges into the bare source node.
			{ source: '/app/pages/home.tsui?markless-symbols', symbolRoutes: [] },
			{
				source: '/app/pages/home.tsui',
				symbolRoutes: [{ prefix: 'a', importSource: './widget.tsui' }],
			},
			{ source: '/app/pages/widget.tsui', symbolRoutes: [] },
		],
		childTable: [
			{
				parent: '/app/pages/home.tsui',
				specifier: './widget.tsui',
				source: '/app/pages/widget.tsui',
			},
		],
		root: '/app/',
		resolveSpecifier,
		encodeSource,
	});

	expect(artifact.passId).toBe('execution-attribution');
	expect(artifact.diagnostics).toEqual([]);
	expect(artifact.roots).toEqual(['/app/pages/home.tsui']);
	expect(artifact.tables).toEqual({
		'pages/home.tsui': {
			'': encodeURIComponent('/app/pages/home.tsui'),
			a: encodeURIComponent('/app/pages/widget.tsui'),
		},
	});
});

test('two distinct routes never collapse to one key', () => {
	const artifact = computeExecutionAttribution({
		moduleManifests: [
			{ source: '/app/pages/one.tsui', symbolRoutes: [] },
			{ source: '/app/pages/two.tsui', symbolRoutes: [] },
		],
		childTable: [],
		root: '/app',
		resolveSpecifier,
		encodeSource,
	});

	expect(Object.keys(artifact.tables)).toEqual(['pages/one.tsui', 'pages/two.tsui']);
	expect(artifact.tables['pages/one.tsui']).toEqual({
		'': encodeURIComponent('/app/pages/one.tsui'),
	});
	expect(artifact.tables['pages/two.tsui']).toEqual({
		'': encodeURIComponent('/app/pages/two.tsui'),
	});
});
