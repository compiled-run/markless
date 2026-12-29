import {
	INLINE_RESUMER_PAGE_TOKEN,
	authoredInlineResumerParts,
	authoredInlineWakeSources,
	PRERENDER_INLINE_EVENT_NAMES_TOKEN,
	createInlineResumerDebugRegistrationSource,
	createInlineResumerSelfWakeSource,
	createInlineResumerSource,
	createPrerenderInlineResumerSource,
	createPrerenderSettleInlineResumerSource,
	renderPrerenderInlineResumerSource,
	type InlineResumerBuildOptions,
	type InlineResumerParts,
	type InlineResumerSourceVariants,
	type InlineWakeSources,
} from '@markless/web/inline/resumer';
import { __marklessDebugBootstrapSource } from '../../web/src/debug-channel.ts';
import { createMarklessDefer } from '../../web/src/inline/defer.ts';
import { authoredDragDataSource } from '../../web/src/inline/drag-data.ts';
import { authoredEarlyCaptureSource, authoredEarlyPolicySource } from '../../web/src/inline/early-events.ts';
import { authoredFieldCaptureSource } from '../../web/src/inline/field-capture.ts';
import { authoredRefilledFieldsSource } from '../../web/src/inline/refilled-fields.ts';
import { authoredGlobalRelaySource } from '../../web/src/inline/global-relay.ts';
import { inPlaceNavigation } from '../../web/src/inline/in-place-navigation.ts';
import { authoredLateCaptureSource } from '../../web/src/inline/late-capture.ts';
import { marklessStoragePaint } from '../../web/src/inline/storage-paint.ts';
import { inPlaceSubmission } from '../../web/src/inline/sync-policy-core.ts';
import type { MarklessExecutionLogMode } from './types.ts';
import { minifySync, transformSync } from 'rolldown/utils';

const compiledSources = new Map<string, Promise<InlineResumerSourceVariants>>();

export function compileInlineResumerSources(options: {
	readonly debug: boolean;
	readonly executionLog: MarklessExecutionLogMode;
}): Promise<InlineResumerSourceVariants> {
	const cacheKey = `${options.debug ? 'debug' : 'production'}:${options.executionLog}`;
	let compiled = compiledSources.get(cacheKey);
	if (!compiled) {
		compiled = compileInlineResumerSourceVariants(options);
		compiledSources.set(cacheKey, compiled);
	}
	return compiled;
}

async function compileInlineResumerSourceVariants(options: {
	readonly debug: boolean;
	readonly executionLog: MarklessExecutionLogMode;
}): Promise<InlineResumerSourceVariants> {
	const shared = { debug: options.debug, executionLog: options.executionLog };
	const wakes = compileInlineWakeSources();
	const boot = (policies: {
		readonly syncPolicy: boolean;
		readonly guardTable?: boolean;
		readonly graphSyncPolicy?: boolean;
		readonly sharedGraphPolicy?: boolean;
	}) =>
		compileInlineResumerSource({
			graphSyncPolicy: false,
			sharedGraphPolicy: false,
			...shared,
			...policies,
		});
	const [event, markPolicy, syncPolicy, graphSyncPolicyOwner, graphSyncPolicyConsumer] =
		await Promise.all([
			boot({ syncPolicy: false }),
			boot({ syncPolicy: true, guardTable: false }),
			boot({ syncPolicy: true }),
			boot({ syncPolicy: true, graphSyncPolicy: true, sharedGraphPolicy: true }),
			boot({ syncPolicy: true, graphSyncPolicy: true }),
		]);
	const defer = await compileDeferFactorySource();
	const globalRelay = compileExpressionSource('markless-global-relay.js', authoredGlobalRelaySource());
	return {
		...shared,
		globalRelay,
		dragData: compileExpressionSource('markless-drag-data.js', authoredDragDataSource()),
		lateCapture: compileExpressionSource('markless-late-capture.js', authoredLateCaptureSource()),
		earlyCapture: compileExpressionSource('markless-early-capture.js', authoredEarlyCaptureSource()),
		earlyPolicy: compileExpressionSource('markless-early-policy.js', authoredEarlyPolicySource()),
		fieldCapture: compileExpressionSource('markless-field-capture.js', authoredFieldCaptureSource()),
		refilledFields: compileExpressionSource('markless-refilled-fields.js', authoredRefilledFieldsSource()),
		inPlaceCheck: compileExpressionSource('markless-in-place-check.js', inPlaceSubmission.toString()),
		inPlaceNavigation: compileExpressionSource(
			'markless-in-place-navigation.js',
			inPlaceNavigation.toString(),
		),
		census: compileParts({ syncPolicy: false, graphSyncPolicy: false, sharedGraphPolicy: false }).census,
		event,
		markPolicy,
		syncPolicy,
		graphSyncPolicyOwner,
		graphSyncPolicyConsumer,
		defer,
		wakes,
	};
}

export async function compileDeferFactorySource(): Promise<string> {
	return compileExpressionSource('markless-defer.js', createMarklessDefer.toString());
}

export function compileInlineWakeSources(): InlineWakeSources {
	const authored = authoredInlineWakeSources();
	return {
		selfWake: compileExpressionSource('markless-self-wake.js', authored.selfWake),
		returnWake: compileExpressionSource('markless-return-wake.js', authored.returnWake),
		storageWake: compileExpressionSource('markless-storage-wake.js', authored.storageWake),
		moduleLoader: compileExpressionSource('markless-module-loader.js', authored.moduleLoader),
		storagePaint: compileExpressionSource('markless-storage-paint.js', marklessStoragePaint.toString()),
	};
}

// An expression is minified as a named binding the mangler must keep and then unwrapped.
function compileExpressionSource(fileName: string, expression: string): string {
	const binding = 'var __marklessExpression=';
	const transformed = transformSync(fileName, `${binding}${expression};`, {
		lang: 'js',
		sourceType: 'script',
		target: 'es2020',
	});
	assertOxcResult('transform', transformed.errors);
	const minified = minifySync(fileName, transformed.code, {
		compress: true,
		mangle: { toplevel: false },
		module: false,
	});
	assertOxcResult('minify', minified.errors);
	const code = minified.code.trim().replace(/;$/, '');
	if (!code.startsWith(binding)) throw new Error('MARKLESS_INLINE_DEFER_FACTORY_UNWRAPPABLE');
	return code.slice(binding.length);
}

// Each part is minified apart from the boot, so it is the same text in every boot that is given it.
function compileParts(options: Parameters<typeof authoredInlineResumerParts>[0]): InlineResumerParts {
	const authored = authoredInlineResumerParts(options);
	return {
		moduleLoader: compileExpressionSource('markless-module-loader.js', authored.moduleLoader),
		census: compileExpressionSource('markless-census.js', authored.census),
		gone: compileExpressionSource('markless-gone-files.js', authored.gone),
		guard: authored.guard && compileExpressionSource('markless-guard.js', authored.guard),
	};
}

export async function compileInlineResumerSource(
	options: InlineResumerBuildOptions,
): Promise<string> {
	const parts = compileParts(options);
	const tokens: InlineResumerParts = {
		moduleLoader: '__MARKLESS_INLINE_PART_LOADER__',
		census: '__MARKLESS_INLINE_PART_CENSUS__',
		gone: '__MARKLESS_INLINE_PART_GONE__',
		guard: parts.guard && '__MARKLESS_INLINE_PART_GUARD__',
	};
	const source = createInlineResumerSource({
		...options,
		parts: tokens,
		...(options.debug
			? {
					debugBootstrapSource: __marklessDebugBootstrapSource(),
					debugRegistrationSource: createInlineResumerDebugRegistrationSource(),
				}
			: {}),
	});
	const transformed = transformSync('markless-inline-resumer.js', source, {
		lang: 'js',
		sourceType: 'script',
		target: 'es2020',
	});
	assertOxcResult('transform', transformed.errors);
	const minified = minifySync('markless-inline-resumer.js', transformed.code, {
		compress: true,
		mangle: { toplevel: true },
		module: false,
	});
	assertOxcResult('minify', minified.errors);
	const code = minified.code.trim();
	if (!code.includes(INLINE_RESUMER_PAGE_TOKEN))
		throw new Error('MARKLESS_INLINE_RESUMER_PAGE_TOKEN_FOLDED');
	const withParts = code
		.replace(tokens.moduleLoader, () => parts.moduleLoader)
		.replace(tokens.census, () => parts.census)
		.replace(tokens.gone, () => parts.gone);
	return parts.guard ? withParts.replace(tokens.guard!, () => parts.guard!) : withParts;
}

// OXC diagnostics are not Error instances; only the message is read here.
function assertOxcResult(phase: string, errors: ReadonlyArray<{ readonly message: string }>): void {
	if (errors.length === 0) return;
	throw new Error(
		`MARKLESS_INLINE_RESUMER_${phase.toUpperCase()}_FAILED:\n${errors
			.map((error) => error.message)
			.join('\n')}`,
	);
}

// ---------------------------------------------------------------------------
// Prerender + self-wake inline boot, precompiled.
//
// The classic resumer ships through OXC because `Function.prototype.toString`
// serializes authored source verbatim. The prerender boot did not, so a
// prerendered CSR page paid full authored bytes at load. It compiles the same
// way, with one difference: its event names vary per page, so they stay a free
// identifier the mangler must preserve, substituted at emission.
// ---------------------------------------------------------------------------

export { PRERENDER_INLINE_EVENT_NAMES_TOKEN, renderPrerenderInlineResumerSource };

export type PrerenderInlineResumerVariants = {
	/** Delegated capture listeners only. */
	readonly prerender: string;
	/** Delegated capture listeners plus the event-less self-wake. */
	readonly prerenderSelfWake: string;
	/** Delegated capture listeners plus the fill-plan settle path. */
	readonly prerenderSettle: string;
};

const compiledPrerenderSources = new Map<string, Promise<PrerenderInlineResumerVariants>>();

export function compilePrerenderInlineResumerSources(): Promise<PrerenderInlineResumerVariants> {
	let compiled = compiledPrerenderSources.get('production');
	if (!compiled) {
		compiled = compilePrerenderVariants();
		compiledPrerenderSources.set('production', compiled);
	}
	return compiled;
}

async function compilePrerenderVariants(): Promise<PrerenderInlineResumerVariants> {
	const [prerender, prerenderSelfWake, prerenderSettle] = await Promise.all([
		compilePrerenderInlineResumerSource(false),
		compilePrerenderInlineResumerSource(true),
		compilePrerenderInlineResumerSource('settle'),
	]);
	return { prerender, prerenderSelfWake, prerenderSettle };
}

export async function compilePrerenderInlineResumerSource(
	selfWake: boolean | 'settle',
): Promise<string> {
	const source = parameterizedPrerenderInlineResumerSource(selfWake);
	const transformed = transformSync('markless-prerender-inline-resumer.js', source, {
		lang: 'js',
		sourceType: 'script',
		target: 'es2020',
	});
	assertOxcResult('transform', transformed.errors);
	const minified = minifySync('markless-prerender-inline-resumer.js', transformed.code, {
		compress: true,
		mangle: { toplevel: true },
		module: false,
	});
	assertOxcResult('minify', minified.errors);
	const code = minified.code.trim();
	// The token is an unresolved reference, so OXC must leave it verbatim. If a
	// future compressor folds it away the substitution below would silently ship
	// a page with no listeners, so fail the build here instead.
	if (code.split(PRERENDER_INLINE_EVENT_NAMES_TOKEN).length !== 2) {
		throw new Error('MARKLESS_PRERENDER_INLINE_RESUMER_EVENT_NAMES_TOKEN_LOST');
	}
	return code;
}

// The authored source with the event-name array literal replaced by the free
// token. Built from the SAME source builders render-to-string calls, so the
// minified variant can never drift from the unminified boot.
export function parameterizedPrerenderInlineResumerSource(selfWake: boolean | 'settle'): string {
	const placeholder = [PRERENDER_INLINE_EVENT_NAMES_TOKEN];
	const literal = JSON.stringify(placeholder);
	const plain =
		selfWake === 'settle'
			? createPrerenderSettleInlineResumerSource(placeholder, undefined)
			: createPrerenderInlineResumerSource(placeholder, undefined);
	if (plain.split(literal).length !== 2) {
		throw new Error('MARKLESS_PRERENDER_INLINE_RESUMER_EVENT_NAMES_UNPLACEABLE');
	}
	return `${plain.replace(literal, PRERENDER_INLINE_EVENT_NAMES_TOKEN)}${
		selfWake === true ? createInlineResumerSelfWakeSource(undefined) : ''
	}`;
}
