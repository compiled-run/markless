// Runs the post-order generateBundle hook: fails closed on any linked child the
// pass could not classify, then finalizes the client bundle.
import type { MarklessBuildMetadataBundle } from '../build/build-metadata.ts';
import type { BuildFactAsset } from '../build/build-manifests.ts';
import { type FinalizeBundleContext, finalizeBundle } from '../build/bundle-finalize.ts';
import type { ContentHashNameOptions } from '../build/content-hash-names.ts';
import type { PackOwnership } from '../build/native-packing.ts';
import { throwLinkedModuleChildDiagnostics } from '../link-driver.ts';
import type { MarklessHookContext } from './hook-context.ts';

// A changing prop found too late for this build is compiled in by the next one.
function anotherBuildLinks(
	{ joinedKeysRebuild, finalClientBuild, changingProps }: MarklessHookContext['internalOptions'],
	propFlow: MarklessHookContext['state']['moduleMetadata']['propFlow'],
): boolean {
	if (joinedKeysRebuild !== true || finalClientBuild) return false;
	return !changingProps || propFlow.changingProps().size > 0;
}

export async function generateBundleHook(
	ctx: MarklessHookContext,
	pluginContext: FinalizeBundleContext & { readonly warn: (message: string) => void },
	bundle: MarklessBuildMetadataBundle & Record<string, unknown>,
	names: ContentHashNameOptions = {},
	packs?: PackOwnership,
	emitBuildFact?: (asset: BuildFactAsset) => void,
) {
	const { internalOptions, linkedChildren } = ctx;
	const { moduleMetadata, executionLogEmittedIds } = ctx.state;
	throwLinkedModuleChildDiagnostics(moduleMetadata, [...linkedChildren.values()]);
	if (ctx.getEnvironment(pluginContext) !== 'client') return;
	const refusals = internalOptions.clientBuildRunsAgain?.()
		? []
		: moduleMetadata.propFlow.refusals(anotherBuildLinks(internalOptions, moduleMetadata.propFlow));
	if (refusals.length > 0) throw new Error(refusals.join('\n\n'));
	const warned = (internalOptions.warnedPropFlow ??= new Set());
	for (const warning of moduleMetadata.propFlow.warnings()) {
		// A build driven twice reaches this once per pass.
		if (!warned.has(warning)) pluginContext.warn(warning);
		warned.add(warning);
	}
	await finalizeBundle(pluginContext, bundle, {
		options: internalOptions,
		moduleMetadata,
		virtualModules: ctx.state.virtualModules,
		root: ctx.getRoot(),
		executionLogEmittedIds,
		executionAttributionTables: ctx.attributionTables,
		hashCharacters: names.hashCharacters,
		assetFileNames: names.assetFileNames,
		packs,
		emitBuildFact,
	});
}
