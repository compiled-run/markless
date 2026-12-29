import type { FactoryLocal } from './shared-factory-locals.ts';
import type { DeviceTargetFacts } from '../../artifacts.ts';
import type { BuildTarget } from '@markless/serializer/native-device';
import type { ClassDeclaration, ClassExpression, FunctionDeclaration, Node } from '@markless/yuku/yuku';
import type { SourceSpan } from '../../diagnostics.ts';
import type {
	NativeFactCollectors,
	SemanticComponent,
	SemanticModuleConstant,
	SemanticModuleFunction,
	SemanticComponentPropDeclaration,
	SemanticComponentEdge,
	SemanticBehavior,
	SemanticElementHandleBinding,
	SemanticElementHandleIdref,
	SemanticElementRosterCount,
	SemanticElementRosterPosition,
	SemanticEvent,
	SemanticGraphAlias,
	SemanticGraphBinding,
	SemanticGraphDependency,
	SemanticGraphDiagnostic,
	ModuleGraphInterfaceArtifact,
	SemanticModuleImport,
	SemanticSharedDefinition,
	SemanticStateClassInstance,
	SemanticSharedCallbackBinding,
	SemanticSharedCallbackInvocation,
	SemanticSharedInstance,
	SemanticSyncPolicyConstant,
	SemanticHostNode,
	SemanticKeyedRepeat,
	SemanticLocalBinding,
	SemanticLocalDeclaration,
	SemanticMarkupArtifact,
	SemanticOverlay,
	SemanticBranchArm,
	SemanticBranchSite,
	SemanticStateRead,
	SemanticStateWrite,
	ModuleFunctionWrites,
	SemanticTemplateBindingTarget,
	SemanticTemplateRead,
	SemanticRowLocalReads,
} from '../../artifacts.ts';
import type { FrameworkApiName } from './imports.ts';
import type { ComputedBody } from './storage-lookup.ts';
import type { StyleConstResolver } from './style-object.ts';
import { NATIVE_FACTS, nativeFactsHandle, type NativeFactsHandle } from './native-facts-flag.ts';
import { moduleSemantics, type ModuleSemantics } from './shared-ast.ts';

export type ArmGuard =
	| { readonly kind: 'if'; readonly test: Node; readonly holds: boolean }
	| { readonly kind: 'case'; readonly discriminant: Node; readonly test: Node }
	| {
			readonly kind: 'default';
			readonly discriminant: Node;
			readonly tests: ReadonlyArray<Node>;
	  };

export type MutableSemanticGraphArtifact = {
	passId: 'tsrx-semantic-graph';
	filename: string;
	moduleId: string;
	moduleFunctions?: SemanticModuleFunction[];
	moduleConstants?: SemanticModuleConstant[];
	components: SemanticComponent[];
	componentPropBindings: SemanticComponentPropDeclaration[];
	pageQueryInPlace?: true;
	authoredTexts?: import('../../authored-positions.ts').AuthoredTexts;
	responseStatements?: ReadonlyArray<import('../../artifacts.ts').SemanticResponseStatement>;
	awaitedInBody?: ReadonlyArray<import('../../artifacts.ts').AwaitedInBody>;
	markupOutsideComponents?: ReadonlyArray<import('../../artifacts.ts').SemanticGraphDiagnostic>;
	bodyStateChanges?: import('../../artifacts.ts').SemanticGraphArtifact['bodyStateChanges'];
	componentEdges: SemanticComponentEdge[];
	moduleImports: SemanticModuleImport[];
	importOrder?: string[];
	deviceObjects?: ReadonlyArray<import('../../artifacts.ts').SemanticDeviceObject>;
	webDeviceEdits?: ReadonlyArray<{
		readonly start: number;
		readonly end: number;
		readonly text: string;
	}>;
	buildResultCalls?: ReadonlyArray<import('../../artifacts.ts').BuildResultCall>;
	graphBindings: SemanticGraphBinding[];
	sharedDefinitions: SemanticSharedDefinition[];
	sharedInstances: SemanticSharedInstance[];
	composedSharedInstances: SemanticSharedInstance[];
	sharedCallbackInvocations: SemanticSharedCallbackInvocation[];
	sharedCallbackBindings: SemanticSharedCallbackBinding[];
	hostNodes: SemanticHostNode[];
	keyedRepeats: SemanticKeyedRepeat[];
	events: SemanticEvent[];
	syncPolicyConstants: SemanticSyncPolicyConstant[];
	behaviors: SemanticBehavior[];
	overlays: SemanticOverlay[];
	elementHandleBindings: SemanticElementHandleBinding[];
	elementHandleIdrefs: SemanticElementHandleIdref[];
	// Assigned only when a module has one, so an artifact without the shape keeps
	// the exact key set it had before roster positions existed.
	elementRosterPositions?: SemanticElementRosterPosition[];
	elementRosterCounts?: SemanticElementRosterCount[];
	localBindings: SemanticLocalBinding[];
	localDeclarations: SemanticLocalDeclaration[];
	aliases: SemanticGraphAlias[];
	stateReads: SemanticStateRead[];
	templateReads: SemanticTemplateRead[];
	rowLocalReads?: SemanticRowLocalReads[];
	stateWrites: SemanticStateWrite[];
	importedFunctionWriteRequests?: string[];
	asyncBoundaries: Array<{
		readonly id: string;
		readonly anchorOrder: number;
		readonly parentBoundaryId?: string;
		readonly parentBoundaryArm?: number;
		readonly componentName?: string;
		/** The name `@catch (name)` binds the rejection to. */
		readonly errorName?: string;
		errorGraphNodeId?: string;
		readonly gateGraphNodeId?: string;
		readonly waitsForInner?: true;
		/** Where the `@try` keyword is written. */
		readonly keywordSpan?: SourceSpan;
	}>;
	branchSites: SemanticBranchSite[];
	callbackTests?: import('../../artifacts.ts').SemanticGraphArtifact['callbackTests'];
	servedValueReads?: import('../../artifacts.ts').SemanticServedValueRead[];
	markup: SemanticMarkupArtifact;
	diagnostics: SemanticGraphDiagnostic[];
	moduleGraphInterface: ModuleGraphInterfaceArtifact;
};

/**
 * An IDREF reference seen during the walk, before the graph knows whether its
 * handle is ever bound. `boundHostNodeId` is exactly what the walk cannot know
 * yet - `el={handle}` may appear later in the file - so it is missing here and
 * supplied by the resolution pass, which is also where a never-bound handle
 * becomes an error instead of a record.
 */
export type PendingElementHandleIdref = Omit<
	SemanticElementHandleIdref,
	'boundHostNodeId' | 'handleGraphNodeId' | 'order'
> & {
	/** The factory or component that declared the handle: two families in one module may each declare one name. */
	readonly declaringScope?: string;
};

/** An `aria-busy` the author wrote on a host element, static or bound. */
export type AuthoredAriaBusy = { readonly hostNodeId: string; readonly sourceSpan?: SourceSpan };

/** A `<form>` with no spread, what its written method may be, and the `@try` in its own markup whose `@catch` would take its failure. */
export type FormCandidate = {
	readonly hostNodeId: string;
	readonly mayPost: boolean;
	readonly mayGet: boolean;
	readonly catchBoundaryId?: string;
	readonly componentName?: string;
	readonly sourceSpan?: SourceSpan;
	/** A `target`, `rel="external"` or another site's `action` asks for the browser's own submit. */
	readonly leavesByDesign?: true;
};

/** What an imported name, or a member of an imported namespace, stands for. */
export type ImportedExport = {
	readonly type: 'ImportedExport';
	readonly source: string;
	readonly name: string;
	/** The members read below it. */
	readonly path: ReadonlyArray<string>;
};

export type AssignedClassInstance = SemanticStateClassInstance & {
	/** The class when this module declares it, or the export it is imported as. */
	readonly declaration: ClassDeclaration | ClassExpression | ImportedExport | null;
};

export type WalkState = {
	readonly filename: string;
	readonly moduleId: string;
	readonly source: string;
	/**
	 * yuku's semantic tables for this file: the scopes, the bindings each scope
	 * declares, and every identifier use resolved to the binding it refers to.
	 * A collector that needs to know whether two identifiers are the same
	 * binding should ask this instead of comparing names, which cannot tell a
	 * shadowed local from the graph state it shadows.
	 *
	 * Analysis is a second pass over the source, so it is deferred: a walk that
	 * never asks never pays for it, and a walk that asks twice pays once.
	 */
	readonly semantic: () => ModuleSemantics;
	readonly graph: MutableSemanticGraphArtifact;
	readonly frameworkApiImports: ReadonlyMap<string, FrameworkApiName>;
	readonly importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	readonly importedModuleConstants: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
	readonly importedFunctionWrites: Readonly<Record<string, ModuleFunctionWrites>>;
	/** The router renders this module's default export as a page, so that component's props never change in the browser. */
	readonly routeRoot: boolean;
	readonly nativeFacts: NativeFactsHandle | null;
	/** What this build compiles for; `@markless/device` and `platform` fold to its constants. */
	readonly target: BuildTarget;
	/** `@if` chains the target's constants decide, and the arm each keeps (null: none). */
	readonly foldedIfs: Map<Node, number | null>;
	/** The target-constant analysis when this build passed it; absent in the browser's in-page compiler. */
	readonly deviceTarget: DeviceTargetFacts | null;
	/** `{expr}` containers whose value the target's constants decide, as the text they render. */
	readonly foldedTexts: Map<Node, string>;
	/** Values that share one text: the first carries the joined text's computed, the rest null, and they ship nothing. */
	readonly joinedTexts: Map<
		Node,
		{
			readonly graphNodeId: string;
			readonly source: string;
			readonly armHoles: NonNullable<SemanticTemplateRead['armHoles']>;
		} | null
	>;
	/** `<textarea>{text}</textarea>` elements whose own handler writes what the text shows, so the text is their value. */
	readonly valueTextareas: Set<Node>;
	/** Props the host provides only while rendering on the server, by component export. */
	readonly serverOnlyProps: ReadonlyArray<{
		readonly exportName: string;
		readonly propName: string;
	}>;
	readonly hostIds: WeakMap<object, string>;
	/** Cancels in event callback props the compiler cannot place, refused once the walk knows the child hands that prop to an event. */
	readonly relayCancelRefusals: Array<{
		readonly childComponentName: string;
		readonly importSource?: string;
		readonly propName: string;
		readonly diagnostic: SemanticGraphDiagnostic;
	}>;
	/** The host element each host sits directly inside, in its component's own markup. */
	readonly hostParents: Map<string, string>;
	/** Components whose own markup holds an `attach`. */
	readonly attachComponentNames: Set<string>;
	readonly rowAttachComponentNames: Set<string>;
	readonly behaviorCallbackComponentNames: Set<string>;
	/** Template values already refused at their use site; the walk must not treat them as markup again. */
	readonly handledTemplateValues: WeakSet<object>;
	/** The functions refused for a missing `@` before their `{`. */
	componentsWithoutBlock?: ReadonlySet<string>;
	/** Analyzer symbol id of each state() declaration whose initializer holds a class instance, to its graph binding id. */
	readonly stateClassBindings: Map<number, string>;
	/** Where each name starts whose declaration made state, a computed, a handle, a shared value or an alias of one. */
	readonly graphDeclarations: Set<number>;
	/** The class instances written to a state after it is created, by the state's graph node id. */
	readonly assignedClassInstances: Map<string, ReadonlyArray<AssignedClassInstance>>;
	currentComponentName: string | null;
	currentComponentId: string | null;
	/** Where the walked component's body starts: an offset its own names resolve from. */
	currentComponentBodyStart: number | null;
	/** The <style> scope class of the component being walked; every class this component writes carries it. */
	currentStyleScopeClass: string | null;
	currentBranchScopeIds: string[];
	/** The `branch-site:` ids of the @if/@switch blocks enclosing the walk, outermost first. */
	currentBranchSiteIds: string[];
	currentBranchArms: SemanticBranchArm[];
	currentKeyedRepeatScopeIds: string[];
	/** Source span of each keyed repeat's item declaration, by repeat id. */
	readonly keyedRepeatItemSpans: Map<string, { readonly start: number; readonly end: number }>;
	/** The `index` identifier and collection expression of each keyed repeat that declares an index, by repeat id. */
	readonly keyedRepeatIndexes: Map<string, { readonly index: Node; readonly collection: Node }>;
	/** Where the node being walked starts. */
	walkedAt: number | null;
	currentHostNodeId: string | null;
	// Set while walking a branch arm's own body. `hostNodeId` is the enclosing
	// host at arm entry: a read still seeing it has no host of its own inside
	// the arm, so hosting it there would erase the sibling arm's markers.
	currentArmScope: { readonly branchSiteId: string; readonly hostNodeId: string | null } | null;
	// The conditions every enclosing @if/@switch arm needs to hold, outermost first.
	currentArmGuards: ArmGuard[];
	/** Statements written directly in an @if/@switch arm body, where a state() is arm-local. */
	readonly armBodyStatements: WeakSet<object>;
	// Set while walking a component edge's children; `hostNodeId` is the enclosing
	// host at entry. A read still seeing it is projected into the child.
	currentProjectionScope: {
		readonly componentEdgeId: string;
		readonly hostNodeId: string | null;
		/** The arms open where the component is written: text inside its content belongs to it, not to them. */
		readonly armScope: WalkState['currentArmScope'];
		readonly asyncBoundaryId: string | null;
	} | null;
	currentTextTarget: SemanticTemplateBindingTarget | null;
	currentAsyncBoundaryId: string | null;
	// Arm index inside the current boundary: 0 = @try, 1 = @pending, 2 = @catch.
	currentAsyncBoundaryArm: number | null;
	// The enclosing host at the current boundary's entry, the async twin of `currentArmScope.hostNodeId`.
	currentAsyncArmHostNodeId: string | null;
	// The nearest `@try` with a `@catch` whose @try arm holds the current node.
	currentCatchBoundaryId: string | null;
	currentSharedDefinitionId: string | null;
	/** What the shared() factory being walked declares. */
	currentFactoryLocals: ReadonlyMap<string, FactoryLocal>;
	// 'branch' is a plain `if` statement in the body; 'arm' is an @if/@switch arm, where a state() can be arm-local.
	currentCreationSite: 'computed' | 'handler' | 'helper' | 'branch' | 'arm' | 'loop' | 'row' | null;
	currentFunctionSite: 'computed' | 'handler' | 'helper' | null;
	deferredComputedWrites: DeferredComputedWrite[];
	pendingElementHandleIdrefs: PendingElementHandleIdref[];
	repeatCollectionSpans: Map<string, SourceSpan>;
	authoredAriaBusy: AuthoredAriaBusy[];
	// aria-disabled written on a control that submits its form.
	authoredSubmitAriaDisabled: AuthoredAriaBusy[];
	forms: FormCandidate[];
	/** Elements with a `formmethod` attribute, which may submit their form with another method. */
	formMethodHosts: string[];
	/** Hidden inputs and buttons, whose bound `value` a form reset leaves as it is. */
	resetLeavesValueHosts: string[];
	/** The host element each component edge sits inside, in its parent's own markup. */
	edgeHosts: Map<string, string>;
	currentHelperCall: HelperStateCallSite | null;
	helperFunctions: Map<string, FunctionDeclaration>;
	// `checkbox.root` -> `CheckboxRoot` for module-scope objects that hold
	// components, so a member tag can name the component every pass knows.
	memberTagTargets: Map<string, string>;
	/** The names of every component this module declares. */
	moduleComponents: ReadonlySet<string>;
	// Lazily created once per file: style attributes that reference same-file
	// consts resolve through it.
	styleConstResolver: StyleConstResolver | null;
	/** Each computed's body, read once every binding is known to work out its storage lookup. */
	readonly computedBodies: Map<
		string,
		{ readonly body: ComputedBody; readonly dependencies?: ReadonlyArray<SemanticGraphDependency> }
	>;
	pendingComputedDependencies: Array<{
		readonly graphNodeId: string;
		readonly body: Node | undefined;
		readonly sharedDefinitionId: string | null;
	}>;
	/** The graph values each state()'s unfolded initial value reads, checked once async reach is known. */
	stateInitializerReads: Array<{
		readonly graphNodeId: string;
		readonly initial: Node;
		readonly reads: ReadonlyArray<SemanticGraphDependency>;
	}>;
	componentLocalBindings: Map<
		string,
		{
			readonly declaration: SemanticLocalDeclaration;
			readonly initializerNode?: Node;
		}
	>;
	/** Component-local binding id per `start:end` of the use that resolves to it. */
	resolvedComponentLocalBindingsBySpan: Map<string, string>;
	walk: SemanticGraphWalk | null;
	nextComponentEdgeId: number;
	nextBranchId: number;
	nextHostId: number;
	nextEventId: number;
	nextBoundaryId: number;
	/** The boundary each `@catch (error, reset)` reset binding resets, by the binding's declaration offset. */
	catchResetBoundaries: Map<number, string>;
	/** The boundary each `@catch (error)` error binding names, by the binding's declaration offset. */
	catchErrorBoundaries: Map<number, string>;
	nextBranchSiteId: number;
	nextAnchorOrder: number;
};

// A write recorded inside a computed body whose target has not yet been proven
// to be graph state. Resolved after the walk, when every graph binding exists.
export type DeferredComputedWrite = {
	readonly writeIndex: number;
	readonly targetSource: string;
	readonly diagnosticInput: {
		readonly source: string;
		readonly target: string;
		readonly targetSpan?: SourceSpan;
		readonly filename: string;
	};
	readonly sharedDefinitionId: string | null;
	readonly componentName: string | null;
};

export type SemanticGraphWalk = (node: Node | null | undefined, state: WalkState) => void;

export function createMutableSemanticGraphArtifact(
	filename: string,
	moduleId: string,
): MutableSemanticGraphArtifact {
	return {
		passId: 'tsrx-semantic-graph',
		filename,
		moduleId,
		components: [],
		componentPropBindings: [],
		componentEdges: [],
		moduleImports: [],
		graphBindings: [],
		sharedDefinitions: [],
		sharedInstances: [],
		composedSharedInstances: [],
		sharedCallbackInvocations: [],
		sharedCallbackBindings: [],
		hostNodes: [],
		keyedRepeats: [],
		events: [],
		syncPolicyConstants: [],
		behaviors: [],
		overlays: [],
		elementHandleBindings: [],
		elementHandleIdrefs: [],
		localBindings: [],
		localDeclarations: [],
		aliases: [],
		stateReads: [],
		templateReads: [],
		stateWrites: [],
		asyncBoundaries: [],
		branchSites: [],
		markup: { root: null, chunks: [] },
		moduleGraphInterface: {
			passId: 'module-graph-interface',
			filename,
			moduleId,
			exports: [],
			render: { version: 1, components: [] },
		},
		diagnostics: [],
	};
}

export function createWalkState(input: {
	readonly filename: string;
	readonly moduleId: string;
	readonly source: string;
	readonly graph: MutableSemanticGraphArtifact;
	readonly frameworkApiImports: ReadonlyMap<string, FrameworkApiName>;
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	readonly importedModuleConstants?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
	readonly importedFunctionWrites?: Readonly<Record<string, ModuleFunctionWrites>>;
	readonly serverOnlyProps?: ReadonlyArray<{
		readonly exportName: string;
		readonly propName: string;
	}>;
	readonly routeRoot?: boolean;
	readonly nativeFacts?: NativeFactCollectors;
	readonly target?: BuildTarget;
	readonly deviceTargetFacts?: DeviceTargetFacts;
	/** Overridable so a test can observe when analysis is requested. */
	readonly analyzeSemantics?: (source: string, filename: string) => ModuleSemantics;
}): WalkState {
	const analyzeSemantics = input.analyzeSemantics ?? moduleSemantics;
	let semanticView: ModuleSemantics | undefined;
	return {
		filename: input.filename,
		moduleId: input.moduleId,
		source: input.source,
		semantic: () => (semanticView ??= analyzeSemantics(input.source, input.filename)),
		graph: input.graph,
		frameworkApiImports: input.frameworkApiImports,
		importedModuleInterfaces: input.importedModuleInterfaces ?? {},
		importedModuleConstants: input.importedModuleConstants ?? {},
		importedFunctionWrites: input.importedFunctionWrites ?? {},
		serverOnlyProps: input.serverOnlyProps ?? [],
		routeRoot: input.routeRoot === true,
		nativeFacts: NATIVE_FACTS ? nativeFactsHandle(input.nativeFacts) : null,
		target: input.target ?? 'web',
		foldedIfs: new Map(),
		deviceTarget: input.deviceTargetFacts ?? null,
		foldedTexts: new Map(),
		joinedTexts: new Map(),
		valueTextareas: new Set(),
		hostIds: new WeakMap<object, string>(),
		relayCancelRefusals: [],
		hostParents: new Map(),
		attachComponentNames: new Set(),
		rowAttachComponentNames: new Set(),
		behaviorCallbackComponentNames: new Set(),
		handledTemplateValues: new WeakSet<object>(),
		stateClassBindings: new Map(),
		graphDeclarations: new Set(),
		assignedClassInstances: new Map(),
		currentComponentName: null,
		currentComponentId: null,
		currentComponentBodyStart: null,
		currentStyleScopeClass: null,
		currentBranchScopeIds: [],
		currentBranchSiteIds: [],
		currentBranchArms: [],
		currentKeyedRepeatScopeIds: [],
		walkedAt: null,
		keyedRepeatItemSpans: new Map(),
		keyedRepeatIndexes: new Map(),
		currentHostNodeId: null,
		currentArmScope: null,
		currentArmGuards: [],
		armBodyStatements: new WeakSet<object>(),
		currentProjectionScope: null,
		currentTextTarget: null,
		currentAsyncBoundaryId: null,
		currentAsyncBoundaryArm: null,
		currentAsyncArmHostNodeId: null,
		currentCatchBoundaryId: null,
		currentSharedDefinitionId: null,
		currentFactoryLocals: new Map(),
		currentCreationSite: null,
		currentFunctionSite: null,
		deferredComputedWrites: [],
		pendingElementHandleIdrefs: [],
		repeatCollectionSpans: new Map(),
		authoredAriaBusy: [],
		authoredSubmitAriaDisabled: [],
		forms: [],
		formMethodHosts: [],
		resetLeavesValueHosts: [],
		edgeHosts: new Map(),
		currentHelperCall: null,
		helperFunctions: new Map(),
		memberTagTargets: new Map(),
		moduleComponents: new Set(),
		styleConstResolver: null,
		computedBodies: new Map(),
		pendingComputedDependencies: [],
		stateInitializerReads: [],
		componentLocalBindings: new Map(),
		resolvedComponentLocalBindingsBySpan: new Map(),
		walk: null,
		nextComponentEdgeId: 0,
		nextBranchId: 0,
		nextHostId: 0,
		nextEventId: 0,
		nextBoundaryId: 0,
		catchResetBoundaries: new Map(),
		catchErrorBoundaries: new Map(),
		nextBranchSiteId: 0,
		nextAnchorOrder: 0,
	};
}

export type ModuleScopeDeclarationNode = Node;

export type HelperStateCallSite = {
	readonly componentName: string;
	readonly localName: string;
	readonly helperName: string;
};
