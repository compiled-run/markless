
import homeFlightMaps from './_home-flight-variants.ts';
import midnightCatch from './_reading-variants.ts';
import oneMoreScoop from './_reading-2.ts';
import bogChoir from './_reading-3.ts';
import flyingCow from './_reading-4.ts';
import lastTrain from './_reading-5.ts';
import sayBoo from './_reading-6.ts';
import homeStartRound from './_home-start-variants.ts';
import crocDentist from './_api-form-play-1.ts';
import elementsGone21 from './_elements-gone2-1.ts';
import elementsGone22 from './_elements-gone2-2.ts';
import elementsGone23 from './_elements-gone2-3.ts';
import elementsGone24 from './_elements-gone2-4.ts';
import pagesFiles4Variants from './_pages-files4-variants.ts';
import routerPages from './router-pages.ts';
import sharedFunctions1 from './_shared-functions-1.ts';
import sharedPages41 from './_shared-pages4-1.ts';
import sharedWidget21 from './_shared-widget2-1.ts';
import sharedApps23 from './_shared-apps2-3.ts';
import sharedGodVariants from './_shared-god-variants.ts';
import sharedSpaceDebug from './_shared-space-debug.ts';
import buildShared from './build-shared.ts';
import buildComponents from './build-components.ts';
import buildElements from './build-elements.ts';
import buildStorage from './build-storage.ts';
import conceptsAsync from './concepts-async.ts';
import conceptsComputed from './concepts-computed.ts';
import conceptsConditionals from './concepts-conditionals.ts';
import conceptsEvents from './concepts-events.ts';
import conceptsLists from './concepts-lists.ts';
import conceptsState from './concepts-state.ts';
import conceptsStyling from './concepts-styling.ts';
import contributingCi from './contributing-ci.ts';
import contributingDevSetup from './contributing-dev-setup.ts';
import contributingFirstPr from './contributing-first-pr.ts';
import contributingImproveTheDocs from './contributing-improve-the-docs.ts';
import contributingSpecsAndRules from './contributing-specs-and-rules.ts';
import home from './home.ts';
import howItWorks from './how-it-works.ts';
import howItWorksCompiler from './how-it-works-compiler.ts';
import howItWorksLazyChunks from './how-it-works-lazy-chunks.ts';
import howItWorksPayload from './how-it-works-payload.ts';
import howItWorksNativeTargets from './how-it-works-native-targets.ts';
import howItWorksResuming from './how-it-works-resuming.ts';
import howItWorksStateGraph from './how-it-works-state-graph.ts';
import howItWorksTheBigIdea from './how-it-works-the-big-idea.ts';
import linksNavigateR64 from './_links-navigate-r6-4.ts';
import linksDiffersR63 from './_links-differs-r6-3.ts';
import pagesFilesR62 from './_pages-files-r6-2.ts';
import pagesTreeArt2 from './_pages-tree-art-2.ts';
import linksCaddieClean1 from './_links-caddie-clean-1.ts';
import middlewareGatePlayground from './_middleware-gate-playground.ts';
import referenceCli from './reference-cli.ts';
import reference from './reference.ts';
import routerApiRoutes from './router-api-routes.ts';
import routerData from './router-data.ts';
import routerDatabases from './router-databases.ts';
import routerDeployingCloudflare from './router-deploying-cloudflare.ts';
import routerLinks from './router-links.ts';
import routerMiddleware from './router-middleware.ts';
import site from './site.ts';
import startMigrate from './start-migrate.ts';
import startNewApp from './start-new-app.ts';
import startReadingTsui from './start-reading-tsui.ts';
import toolingDiagnostics from './tooling-diagnostics.ts';
import toolingEditorSetup from './tooling-editor-setup.ts';
import toolingTesting from './tooling-testing.ts';
import toolingTypeChecking from './tooling-type-checking.ts';
import type { PageSound, PageSounds } from './types.ts';

export { THINGS } from './things.ts';
export type * from './types.ts';

export const PAGES: readonly PageSounds[] = [
	homeFlightMaps,
	midnightCatch,
	oneMoreScoop,
	bogChoir,
	flyingCow,
	lastTrain,
	sayBoo,
	homeStartRound,
	linksNavigateR64,
	linksDiffersR63,
	pagesFilesR62,
	pagesTreeArt2,
	linksCaddieClean1,
	middlewareGatePlayground,
	site,
	home,
	conceptsState,
	conceptsEvents,
	conceptsComputed,
	conceptsConditionals,
	conceptsLists,
	conceptsStyling,
	conceptsAsync,
	buildElements,
	buildComponents,
	buildStorage,
	buildShared,
	sharedFunctions1,
	sharedPages41,
	sharedWidget21,
	sharedApps23,
	sharedGodVariants,
	sharedSpaceDebug,
	startReadingTsui,
	toolingDiagnostics,
	toolingTesting,
	toolingEditorSetup,
	toolingTypeChecking,
	routerApiRoutes,
	routerData,
	routerDatabases,
	routerDeployingCloudflare,
	routerLinks,
	routerMiddleware,
	howItWorks,
	howItWorksCompiler,
	howItWorksLazyChunks,
	howItWorksPayload,
	howItWorksResuming,
	howItWorksNativeTargets,
	howItWorksStateGraph,
	howItWorksTheBigIdea,
	startNewApp,
	startMigrate,
	elementsGone21,
	elementsGone22,
	elementsGone23,
	elementsGone24,
	pagesFiles4Variants,
	routerPages,
	crocDentist,
	referenceCli,
	reference,
	contributingCi,
	contributingDevSetup,
	contributingFirstPr,
	contributingImproveTheDocs,
	contributingSpecsAndRules,
];

export type SoundEntry = PageSound & { readonly page: string };

/** Every page's entries, each carrying its page. */
export const SOUND_ENTRIES: readonly SoundEntry[] = PAGES.flatMap(({ page, sounds }) =>
	sounds.map((entry) => ({ ...entry, page })),
);

/** The take each event plays where a page picked one; the sound rounds show it as picked. */
export const PICKED_TAKES: Readonly<Record<string, string>> = Object.fromEntries(
	SOUND_ENTRIES.flatMap((entry) =>
		'fx' in entry && entry.take !== undefined ? [[entry.fx, [entry.take].flat().join('+')]] : [],
	),
);

/** The docs page an entry's example is on: its own page, or for an every-page entry the page of another entry with its example. */
export function homeOf(entry: SoundEntry): string | undefined {
	if (entry.page !== '*') return entry.page;
	const example = 'example' in entry ? entry.example : undefined;
	return SOUND_ENTRIES.find((other) => other.page !== '*' && 'example' in other && other.example === example)?.page;
}
