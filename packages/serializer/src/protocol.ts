import { ASYNC_BOUNDARY_ARM } from './async-boundary-arm.ts';
import type { SerializedRecord } from './value/value.ts';
import {
	ASYNC_PROTOCOL_VERSION,
	PROTOCOL_EVENT_ACTION_KIND,
	PROTOCOL_IDLE_EVENT_NAME,
	PROTOCOL_VISIBLE_EVENT_NAME,
	protocolStateVersion,
	STORAGE_PROTOCOL_VERSION,
} from './protocol/constants.ts';

export {
	ASYNC_BOUNDARY_ARM,
	ASYNC_PROTOCOL_VERSION,
	PROTOCOL_EVENT_ACTION_KIND,
	PROTOCOL_IDLE_EVENT_NAME,
	PROTOCOL_VISIBLE_EVENT_NAME,
	protocolStateVersion,
	STORAGE_PROTOCOL_VERSION,
};
export {
	PROTOCOL_CONTAINER_END_COMMENT,
	PROTOCOL_CONTAINER_START_COMMENT,
	PROTOCOL_LOCATOR_PATHS_ATTRIBUTE,
	PROTOCOL_PROP_GRAPH_NODE_PREFIX,
	PROTOCOL_PROPS_GRAPH_NODE_ID,
	protocolInstancePath,
	PROTOCOL_PAGE_SPACE_ID_PREFIXES,
	protocolInstanceQualifies,
	protocolInstanceSegment,
	protocolProjectionSegment,
	protocolRowSegment,
} from './protocol/constants.ts';
export { PROTOCOL_CONTAINER_HOST_NODE_ID, PROTOCOL_ROWS_START_COMMENT } from './protocol/page-markers.ts';
export { isDomPropertyBinding, isElementProperty, isFieldProperty } from './protocol/dom-properties.ts';
// The comment in front of a text: it keeps `{children}` and the text beside it two text nodes, and one with a name finds its text again.
export const protocolTextMark = (mark = ''): string => `<!--${mark}-->`;
export {
	PROTOCOL_STATE_PATCH_SCRIPT_TYPE,
	PROTOCOL_STREAMED_ARM_SCRIPT_TYPE,
} from './protocol/stream-scripts.ts';
export {
	protocolBoundSymbolBase,
	protocolBoundSymbolBaseEnd,
	protocolBoundSymbolPrefix,
	protocolBoundSymbolSegment,
} from './protocol/constants.ts';
export {
	PROTOCOL_DECLARATIVE_SHADOW_ROOT_ATTRIBUTE,
	PROTOCOL_RAW_TEXT_TAGS,
	PROTOCOL_TEMPLATE_CONTENT_TAG,
} from './protocol/detached-content.ts';
export {
	constantSyncPolicyCode,
	formatEventHostEntries,
	IN_PLACE_GET_POLICY,
	IN_PLACE_POST_OR_GET_POLICY,
	IN_PLACE_SUBMIT_POLICY,
	isInPlaceSubmitPolicy,
	parseEventHostEntries,
	PROTOCOL_EVENT_HOST_ATTRIBUTE,
	PROTOCOL_EVENT_HOST_DELEGATED_REF,
	PROTOCOL_EVENT_HOST_ENTRY_SEPARATOR,
	PROTOCOL_EVENT_HOST_POLICY_SEPARATOR,
	PROTOCOL_EVENT_HOST_REF_SEPARATOR,
	PROTOCOL_SYNC_POLICY_TABLE_TYPE,
	syncPolicyNeverActs,
	type ProtocolConstantSyncPolicyCode,
	type ProtocolEventHostEntry,
} from './protocol/event-host.ts';

export const PROTOCOL_SHARED_SCOPES = ['app', 'container', 'subtree'] as const;
export type ProtocolSharedScope = (typeof PROTOCOL_SHARED_SCOPES)[number];

export type ProtocolAsyncBoundaryArm = (typeof ASYNC_BOUNDARY_ARM)[keyof typeof ASYNC_BOUNDARY_ARM];

/**
 * Where an element sits below the node an address starts from, one step per
 * level. A step counts the parent's element children, and each @if, @switch or
 * @try block as one (its start comment, content and end comment together). Text
 * never counts, since adjacent text merges and an empty value renders no node,
 * so the server's HTML and a client-built tree read the same. A negative step
 * counts back from the end: -1 is the last.
 */
export type ProtocolElementAddress = ReadonlyArray<number>;

export type ProtocolSyncPolicyCondition =
	| {
			readonly type: 'and';
			readonly conditions: ReadonlyArray<ProtocolSyncPolicyCondition>;
	  }
	| {
			readonly type: 'or';
			readonly conditions: ReadonlyArray<ProtocolSyncPolicyCondition>;
	  }
	| {
			readonly type: 'not';
			readonly condition: ProtocolSyncPolicyCondition;
	  }
	| {
			readonly type: 'graph-truthy';
			readonly graphNodeId: string;
			readonly path?: ReadonlyArray<string>;
			/** When present, the read must equal this value rather than be truthy. */
			readonly equals?: string | number | boolean | null;
	  }
	| {
			readonly type: 'constant-truthy';
			readonly value: unknown;
	  }
	| {
			readonly type: 'event-equals';
			readonly field: string;
			readonly value: unknown;
	  }
	| {
			/**
			 * The submit event is a same-origin submit in this tab with one of `methods` (`post` when absent): the runtime sends a
			 * POST in place, and follows a GET as a link to its address.
			 */
			readonly type: 'submits-in-place';
			readonly methods?: ReadonlyArray<ProtocolInPlaceMethod>;
	  };

export type ProtocolInPlaceMethod = 'post' | 'get';

export type ProtocolSyncPolicyBranch = {
	readonly when: ProtocolSyncPolicyCondition;
	readonly actions: ReadonlyArray<'preventDefault' | 'stopPropagation'>;
};

export type ProtocolSyncPolicy =
	| ProtocolSyncPolicyBranch
	| {
			readonly branches: ReadonlyArray<ProtocolSyncPolicyBranch>;
	  };

export type ProtocolEventActionKind =
	(typeof PROTOCOL_EVENT_ACTION_KIND)[keyof typeof PROTOCOL_EVENT_ACTION_KIND];

export type ProtocolEventAction = {
	readonly kind: typeof PROTOCOL_EVENT_ACTION_KIND.externalDelegate;
	readonly owner: string;
};

export type ProtocolEventRecord = {
	readonly hostNodeId: string;
	readonly eventName: string;
	readonly syncPolicy?: ProtocolSyncPolicy;
	readonly symbolIds: ReadonlyArray<string>;
	readonly action?: ProtocolEventAction;
	/** The element sits in a child this record's component spread its props onto, so that component's instance is one edge above the host. */
	readonly forwarded?: true;
} & ProtocolSubmitEventFacts;

/** On a submit event record: a control that submits this form has an author-written aria-disabled, so a submitting form marks no control. */
export type ProtocolSubmitEventFacts = {
	readonly authoredSubmitAriaDisabled?: true;
	/**
	 * A form with no submit handler that the runtime sends in place, and what a successful send does to its fields:
	 * `reset` shows the fresh form a reload would, `keep` leaves a form whose fields are bound to state as it is.
	 * `navigate`: a form no POST is sent in place from, whose GET submits are followed in place as a link.
	 */
	readonly inPlaceSubmit?: ProtocolInPlaceSubmit;
};

export type ProtocolInPlaceSubmit = 'reset' | 'keep' | 'navigate';

export function protocolEventActionKind(
	record: Pick<ProtocolEventRecord, 'action'>,
): ProtocolEventActionKind {
	return record.action?.kind ?? PROTOCOL_EVENT_ACTION_KIND.event;
}

export function protocolEventDispatchesMarkless(
	record: Pick<ProtocolEventRecord, 'action'>,
): boolean {
	return protocolEventActionKind(record) === PROTOCOL_EVENT_ACTION_KIND.event;
}

export type ProtocolStatePayload = {
	readonly version: typeof ASYNC_PROTOCOL_VERSION | typeof STORAGE_PROTOCOL_VERSION;
	readonly cells: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly name: string;
		readonly valueKind: 'scalar' | 'object' | 'array' | 'unknown';
		readonly value?: unknown;
		// Live-value channel (need 14): CSR mounts seed cells (page props) whose
		// value never crosses HTML, so it travels as-is instead of a serialized
		// envelope. Hosts serving a payload script must envelope-encode these via
		// serializeRuntimeStateCells first — payload decoding rejects the field.
		readonly directValue?: unknown;
	}>;
	readonly computed: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly name: string;
		readonly async: boolean;
		// Sync computeds only: the update symbol that recomputes this node on resume.
		readonly deriveSymbolId?: string;
		// The render's derived value, served only where resume reads it before a dependency write (a handler, a flipped arm or a keyed @for) and never for a module constant.
		readonly value?: unknown;
		// The same value on the live channel cells use: a CSR mount hands it over
		// in memory, so it never needs an envelope. Never served — payload
		// decoding rejects it exactly as it rejects a cell's.
		readonly directValue?: unknown;
		readonly dependencies?: ReadonlyArray<{
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
			// Text only: the element showing it writes this state from its own handler, so it reads as written while the rest stays matched.
			readonly writtenByControl?: true;
			// Only in a component that renders itself, whose symbols no edge binds: the read of its own prop this dependency answers.
			readonly reads?: {
				readonly graphNodeId: string;
				readonly path: ReadonlyArray<string>;
			};
		}>;
		readonly snapshot?:
			| {
					readonly status: 'idle';
					readonly version: 0;
			  }
			| {
					readonly status: 'pending';
					readonly version: number;
					readonly key: unknown;
			  }
			| {
					readonly status: 'fulfilled';
					readonly version: number;
					readonly key: unknown;
					readonly value: unknown;
			  }
			| {
					readonly status: 'rejected';
					readonly version: number;
					readonly key: unknown;
					readonly error: unknown;
			  };
		// A roster derive only: the host-id prefix of the component that declared it,
		// which its symbol-space id cannot spell once a module holds several components.
		readonly hostScope?: string;
		// Only subscriptions and other such computeds read it, so resume re-derives it
		// when it is read rather than on every dependency write.
		readonly deriveOnRead?: true;
		// Async only: some reader pairs this value with an input of its key, so the page loads matched values.
		readonly holds?: true;
		// Sync only: the nearest async values it derives from, through other sync computeds of its module.
		readonly asyncFrom?: ReadonlyArray<string>;
		// Async only: a @try's own gate over the values it shows, so it fails whenever one of them fails.
		readonly boundaryGate?: true;
	}>;
	// A shared node a component seeds from its own props. The node keeps its own
	// value (a part's write stands until the next prop moves), and these say which
	// prop reads the seed follows so a composing parent's write re-runs it.
	readonly sharedSeeds?: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly deriveSymbolId: string;
		readonly dependencies: ReadonlyArray<{
			// Where the live value is: the node to watch, and the value to re-seed from.
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
			// The read the seed's own symbol makes, which this route answers. Before
			// composition the two are the same read; composition moves the route onto
			// the parent's node and leaves this one on the child's own props.
			readonly reads: {
				readonly graphNodeId: string;
				readonly path: ReadonlyArray<string>;
			};
		}>;
	}>;
	readonly sharedDefinitions?: ReadonlyArray<{
		readonly id: string;
		readonly name: string;
		readonly exportedName: string;
		readonly scope?: ProtocolSharedScope;
		readonly version: number;
		readonly graphNodeIds: ReadonlyArray<string>;
		readonly projectionIds?: ReadonlyArray<string>;
		readonly dependencies?: ReadonlyArray<{
			readonly definitionId: string;
			readonly definitionName: string;
		}>;
		readonly returnProperties?: ReadonlyArray<
			| {
					readonly kind: 'graph';
					readonly name: string;
					readonly graphNodeId: string;
					readonly path: ReadonlyArray<string>;
			  }
			| {
					readonly kind: 'method';
					readonly name: string;
			  }
		>;
	}>;
	readonly storage?: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly key: string;
	}>;
	// Served form only: value records two or more envelopes hold, which decoding copies back into each.
	readonly sharedRecords?: ReadonlyArray<SharedRecord>;
};

/** `once`: the shared records that are one object within each copy of this one, however often it reaches them. */
export type SharedRecord = SerializedRecord & { readonly once?: ReadonlyArray<number> };

// D3 arm-relative coordinates: records inside an async boundary arm index
// from the boundary's start anchor (locator index 0 names the first element
// after it), so arms stay closed, movable, replaceable, streamable units.
// An arm locator carries no `strategy`: its record set already says arm-relative.
// Arm-scoped branch records resolve their anchors in the arm's own
// arm-branch comment census; escalated records carry no anchors.
export type ProtocolBranchContentRead = {
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
	readonly source: string;
};

/**
 * One prop a composed part's own arm-update symbol can read: the name the part
 * spells and the graph node the caller passed it. Only props with a live route
 * are listed; a name missing from the table was passed statically, so the value
 * the part mounted with is already its final one.
 */
export type ProtocolComposedGraphProp = {
	readonly name: string;
	readonly graphNodeId: string;
	readonly path?: ReadonlyArray<string>;
};

/**
 * The graph read id an arm-update symbol asks under for a minted element() id.
 *
 * A minted id is `idPrefix + handle` where the prefix is the rendered widget's
 * instance token, a seed-map value no flip can reach. The render that served the
 * arm resolves the id and files it on the branch record under this key; the
 * symbol asks for it through the read channel it already has, so the mint keeps
 * exactly one spelling. Resume matches the key as a SUFFIX of the id it is
 * handed, because a composed symbol's reads arrive with the instance path
 * prepended — that is why the key carries the namespace and not the bare handle.
 */
export function protocolElementHandleReadId(handleGraphNodeId: string): string {
	return `markless:element-handle-id|${handleGraphNodeId}`;
}

/**
 * One IDREF position naming a handle some branch arm binds. `armIndex` is the
 * arm that binds it: the attribute is earned exactly while that arm is the
 * painted one, which is the only test that also answers for an arm the render
 * already served and no flip ever re-materializes. `handleReadId` is the same
 * key the branch record's `elementHandleIds` uses.
 */
export type ProtocolBranchIdrefSite = {
	readonly hostNodeId: string;
	readonly attributeName: string;
	readonly handleReadId: string;
	readonly armIndex: number;
};

/** A state cell an arm declares: written back to `value` each time arm `arm` opens. */
export type ProtocolBranchArmSeed = {
	readonly arm: number;
	readonly graphNodeId: string;
	readonly value: unknown;
};

/**
 * Per arm, the instance segments of the components it holds, under the branch's own instance path.
 * Their computeds run only while that arm shows.
 */
export type ProtocolBranchArmComponents = ReadonlyArray<ReadonlyArray<string>>;

export type ProtocolArmBranchRecord = {
	readonly id: string;
	readonly testReads: ReadonlyArray<{
		readonly source: string;
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
	readonly contentReads?: ReadonlyArray<ProtocolBranchContentRead>;
	readonly symbolId?: string;
	readonly armTests?: ReadonlyArray<unknown>;
	readonly armSeeds?: ReadonlyArray<ProtocolBranchArmSeed>;
	readonly armComponents?: ProtocolBranchArmComponents;
	readonly declaredEmptyArms?: ReadonlyArray<number>;
	// A composed child's branch inside the arm keeps the `dom-order-comment`
	// anchors its own module counted; they name its comment text, not an index
	// into this arm's census.
	readonly startAnchor?: {
		readonly strategy: 'arm-branch-comment' | 'dom-order-comment';
		readonly index: number;
	};
	readonly endAnchor?: {
		readonly strategy: 'arm-branch-comment' | 'dom-order-comment';
		readonly index: number;
	};
	readonly armRecords?: NonNullable<ProtocolViewPayload['branches']>[number]['armRecords'];
	readonly composedInstancePath?: string;
	readonly composedGraphProps?: ReadonlyArray<ProtocolComposedGraphProp>;
};

/** Records a caller states for an element that a component it placed draws only later, in a block or a list row. */
export type ProtocolLateSpreads = Pick<ProtocolViewPayload, 'events' | 'domUpdates' | 'elementHandles'>;

export type ProtocolArmRecordSet = {
	readonly lateSpreads?: ProtocolLateSpreads;
	readonly locators: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly index: number;
		readonly tagName: string;
	}>;
	readonly events: ProtocolViewPayload['events'];
	readonly domUpdates?: ProtocolViewPayload['domUpdates'];
	readonly behaviors: ProtocolViewPayload['behaviors'];
	readonly elementHandles: ProtocolViewPayload['elementHandles'];
	readonly keyedRepeats?: ProtocolViewPayload['keyedRepeats'];
	readonly branches?: ReadonlyArray<ProtocolArmBranchRecord>;
	/** @try blocks the arm renders inside itself, anchor indexes counted from the arm start. */
	readonly asyncBoundaries?: ReadonlyArray<
		Omit<ProtocolViewPayload['asyncBoundaries'][number], 'armRecords'> & {
			readonly armRecords?: ProtocolArmRecordSet;
		}
	>;
	/** Served beside `events` sent as templates: the names the stream boot listens for. */
	readonly eventNames?: ReadonlyArray<string>;
	/** What a streamed arm's rows do to an event at the press, by the policy their `m:on` entry names. */
	readonly rowPolicies?: Readonly<Record<string, ProtocolSyncPolicy>>;
};

// A streamed arm carries its served-arm discriminator beside the record set,
// avoiding a second snapshot scan during pre-resume adoption.
export type ProtocolStreamedArmPatch = readonly [
	arm: ProtocolAsyncBoundaryArm,
	records: ProtocolArmRecordSet,
];

// The state a streamed arm adds to the shell's: its values, and the shared families its render first used.
export type ProtocolStreamedStatePatch = Pick<
	ProtocolStatePayload,
	'cells' | 'computed' | 'sharedDefinitions' | 'sharedSeeds'
>;

/**
 * Where one row-template slot's value comes from: the repeated item, a graph
 * node the page already holds, or an authored expression.
 *
 * Exactly one of the three. `itemPath` is a property path off the item the mint
 * was handed. The `graphNodeId`/`graphPath` pair is a read of the page's own
 * state - a row spelling `name={list.name}`. `source` is an authored expression
 * - `\`Edit ${row.name}\``, `format(row.at)` - that the owning component's
 * render-data reader answers for the row, under the same key the server render
 * used; `reads` names the graph nodes outside the row it reads, omitted when none.
 *
 * A row rebuilds when any slot value moves: its item changed under its key, or a
 * graph node a slot reads was written.
 */
/**
 * A `@for` key joined from fields of the row item, in order: each piece is fixed
 * text, or a path on the item whose value is written as a template literal writes it.
 */
export type ProtocolRepeatKeyParts = ReadonlyArray<string | ReadonlyArray<string>>;

export type ProtocolRowTemplateSlotValue =
	| { readonly itemPath: ReadonlyArray<string> }
	| { readonly graphNodeId: string; readonly graphPath: ReadonlyArray<string> }
	| {
			readonly source: string;
			readonly reads?: ReadonlyArray<{
				readonly graphNodeId: string;
				readonly path: ReadonlyArray<string>;
			}>;
	  };

/** A live value in a keyed repeat's `@empty` arm: the graph node it reads, at its FRAGMENT-relative path. */
export type ProtocolEmptyArmSlot = {
	readonly path: ReadonlyArray<number>;
	readonly graphNodeId: string;
	readonly graphPath: ReadonlyArray<string>;
};

/** One arm of a row's branch: its markup and slots, FRAGMENT-relative to the arm's first node. */
export type ProtocolRowTemplateArm = {
	readonly html: string;
	readonly textSlots?: ReadonlyArray<
		{
			readonly path: ReadonlyArray<number>;
			readonly fromEnd?: ReadonlyArray<number>;
		} & ProtocolRowTemplateSlotValue
	>;
	/** `fromEnd` is a row template's: the depths counted from the end because a nested list stands in front. */
	readonly attributeSlots?: ReadonlyArray<
		{
			readonly path: ReadonlyArray<number>;
			readonly fromEnd?: ReadonlyArray<number>;
			readonly name: string;
		} & ProtocolRowTemplateSlotValue
	>;
};

export type ProtocolRowTemplateBranchSlot = {
	/** Empty for a branch the row hands a component as children: it is found by its markers, wherever the component puts it. */
	readonly path: ReadonlyArray<number>;
	readonly branchId: string;
	readonly armTests?: ReadonlyArray<unknown>;
	readonly arms: ReadonlyArray<ProtocolRowTemplateArm>;
} & ProtocolRowTemplateSlotValue;

export type ProtocolViewPayload = {
	readonly lateSpreads?: ProtocolLateSpreads;
	readonly version: typeof ASYNC_PROTOCOL_VERSION;
	// Async runner transport is independent from authored boundary reads. The
	// compiler emits the dependency closure needed to reconstruct the client
	// graph; optionality preserves protocol-v1 payloads with no async runners.
	readonly asyncRunners?: Readonly<Record<string, string>>;
	readonly locators: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly strategy: 'dom-order';
		readonly index: number;
		readonly tagName: string;
	}>;
	readonly events: ReadonlyArray<ProtocolEventRecord>;
	readonly domUpdates: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly source: string;
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
		readonly target?:
			| {
					readonly kind: 'text';
					readonly prefix?: string;
					readonly suffix?: string;
					readonly trueValue?: string;
					readonly falseValue?: string;
					/**
					 * The host's child-node position of the one text node this write owns,
					 * present only when the text shares its element with other children.
					 * Negative counts back from the end: -1 is the last child node.
					 */
					readonly textNode?: number;
					/**
					 * The text node just before (`previous`) or after (`next`) the host,
					 * which this write owns when both are projected into another
					 * component's element and this module has no element around the text.
					 */
					readonly sibling?: 'previous' | 'next';
					/** The comment in front of the text this write owns, among the host's own child nodes. */
					readonly mark?: string;
			  }
			| {
					readonly kind: 'attribute';
					readonly name: string;
			  }
			| {
					readonly kind: 'property';
					readonly name: string;
			  }
			| {
					readonly kind: 'class';
					readonly trueValue?: string;
					readonly falseValue?: string;
					/** Class names every write must keep — the module's style scope, which the runtime would otherwise overwrite. */
					readonly constantClass?: string;
					/** Class names every write keeps in front of the value — a part's own style scope, which its markup writes before the class its consumer handed it. */
					readonly leadingClass?: string;
			  }
			| {
					readonly kind: 'style';
			  };
		readonly symbolId?: string;
	}>;
	readonly behaviors: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly source: string;
		readonly functionSource: string;
		readonly inputSources: ReadonlyArray<string>;
		readonly inputValues?: ReadonlyArray<unknown>;
		readonly inputGraphReads?: ReadonlyArray<{
			readonly inputIndex: number;
			readonly source: string;
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
		}>;
		readonly symbolId?: string;
		/** The behavior reads or writes page state, or an input reads it, so it runs against the page's graph. */
		readonly usesGraph?: true;
	}>;
	readonly elementHandles: ReadonlyArray<{
		readonly hostNodeId: string;
		readonly handleId: string;
		readonly name: string;
		/** Declared `element<T[]>()`: this handle names an ordered set, and a read answers an array. */
		readonly plural?: boolean;
	}>;
	readonly keyedRepeats?: ReadonlyArray<{
		readonly id: string;
		readonly parentHostNodeId: string;
		/**
		 * Where the OWNER's own markup put the rows, when `parentHostNodeId` names
		 * an element the owner never wrote: a `@for` inside a child's `{children}`
		 * renders into the element that child wraps its hole in, so the parent above
		 * is the child's, and this is the host the projecting markup sat in. Only a
		 * reader that needs the owner's own id space reads it.
		 */
		readonly ownerHostNodeId?: string;
		/**
		 * The graph instance path of the component that AUTHORED this `@for`, as
		 * composition spells it (`c<n>:`/`p<n>:` segments, outermost first).
		 *
		 * A row key is only unique within one rendered repeat, and the repeat's own
		 * path is the only thing that tells two renderings of one `@for` apart: two
		 * family roots over ONE page-level collection read a collection node in page
		 * space, so a row keyed off the collection is spelled the same by both. The
		 * mint keys a minted row's segment on this plus the row key.
		 *
		 * Pay-per-use: a repeat the root module authored itself stands at no
		 * instance and omits the field, so its record is byte-identical to what it
		 * was before this existed. Only composition writes it.
		 */
		readonly instancePath?: string;
		/**
		 * Present on a `@for` written inside another `@for`'s row. Its rows render
		 * once per enclosing row, so the browser wires one instance of this record in
		 * each enclosing row. Its own parent has no single host, so `parentHostNodeId`
		 * names the outermost enclosing repeat's parent: whatever keeps or moves that
		 * repeat's record by host keeps or moves this one with it.
		 *
		 * `parentHostPath` walks from an enclosing row's root to this repeat's parent,
		 * ROW-ROOT-relative like `rowEvents[].hostPath`; `[]` in a `rowRange` row is the
		 * element the row itself stands in. `itemPath` is present when
		 * the collection is a path on the enclosing row's item (`group.items`); the
		 * collection then reads the outermost enclosing collection with a `'*'`
		 * segment for each enclosing row (`['*', 'items']`), which reads nothing on
		 * its own and which each instance replaces with its enclosing row's index.
		 * `repeatId` is spelled as the authoring module spells it, which a row
		 * reader keys on. Composition prefixes a record's `id` and adds the same
		 * prefix to `prefix`, so the enclosing record's id is exactly
		 * `prefix + repeatId` and this record's authored id is its `id` after `prefix`.
		 *
		 * Pay-per-use: a repeat inside no other repeat omits the field.
		 */
		readonly enclosingRow?: {
			readonly repeatId: string;
			/** What composition put in front of this record's `id`; absent while it put nothing. */
			readonly prefix?: string;
			readonly parentHostPath: ProtocolElementAddress;
			readonly itemPath?: ReadonlyArray<string>;
			/**
			 * The collection is an authored expression over the enclosing rows' names and
			 * the page's graph (`cards.filter((card) => card.lane === lane.key)`), which the
			 * component's render-data reader answers in each enclosing row's scope. The
			 * collection fields then name the enclosing item, and `reads` the graph nodes
			 * outside the rows the expression reads, omitted when none.
			 */
			readonly collection?: {
				readonly componentName: string;
				readonly source: string;
				readonly reads?: ReadonlyArray<{
					readonly graphNodeId: string;
					readonly path: ReadonlyArray<string>;
				}>;
			};
			/** The parent sits in an arm of the enclosing row's `@if`/`@switch`, as on a row event: `parentHostPath` is then arm-relative. */
			readonly arm?: { readonly slot: number; readonly arm: number };
		};
		readonly collectionGraphNodeId?: string;
		readonly collectionPath: ReadonlyArray<string>;
		readonly keyPath: ReadonlyArray<string>;
		/**
		 * A key joined from the row's own fields (`` key `${line.id}:${line.size}` ``):
		 * `keyPath` is then empty and is not the key. Pay-per-use: a key that is one
		 * path on the item omits the field.
		 */
		readonly keyParts?: ProtocolRepeatKeyParts;
		/**
		 * `key i`: a row's key is its position, not a value read off the item.
		 * Pay-per-use: a repeat keyed by item data omits the field.
		 */
		readonly indexKey?: true;
		/**
		 * Rows written straight into an `@if`/`@switch` arm or an `@try`/`@pending`/
		 * `@catch` arm, with no element of the arm around them: they stand between
		 * that range's anchors, and only while `arm` is the one shown. `branchId` is
		 * the branch site or async boundary id as the authoring module spells it.
		 * Composition does not prefix it: the runtime finds the branch under the
		 * prefix this record's `id` carries. `beside` says the arm holds more than
		 * the rows. Pay-per-use: an arm of only the rows omits it.
		 */
		readonly branchArm?: { readonly branchId: string; readonly arm: number; readonly beside?: true };
		readonly itemName: string;
		/**
		 * The `index` name of the `@for`. A row handler reading it is handed it
		 * beside the item, and a component row that shows it where no slot of its
		 * template does is drawn again when it moves. Pay-per-use: present only for
		 * those two.
		 */
		readonly indexName?: string;
		/**
		 * A component row of a nested `@for` shows something of the row around it
		 * where no slot of its template does, so it is drawn again when that changes.
		 */
		readonly readsOuterRow?: true;
		readonly rowElementCount: number;
		/**
		 * Element children of the parent that stand before the rows. Rows occupy
		 * `[rowStartOffset, rowStartOffset + items.length)` among the parent's child
		 * elements; a repeat whose rows begin at 0 omits the field. A repeat whose
		 * prefix has no compile-time element count says `rowEndOffset` instead, or
		 * ships no record at all when its suffix has none either.
		 */
		readonly rowStartOffset?: number;
		/**
		 * Element children of the parent that stand after the rows, set only when
		 * the prefix has no compile-time element count. Rows then occupy the
		 * `items.length` element children ending `rowEndOffset` before the last.
		 */
		readonly rowEndOffset?: number;
		/**
		 * Text follows the rows, alone (`after`) or with text in front of them too (`around`). An empty
		 * list between two texts holds a text mark in its place.
		 */
		readonly textBeside?: 'after' | 'around';
		/**
		 * A list inside a row with an `@if`, `@try`, component or another list on both sides
		 * of it: which of its parent's rows-start comments stands before its rows, from 0.
		 * Neither offset is known then, and both are left out.
		 */
		readonly rowStartMark?: number;
		/**
		 * Each row renders between a pair of row comments because its top level is not one element;
		 * offsets count only elements outside rows, and `hostPath`s start inside the comments.
		 */
		readonly rowRange?: true;
		/**
		 * The browser can never change these rows: the collection and every value a
		 * row shows are fixed once the page is served, so the record carries no row
		 * markup and resume neither follows the collection nor loads row-building
		 * code. Pay-per-use: a repeat whose rows can change omits the field.
		 */
		readonly fixed?: true;
		/**
		 * The collection never changes, so row code only patches a value the page
		 * writes: resume leaves it unloaded until such a write. Omitted for every
		 * other list, and for rows whose `@if` arms hold something to wire.
		 */
		readonly lazy?: true;
		/**
		 * The `@empty` arm's markup, for the mint that raises it when the collection
		 * empties after resume and takes it back out when a row returns. `html` keeps
		 * the slot markers; `textSlots` and `attributeSlots` address the arm's live
		 * values FRAGMENT-relative, as a row template's do, and each reads a graph
		 * node: the mint fills them when it raises the arm and writes them again
		 * while it shows. Carried only for an arm whose every slot reads a graph
		 * node and whose elements no event, behavior or element handle names:
		 * everything else would need wiring the mint cannot do, so it ships nothing
		 * and the served behaviour stands. A repeat with no `@empty` arm omits the
		 * field entirely, and a static arm omits both slot lists.
		 */
		readonly emptyArm?: {
			readonly html: string;
			/** Text of the same parent stands in front of the list. */
			readonly afterText?: true;
			readonly textSlots?: ReadonlyArray<ProtocolEmptyArmSlot>;
			readonly attributeSlots?: ReadonlyArray<ProtocolEmptyArmSlot & { readonly name: string }>;
		};
		/**
		 * One row's compiled markup, for the mint that builds a row the server never
		 * rendered - an item appended to the collection after resume.
		 *
		 * `html` is the row chunk's statics joined, slot markers KEPT: the marker
		 * comments are where the row's own text lives, so the mint finds each text
		 * position by walking to it rather than by re-parsing. `textSlots` names
		 * those positions - `path` is FRAGMENT-relative (`[0]` is the row root),
		 * the value channel is `ProtocolRowTemplateSlotValue` - and is omitted
		 * when the row has none, which is the fully static row.
		 *
		 * `attributeSlots` names the row's dynamic attributes the same way, with the
		 * attribute `name` to write and a `path` addressing the ELEMENT that carries
		 * it. The attribute's value is not in the html at all: the statics join
		 * around it, and the mint writes it under the presence rule every other
		 * render path uses (absent for null, undefined and false).
		 *
		 * Carried only for a row the client can finish alone: static markup, or
		 * markup whose every slot - text or attribute - reads off the repeated item,
		 * off the items of the rows enclosing it, off a graph node the page already
		 * holds, or off an authored expression over those and the owning
		 * component's props (a `source` slot, `class` and `style` included; the
		 * html keeps a slot attribute's static part, such as the scope class). A row
		 * holding anything else - an element handle's id, a value only the render
		 * produces, a nested construct - needs wiring the mint cannot do, so it
		 * ships nothing and the served behaviour stands. One child component is the exception: a
		 * row element wrapping one is markup here plus identity in `rowComponent`,
		 * whose `slotPath` names the marker in this html the child's rendered nodes
		 * replace.
		 *
		 * Pay-per-use: a repeat whose row is not mintable emits no field at all, so
		 * its record is byte-identical to what it was before this existed, and a row
		 * with no dynamic attributes omits `attributeSlots` for the same reason.
		 */
		readonly rowTemplate?: {
			readonly html: string;
			/** The component whose render-data reader answers `source` slots; present exactly when one is. */
			readonly componentName?: string;
			readonly textSlots?: ReadonlyArray<
				{
					readonly path: ReadonlyArray<number>;
					readonly fromEnd?: ReadonlyArray<number>;
				} & ProtocolRowTemplateSlotValue
			>;
			/**
			 * `fromEnd` lists the depths in `path` whose element follows a nested
			 * list's rows in its parent: on a live row those rows sit in front of it,
			 * so a patch counts that step from the parent's last element. Omitted when
			 * no nested list stands before the slot.
			 */
			readonly attributeSlots?: ReadonlyArray<
				{
					readonly path: ReadonlyArray<number>;
					readonly fromEnd?: ReadonlyArray<number>;
					readonly name: string;
				} & ProtocolRowTemplateSlotValue
			>;
			/**
			 * An `@if`/`@switch` written in the row, flipped per row. The slot value is
			 * the test (the discriminant for a `@switch`, matched against `armTests`),
			 * and `path` names the marker in `html` the shown arm's anchors and nodes
			 * replace. A branch that IS the row (`@for { @if { <tr> } }`) has the marker
			 * as the whole html: its arm is the row root, so a flip rebuilds the row.
			 * `branchId` is the branch site as the anchor comments spell it, before
			 * composition's prefix, like `branchArm.branchId`.
			 *
			 * Pay-per-use: a row with no such branch omits the field.
			 */
			readonly branchSlots?: ReadonlyArray<ProtocolRowTemplateBranchSlot>;
			/**
			 * What a row of several parts is patched by, in order: an element as its
			 * place among the nodes of `html`, or text that shows a value as its
			 * pieces, where a number names the text slot. Text that never changes is
			 * left out. A row of one element omits the field, and so does one holding
			 * nothing of the reader's (a field, the focus): it is built again.
			 */
			readonly parts?: ReadonlyArray<number | ReadonlyArray<string | number>>;
			/**
			 * The values the row hands its components that page state changes too
			 * (`selected={selectedId === item.id}`), by the source the reader answers:
			 * a row is brought up to date when one of its own values moves. A row that
			 * IS its component carries these beside an empty `html`.
			 *
			 * Pay-per-use: a row handing over no such value omits the field.
			 */
			readonly propSlots?: ReadonlyArray<{
				readonly source: string;
				readonly reads: ReadonlyArray<{
					readonly graphNodeId: string;
					readonly path: ReadonlyArray<string>;
				}>;
			}>;
		};
		/**
		 * The parent graph node each prop a `rowTemplate` source slot reads follows,
		 * by prop name. The owning component's reader reads a prop under the
		 * child's own id, which holds the served value; the row reads the node the
		 * parent passed instead. Only composition writes it, and only for a prop
		 * passed as a live graph reference.
		 *
		 * Pay-per-use: a row reading no routed prop omits the field.
		 */
		readonly propRoutes?: ReadonlyArray<{
			readonly name: string;
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
		}>;
		/**
		 * The component a row of this repeat roots, named by identity alone.
		 *
		 * A child component cannot ship markup the way `rowTemplate` does: it has a
		 * graph, not a template, and one instance per rendered row. So this carries
		 * identifiers and nothing else - the client builds the row by running the
		 * same one-edge render the server ran, under ids qualified by the row's key.
		 *
		 * `componentName` is the component that OWNS the edge (the one whose markup
		 * holds the `@for`), not the child: the child's name already rides on the
		 * edge. `itemPropName` is the prop the row's item crosses under, carried
		 * only when exactly one prop is the bare `@for` binding.
		 *
		 * `slotPath` appears when a row ELEMENT wraps the component rather than the
		 * row being the component. The wrapper's markup then rides in `rowTemplate`,
		 * and this FRAGMENT-relative path (`[0]` is the row root) names the marker
		 * comment inside it that the child's rendered nodes replace. Its absence is
		 * the row that IS the component, which has no wrapper and ships no
		 * `rowTemplate` - the shape this field had before wrappers were minted, so
		 * such a record stays byte-identical.
		 *
		 * Carried only for a key-identified repeat whose row start is known and
		 * whose child is declared in the same module; anything else is refused, so
		 * the served behaviour stands and the record is byte-identical.
		 *
		 * `rowChunkId` replaces `componentEdgeId` for a row neither its markup nor
		 * one component can finish: the client renders that owner chunk whole, the
		 * way the server did, instead of one edge. Lists nested in the row are left
		 * out of the chunk named here, since their own records build their rows.
		 * When the page can change something the row shows, `rowTemplate` rides
		 * along to patch it in place: its html holds one empty `<template>` for each
		 * element or block a component renders at that spot, so counting elements in
		 * it reaches the same place it does in a live row. Nothing is built from it.
		 */
		readonly rowComponent?: {
			readonly componentEdgeId?: string;
			readonly componentName: string;
			readonly itemPropName?: string;
			readonly slotPath?: ReadonlyArray<number>;
			readonly rowChunkId?: string;
			/** The rows can change, and hold a form field or an `@if` the row's own `branchSlots` do not reach: what differs is written or swapped, and the rest of the row stays. */
			readonly swapsContent?: true;
		};
		readonly rowElementHandles?: ReadonlyArray<{
			readonly hostPath: ProtocolElementAddress;
			readonly handleId: string;
			readonly name: string;
			readonly plural?: boolean;
		}>;
		/**
		 * `attach` behaviors on elements of this repeat's rows, in authored order per host.
		 * `hostPath` is row-root relative, or arm-relative with `arm`, as on `rowEvents`.
		 * `inputPaths[i]` is argument i's path in the row item; null for a constant
		 * (`inputValues[i]`) or a graph read (`inputGraphReads`). Pay-per-use: absent
		 * on a repeat whose rows carry no behavior.
		 */
		readonly rowBehaviors?: ReadonlyArray<{
			readonly hostPath: ProtocolElementAddress;
			readonly arm?: { readonly slot: number; readonly arm: number };
			readonly symbolId: string;
			readonly usesGraph?: true;
			readonly inputPaths: ReadonlyArray<ReadonlyArray<string> | null>;
			readonly inputValues?: ReadonlyArray<unknown>;
			readonly inputGraphReads?: ReadonlyArray<{
				readonly inputIndex: number;
				readonly graphNodeId: string;
				readonly path: ReadonlyArray<string>;
			}>;
		}>;
		readonly rowEvents: ReadonlyArray<ProtocolSubmitEventFacts & {
			readonly hostPath: ProtocolElementAddress;
			readonly eventName: string;
			readonly symbolIds: ReadonlyArray<string>;
			readonly syncPolicy?: ProtocolSyncPolicy;
			/**
			 * The event's host sits in arm `arm` of `rowTemplate.branchSlots[slot]`, so it
			 * exists only while that arm shows, and `hostPath` is ARM-relative: element
			 * index among the arm's nodes, then child-node indexes from there.
			 */
			readonly arm?: { readonly slot: number; readonly arm: number };
		}>;
	}>;
	readonly branches?: ReadonlyArray<{
		readonly id: string;
		readonly startAnchor: { readonly strategy: 'dom-order-comment'; readonly index: number };
		readonly endAnchor: { readonly strategy: 'dom-order-comment'; readonly index: number };
		readonly symbolId?: string;
		readonly armTests?: ReadonlyArray<unknown>;
		readonly armSeeds?: ReadonlyArray<ProtocolBranchArmSeed>;
		readonly armComponents?: ProtocolBranchArmComponents;
		readonly armRecords?: ReadonlyArray<{
			readonly events: ReadonlyArray<ProtocolSubmitEventFacts & {
				readonly hostPath: ProtocolElementAddress;
				readonly eventName: string;
				readonly symbolIds: ReadonlyArray<string>;
				readonly syncPolicy?: ProtocolSyncPolicy;
				readonly action?: ProtocolEventAction;
			}>;
			readonly domUpdates: ReadonlyArray<Record<string, unknown>>;
			readonly behaviors: ReadonlyArray<Record<string, unknown>>;
			readonly elementHandles: ReadonlyArray<Record<string, unknown>>;
			/**
			 * The `@for`s whose parent element this arm renders (not `keyedRepeats`:
			 * an arm record set's `keyedRepeats` are whole records). Each names its page
			 * record by `repeatId`, which composition prefixes exactly as it prefixes that
			 * record's `id` and this branch's `id`, and its parent by `parentHostPath`,
			 * arm-relative like `hostPath` above. The browser wires them whenever this arm
			 * shows. Pay-per-use: an arm holding no list omits the field.
			 */
			readonly repeatParents?: ReadonlyArray<{
				readonly repeatId: string;
				readonly parentHostPath: ProtocolElementAddress;
			}>;
		}>;
		readonly testReads?: ReadonlyArray<{
			readonly source: string;
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
		}>;
		/**
		 * Reads an arm renders with no element of its own to bind to. Writing one
		 * through an element update would erase both arms' markers, so these
		 * refresh the arm's own marker range through the branch's update symbol.
		 */
		readonly contentReads?: ReadonlyArray<ProtocolBranchContentRead>;
		/**
		 * Marks a branch whose arms hold a component that has to run, so a flip
		 * re-renders the page through the prerender evaluator instead of rebuilding
		 * markup from `armRecords`. Absent on every branch the compiler could build
		 * arm parts for, which keeps those payloads byte-identical.
		 */
		readonly escalates?: true;
		/**
		 * Arm-relative records for the arm THIS render served, moved out of the
		 * page-absolute streams. Only an escalating branch carries one; `armRecords`
		 * above stays the compiler's per-arm plan for every other branch.
		 */
		readonly servedArmRecords?: ProtocolArmRecordSet;
		/**
		 * The instance path of the part that authored this branch, present on
		 * every branch that travelled through composition and absent on every
		 * branch that did not. An arm's own update symbol reads the part-local
		 * prop ids its module spells, and only the two fields here say which
		 * instance it is running as and where its props now live: the record's
		 * `testReads`/`contentReads` were rewritten to the caller's nodes, but
		 * the symbol's own read has no other route.
		 */
		readonly composedInstancePath?: string;
		readonly composedGraphProps?: ReadonlyArray<ProtocolComposedGraphProp>;
		/**
		 * Minted element() ids for the handles this branch's arms bind, resolved by
		 * the render that served the branch. The token they were minted from is a
		 * seed-map value, so a flip has no second way to spell them. Keyed by
		 * `protocolElementHandleReadId`, the whole read id the arm symbol asks
		 * under, so the resume side answers by matching a key it was handed rather
		 * than re-deriving the namespace. Absent on every branch whose arms bind no
		 * handle an IDREF names, which keeps those payloads byte-identical.
		 */
		readonly elementHandleIds?: Readonly<Record<string, string>>;
		/**
		 * IDREF positions OUTSIDE the arms that name a handle an arm binds. The
		 * element they sit on outlives the flip, so the attribute is written when
		 * the arm files its handle and removed when the arm takes it away, rather
		 * than served naming an element that is not there.
		 */
		readonly idrefSites?: ReadonlyArray<ProtocolBranchIdrefSite>;
	}>;
	readonly asyncBoundaries: ReadonlyArray<{
		readonly id: string;
		readonly runnerGraphNodeId: string | null;
		readonly initiallyServedArm: ProtocolAsyncBoundaryArm;
		readonly updateSymbolId?: string;
		/** The @try arm holds keyed rows the browser cannot build, so a refresh that lands re-renders the arm. */
		readonly rerendersOnRefresh?: true;
		/**
		 * The values the @try arm's text reads beside its async ones, for a @try
		 * inside a keyed row: such a row has no template to patch, so a write to
		 * one re-renders each row's shown @try arm. Pay-per-use: absent elsewhere.
		 */
		readonly rerenderReads?: ReadonlyArray<{
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
		}>;
		/** A handler inside the @try arm that rejects fails this boundary's own runner, so its @catch shows the error. */
		readonly catchesHandlers?: true;
		// A single set is the armized truth for the arm the render actually
		// served (SSR compose / arm-render modules); an array is the compiler's
		// per-arm plan (index 0 = @try, 1 = @pending, 2 = @catch), which is not
		// positionally trustworthy after composition and is never registrable.
		readonly armRecords?: ProtocolArmRecordSet | ReadonlyArray<ProtocolArmRecordSet>;
		readonly startAnchor: {
			readonly strategy: 'dom-order-comment';
			readonly index: number;
		};
		readonly endAnchor: {
			readonly strategy: 'dom-order-comment';
			readonly index: number;
		};
		readonly asyncReads: ReadonlyArray<{
			readonly source: string;
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
			readonly runnerSymbolId?: string;
		}>;
		/**
		 * For each sync computed whose value depends on one of this boundary's async
		 * reads, the async graph nodes it depends on. A refresh marks busy the elements
		 * whose bindings read a refreshing async node directly or through one of these.
		 * Absent when no sync computed sits between a binding and an async read.
		 */
		readonly asyncSources?: Readonly<Record<string, ReadonlyArray<string>>>;
		/** Set when one async read is fetched from another this boundary reads: a chain the block keeps matched after a failed link. */
		readonly showsChain?: true;
		/** As on a branch: the part instance that authored this boundary and where its live props now live, for the arm its own module re-renders on settle. */
		readonly composedInstancePath?: string;
		readonly composedGraphProps?: ReadonlyArray<ProtocolComposedGraphProp>;
	}>;
};

export type ProtocolPayloadScripts = {
	readonly state: ProtocolStatePayload;
	readonly view: ProtocolViewPayload;
	readonly stateScript: string;
	readonly viewScript: string;
};

/**
 * A record list served as templates. `t` holds each distinct record shape as JSON text whose
 * per-record values are `^<slot>` holes, whose instance paths are `` `<slot> `` holes naming an
 * entry of the payload's `instancePaths`, and whose field names the list's generated key table
 * spells are `~<index>:` references; each `r` entry is a template index (no values), a
 * `[template, ...values]` row filling the holes in order, or a record no other record shares.
 */
export type ProtocolTemplatedRecords = {
	readonly t: ReadonlyArray<string>;
	readonly r: ReadonlyArray<number | ReadonlyArray<number | string> | object>;
};

/**
 * The instance paths a payload's templated lists name, as `instancePaths`: each entry is a path,
 * or `[parent, segments]`, the path of entry `parent` followed by `segments`.
 */
export type ProtocolInstancePaths = ReadonlyArray<string | readonly [number, string]>;

/** A record list as a payload script serves it: a plain array, or templates. */
export type ProtocolServedRecords = ReadonlyArray<unknown> | ProtocolTemplatedRecords;
