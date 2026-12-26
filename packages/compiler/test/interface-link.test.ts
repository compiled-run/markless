import { expect, test } from 'vitest';
import type { LinkedInterfaceImport, ModuleGraphInterfaceArtifact } from '../src/artifacts.ts';
import { linkCompilerPasses } from '../src/pass-registry.ts';
import { computeLinkedInterfaces, moduleInterfaceHash } from '../src/passes/link/interface-link.ts';

const moduleInterface = (filename: string, exportName: string): ModuleGraphInterfaceArtifact => ({
	passId: 'module-graph-interface',
	filename,
	exports: [{ exportName, localName: exportName, kind: 'graph-binding', bindingKind: 'state' }],
	render: { version: 1, components: [] },
});

const imported = (
	specifier: string,
	source: string,
	artifact?: ModuleGraphInterfaceArtifact,
): LinkedInterfaceImport => ({
	specifier,
	source,
	...(artifact
		? { interfaceHash: moduleInterfaceHash(artifact), moduleInterface: artifact }
		: {}),
});

test('interface-link is registered as a link pass with its artifact boundary', () => {
	expect(linkCompilerPasses).toContainEqual({
		passId: 'interface-link',
		description: expect.stringContaining('linked interface map'),
		consumes: ['moduleArtifacts', 'linkedModuleGraph'],
		produces: ['linkedInterfaces'],
	});
});

test('the linked interface map is keyed by the specifier the importer wrote', () => {
	const widget = moduleInterface('/app/widget.tsui', 'Widget');
	const artifact = computeLinkedInterfaces({
		imports: [
			imported('./widget.tsui', '/app/widget.tsui', widget),
			// No interface linked yet: the specifier stays out of the map, and the
			// signature still records that the import exists.
			imported('./pending.tsui', '/app/pending.tsui'),
		],
		claims: [],
	});
	expect(artifact.passId).toBe('interface-link');
	expect(artifact.interfaces).toEqual({ './widget.tsui': widget });
	expect(artifact.signature).toContain(encodeURIComponent('/app/pending.tsui'));
});

test('two different interface sets never produce the same signature', () => {
	const widget = moduleInterface('/app/widget.tsui', 'Widget');
	const widgetChanged = moduleInterface('/app/widget.tsui', 'WidgetRenamed');
	const signature = (imports: ReadonlyArray<LinkedInterfaceImport>) =>
		computeLinkedInterfaces({ imports, claims: [] }).signature;

	const sets = [
		[imported('./widget.tsui', '/app/widget.tsui', widget)],
		// Same specifier and source, changed interface.
		[imported('./widget.tsui', '/app/widget.tsui', widgetChanged)],
		// Same specifier, re-resolved to another source.
		[imported('./widget.tsui', '/app/vendored/widget.tsui', widget)],
		// Interface not linked at all.
		[imported('./widget.tsui', '/app/widget.tsui')],
		// One more import in the set.
		[
			imported('./widget.tsui', '/app/widget.tsui', widget),
			imported('./panel.tsui', '/app/panel.tsui', widget),
		],
		// The separators the signature is built from cannot be smuggled in
		// through a specifier or a source that contains them.
		[imported('a:b', 'c', widget)],
		[imported('a', 'b:c', widget)],
		[imported('a|b', 'c', widget)],
	];
	const signatures = sets.map(signature);
	expect(new Set(signatures).size).toBe(sets.length);
});

test('the signature does not depend on the order imports were resolved in', () => {
	const widget = moduleInterface('/app/widget.tsui', 'Widget');
	const panel = moduleInterface('/app/panel.tsui', 'Panel');
	const first = imported('./widget.tsui', '/app/widget.tsui', widget);
	const second = imported('./panel.tsui', '/app/panel.tsui', panel);
	expect(computeLinkedInterfaces({ imports: [first, second], claims: [] }).signature).toBe(
		computeLinkedInterfaces({ imports: [second, first], claims: [] }).signature,
	);
});

test('a render-data-only change keeps the signature and changes the claim signature', () => {
	const widget = moduleInterface('/app/widget.tsui', 'Widget');
	const imports = [imported('./widget.tsui', '/app/widget.tsui', widget)];
	const before = computeLinkedInterfaces({
		imports,
		claims: [
			{
				source: '/app/widget.tsui',
				symbols: [{ symbolId: 'render-data:0', kind: 'render-data' }],
			},
		],
	});
	const after = computeLinkedInterfaces({
		imports,
		claims: [
			{
				source: '/app/widget.tsui',
				symbols: [
					{ symbolId: 'render-data:0', kind: 'render-data' },
					{ symbolId: 'render-data:1', kind: 'render-data' },
				],
			},
		],
	});
	expect(after.signature).toBe(before.signature);
	expect(after.claimSignature).not.toBe(before.claimSignature);
});

test('the claim signature is stable across claim order and repeated sources', () => {
	const widgetClaim = { source: '/app/widget.tsui', symbols: [{ symbolId: 's0' }] };
	const panelClaim = { source: '/app/panel.tsui', symbols: [{ symbolId: 's1' }] };
	const claimSignature = (claims: ReadonlyArray<typeof widgetClaim>) =>
		computeLinkedInterfaces({ imports: [], claims }).claimSignature;
	expect(claimSignature([widgetClaim, panelClaim])).toBe(claimSignature([panelClaim, widgetClaim]));
	expect(claimSignature([widgetClaim, widgetClaim, panelClaim])).toBe(
		claimSignature([widgetClaim, panelClaim]),
	);
	expect(claimSignature([widgetClaim])).not.toBe(claimSignature([widgetClaim, panelClaim]));
});

test('a second claim for one source moves the claim signature', () => {
	const widgetClaim = { source: '/app/widget.tsui', symbols: [{ symbolId: 's0' }] };
	const divergingClaim = { source: '/app/widget.tsui', symbols: [{ symbolId: 's1' }] };
	const claimSignature = (claims: ReadonlyArray<typeof widgetClaim>) =>
		computeLinkedInterfaces({ imports: [], claims }).claimSignature;
	// Keeping only the first claim left the key unchanged, so the link the key
	// guards was reused against symbols the second claim contradicts.
	expect(claimSignature([widgetClaim, divergingClaim])).not.toBe(claimSignature([widgetClaim]));
	expect(claimSignature([widgetClaim, divergingClaim])).not.toBe(
		claimSignature([divergingClaim]),
	);
	expect(claimSignature([widgetClaim, divergingClaim])).toBe(
		claimSignature([divergingClaim, widgetClaim]),
	);
});
