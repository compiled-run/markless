import type {
	NativeCommand,
	NativeDefaultStyle,
	NativeDrawing,
	NativeShape,
	NativeArmPlace,
	NativePlace,
	NativeBuiltin,
	NativeExpr,
	NativeNode,
	NativeOp,
	NativeMethod,
	NativeScalar,
	NativeValue,
	NativeTextPart,
	NativeViewPayload,
	NativeScriptBinding,
	NativeScriptService,
	NativeScriptStandard,
} from '@markless/serializer';
import { PROTOCOL_IDLE_EVENT_NAME, PROTOCOL_VISIBLE_EVENT_NAME } from '@markless/serializer';
import {
	nativeNonFiniteSplit,
	isNativeStyleStateAttribute,
	NATIVE_PRESENCE_STYLE_ATTRIBUTES,
	nativeAttributeStyleCaseId,
	NATIVE_NUMBER_MESSAGES_BY_LOCALE,
	NATIVE_EMAIL_MISMATCH_BY_LOCALE,
	nativeExprCells,
	nativeReaders,
	NATIVE_TOO_LONG_BY_LOCALE,
	NATIVE_VALUE_MISSING_BY_LOCALE,
	NATIVE_DATA_SCRIPT_TYPES,
	nativeElementStyle,
	NATIVE_DOCUMENT_BODY,
	NATIVE_UNBOUND_HANDLE,
	NATIVE_UNSHOWN_ELEMENTS,
	NATIVE_SCRIPT_CLICK_FIELDS,
	NATIVE_SCRIPT_DISMISS_EVENT_MEMBERS,
	NATIVE_SCRIPT_EVENT_MEMBERS,
	NATIVE_SCRIPT_POINTER_ELEMENT_FIELDS,
	NATIVE_SCRIPT_POINTER_ENGINE_FIELDS,
	NATIVE_SCRIPT_CONTEXTMENU_FIELDS,
	NATIVE_SCRIPT_POINTER_FIELDS,
	NATIVE_SCRIPT_ATTACHED_ELEMENT,
	NATIVE_SCRIPT_SUBMITTED_FORM,
	NATIVE_SCRIPT_GLOBAL_OBJECTS,
	NATIVE_ELEMENT_INTERFACES,
	NATIVE_SCRIPT_DOM_CLASSES,
	NATIVE_SCRIPT_HOST_GLOBALS,
	NATIVE_SCRIPT_LANGUAGE_GLOBALS,
	NATIVE_SCRIPT_PAGE_GLOBALS,
	NATIVE_SCRIPT_PAGE_MEMBERS,
	NATIVE_VIEW_VERSION,
	type NativeFieldKind,
	type NativeForm,
	type NativeMouseEventName,
	type NativeContextMenuField,
	type NativePointerEventName,
	PLATFORM_PIECES_NAMESPACE,
	PLATFORM_PIECES_PACKAGE,
} from '@markless/serializer/native-view';
import {
	DEVICE_CALLS,
	DEVICE_ELEMENTS,
	DEVICE_MODULE,
	DEVICE_OBJECTS,
	DEVICE_VALUES,
	type NativeDeviceCall,
	type NativeDeviceFeature,
	type NativeDeviceObject,
	type NativeDeviceValue,
} from '@markless/serializer/native-device';
import { marklessAttributeValue } from '@markless/web/dom-attribute';
import {
	DISMISS_EVENT,
	OVERLAY_ATTRIBUTE,
	OVERLAY_FOCUS_ORIGIN_PROPERTY,
	OVERLAY_HINT_ATTRIBUTE,
} from '@markless/web/overlay-protocol';
import type {
	CompilerDiagnostic,
	SemanticComponentEdge,
	SemanticElementRosterPosition,
	SemanticBehavior,
	SemanticEvent,
	SemanticGraphArtifact,
	SemanticMarkupChunk,
	SemanticExpression,
	SemanticHandlerStatement,
	SemanticFunctionStatement,
	SemanticModuleConstant,
	SemanticModuleFunction,
	SemanticSharedDefinition,
	SemanticScriptFunction,
	SemanticScriptGlobal,
	SemanticSyncPolicy,
	SourceSpan,
} from '../artifacts.ts';
import type { SemanticValueSet } from '../artifacts.ts';
import { isEventAttribute, normalizeEventName } from '../ast/events.ts';
import { compileDrawing, compileLiveShape, SHAPES, type DrawingElement } from './native-drawing.ts';
import {
	nativeScriptOf,
	type NativeScriptEngine,
	type NativeScriptModuleInput,
} from './native-script.ts';
import { scriptFactsOf, type ScriptFacts } from './semantic-graph/script-facts.ts';
import { sharedDefinitionId } from './semantic-graph/collect-shared.ts';

export const NATIVE_UNSUPPORTED_CODE = 'MARKLESS_NATIVE_UNSUPPORTED';

export type NativeViewArtifact = {
	readonly passId: 'native-view';
	readonly payload: NativeViewPayload | null;
	/** The device features the payload uses, in first-use order: what the app's manifests must declare. */
	readonly features: ReadonlyArray<NativeDeviceFeature>;
	readonly diagnostics: ReadonlyArray<CompilerDiagnostic>;
	/** Modules the build resolved but was not given an analysis of; the caller analyzes them and builds again. */
	readonly missingModules?: ReadonlyArray<string>;
	/** A script in the payload makes a `KeyboardEvent`, so the caller builds again with `keyHandlers`. */
	readonly raisesKeys?: true;
	/** Where each element node of the payload is written, by node id, for build errors that name an element. */
	readonly elementSources: ReadonlyMap<
		string,
		{ readonly element: string; readonly span?: SourceSpan }
	>;
};

type ElementBindings = NonNullable<Extract<NativeNode, { kind: 'element' }>['bindings']>;

/** A `style` value as the web gets it: text, and holes that are numbers computed while the app runs (Dragon's typed slots). */
type StylePart = string | { readonly hole: NativeExpr; readonly integer: boolean };
const NUMBER_CALLS: ReadonlySet<string> = new Set([
	'Number',
	'Math.abs',
	'Math.floor',
	'Math.max',
	'Math.min',
	'Math.round',
]);
const WHOLE_CALLS: ReadonlySet<string> = new Set(['Math.floor', 'Math.round']);
const isText = (e: NativeExpr): boolean =>
	('literal' in e && typeof e.literal === 'string') || 'template' in e;
/** Whether an expression can only be a number or a value read while the app runs (the runtime refuses a slot that is not a number). */
function mayBeNumber(e: NativeExpr): boolean {
	if ('literal' in e) return typeof e.literal === 'number';
	if ('template' in e || 'array' in e || 'object' in e || 'lambda' in e) return false;
	if ('unary' in e) return e.unary === '-' || e.unary === '+';
	if ('binary' in e)
		return e.binary === '+'
			? mayBeNumber(e.left) && mayBeNumber(e.right)
			: e.binary === '-' || e.binary === '*' || e.binary === '/' || e.binary === '%';
	if ('call' in e) return NUMBER_CALLS.has(e.call);
	if ('method' in e) return e.method === 'indexOf' || e.method === 'findIndex' || e.method === 'find';
	if ('if' in e) return mayBeNumber(e.whenTrue) && mayBeNumber(e.whenFalse);
	if ('logical' in e) return mayBeNumber(e.left) && mayBeNumber(e.right);
	return true;
}
/** Text that is one of fixed texts chosen by state, as a template or `+` writes it (never `undefined`, which it would spell). */
const isChosenString = (e: NativeExpr): boolean =>
	('literal' in e && typeof e.literal === 'string') ||
	('if' in e && isChosenString(e.whenTrue) && isChosenString(e.whenFalse)) ||
	('template' in e &&
		e.template.every((part) => typeof part === 'string' || isChosenString(part))) ||
	('binary' in e && e.binary === '+' && isChosenString(e.left) && isChosenString(e.right));
/** A value that is one of fixed texts, or absent, chosen by state: Dragon lays out each, as it does a class that follows state. */
const isChosenText = (e: NativeExpr): boolean =>
	isChosenString(e) ||
	('literal' in e && e.literal === null) ||
	('if' in e && isChosenText(e.whenTrue) && isChosenText(e.whenFalse));
/**
 * A style value's text and number holes: literal text, templates and `+` with text on one side join into text; a part
 * that can only be a number is a hole. Anything else is null: its text is not known when the app is built.
 */
function stylePartsOf(e: NativeExpr): StylePart[] | null {
	if ('literal' in e)
		return typeof e.literal === 'string'
			? [e.literal]
			: typeof e.literal === 'number'
				? [String(e.literal)]
				: null;
	if ('template' in e) {
		const out: StylePart[] = [];
		for (const part of e.template) {
			const inner = typeof part === 'string' ? [part] : stylePartsOf(part);
			if (!inner) return null;
			out.push(...inner);
		}
		return out;
	}
	if ('binary' in e && e.binary === '+' && (isText(e.left) || isText(e.right))) {
		const left = stylePartsOf(e.left);
		const right = stylePartsOf(e.right);
		return left && right ? [...left, ...right] : null;
	}
	if (!mayBeNumber(e)) return null;
	const whole =
		('call' in e && WHOLE_CALLS.has(e.call)) || ('literal' in e && Number.isInteger(e.literal));
	return [{ hole: e, integer: whole }];
}

/** Literal text joined, empty text dropped. */
const joinedStyle = (parts: StylePart[] | null): StylePart[] | null =>
	parts?.reduce<StylePart[]>((joined, part) => {
		const last = joined.at(-1);
		if (typeof part === 'string' && typeof last === 'string')
			joined[joined.length - 1] = last + part;
		else if (part !== '') joined.push(part);
		return joined;
	}, []) ?? null;
/** A style that is a template with holes while a condition has one value and empty text while it has the other. */
function styleCaseOf(
	e: NativeExpr,
): { readonly test: NativeExpr; readonly value: boolean; readonly parts: StylePart[] } | null {
	if (!('if' in e)) return null;
	const empty = (x: NativeExpr) => 'literal' in x && x.literal === '';
	const whenTrue = empty(e.whenFalse) ? joinedStyle(stylePartsOf(e.whenTrue)) : null;
	if (whenTrue) return { test: e.if, value: true, parts: whenTrue };
	const whenFalse = empty(e.whenTrue) ? joinedStyle(stylePartsOf(e.whenFalse)) : null;
	return whenFalse ? { test: e.if, value: false, parts: whenFalse } : null;
}

/** Refusals of markup a phone cannot show, each with its own code so a person or a tool can act on it. */
export const NATIVE_REFUSALS = {
	element: {
		code: 'MARKLESS_NATIVE_ELEMENT',
		title: 'This element has no native view yet',
		why: 'Native hosts build a platform view for each HTML element they know; this one has no view on iOS and Android yet.',
	},
	script: {
		code: 'MARKLESS_NATIVE_SCRIPT',
		title: 'A <script> cannot run in a native app',
		why: 'A native app runs no web page: a <script> has no document to run in. Write what the script does as Markless code (state, handlers) instead.',
	},
	javascript: {
		code: 'MARKLESS_NATIVE_JAVASCRIPT',
		title: 'This JavaScript cannot run on a phone',
		why: "A handler that is not data runs in the phone's JavaScript engine, which has the language, timers, fetch and console, but no web page.",
	},
	stylesheet: {
		code: 'MARKLESS_NATIVE_STYLESHEET',
		title: 'A stylesheet loaded by a <link> does not reach a native app',
		why: 'Native styles are compiled from the CSS the app imports when it is built; a stylesheet the browser fetches while the page runs is never seen. Import the CSS from the component instead.',
	},
	svg: {
		code: 'MARKLESS_NATIVE_SVG',
		title: 'Part of this <svg> is not drawn natively yet',
		why: 'An inline <svg> is compiled into shapes when the app is built and the phone draws those; this part of SVG has no native drawing yet.',
	},
	title: {
		code: 'MARKLESS_NATIVE_TITLE',
		title: 'This <title> cannot be the screen title',
		why: "A page's first <title> is its screen's title in the system navigation bar; it must be text shown in every state of the page.",
	},
} as const;
export type NativeRefusalKind = keyof typeof NATIVE_REFUSALS;

/** A refusal with its own code and the place it is written. */
export function nativeRefusal(
	kind: NativeRefusalKind,
	message: string,
	span?: SourceSpan,
): CompilerDiagnostic {
	const { code, title, why } = NATIVE_REFUSALS[kind];
	return {
		code,
		severity: 'error',
		phase: 'serialization',
		title,
		message,
		why,
		...(span ? { primarySpan: span } : {}),
		passId: 'native-view',
		suggestions: [],
		docsUrl: `https://markless.dev/errors/${code}`,
	};
}

/** The element's default look; `<abbr title>` is underlined, as Chrome's stylesheet has it. */
function defaultStyleOf(
	element: string,
	attributes: Readonly<Record<string, string>>,
	bindings: ReadonlyArray<{ readonly attribute: string } | { readonly property: string }>,
): NativeDefaultStyle | undefined {
	const base = nativeElementStyle(element);
	if (!base) return undefined;
	const titled =
		'title' in attributes ||
		bindings.some((binding) => 'attribute' in binding && binding.attribute === 'title');
	const style: NativeDefaultStyle =
		element === 'abbr' && titled ? { ...base, line: 'underline' } : base;
	return Object.keys(style).length > 0 ? style : undefined;
}

// An `attach` behavior lowers as a handler of these two names: its own run, and the cleanup it returns.
const ATTACH_EVENT = 'markless:attach';
const DETACH_EVENT = 'markless:detach';

const SEMANTIC_EVENTS: Readonly<Record<string, NativeViewPayload['events'][number]['event']>> = {
	click: 'activate',
	input: 'input',
	// Only a text field gets here; anywhere else they are keyboard-only. On a field `focusin` comes with `focus`.
	focus: 'focus',
	focusin: 'focus',
	blur: 'blur',
	focusout: 'blur',
	// A text field's, as a phone's browser sends them from its on-screen keyboard (anywhere else keydown is keyboard-only).
	keydown: 'keydown',
	keyup: 'keyup',
	paste: 'paste',
	submit: 'submit',
	// A checkbox's or radio button's change runs after its tick, joined into its press by `wireTicks`.
	change: 'input',
	[PROTOCOL_IDLE_EVENT_NAME]: 'idle',
	[ATTACH_EVENT]: 'attach',
	[DETACH_EVENT]: 'detach',
	[PROTOCOL_VISIBLE_EVENT_NAME]: 'visible',
	[DISMISS_EVENT]: 'dismiss',
	close: 'close',
	// A scroll box's content moved, by a drag or the app's own scrollIntoView(); an element that does not scroll never raises it.
	scroll: 'scroll',
	pointerdown: 'pointerdown',
	pointermove: 'pointermove',
	pointerup: 'pointerup',
	pointercancel: 'pointercancel',
	pointerover: 'pointerover',
	pointerout: 'pointerout',
	pointerenter: 'pointerenter',
	pointerleave: 'pointerleave',
	animationstart: 'animationstart',
	animationiteration: 'animationiteration',
	animationend: 'animationend',
	animationcancel: 'animationcancel',
	mouseover: 'mouseover',
	mouseout: 'mouseout',
	mouseenter: 'mouseenter',
	mouseleave: 'mouseleave',
	mousemove: 'mousemove',
	mousedown: 'mousedown',
	mouseup: 'mouseup',
	contextmenu: 'contextmenu',
};

const CAPTURE_METHODS: ReadonlySet<string> = new Set([
	'setPointerCapture',
	'releasePointerCapture',
]);

const MOUSE_EVENTS: ReadonlySet<string> = new Set<NativeMouseEventName>([
	'mouseover',
	'mouseout',
	'mouseenter',
	'mouseleave',
	'mousemove',
	'mousedown',
	'mouseup',
]);

/** Fields a PointerEvent has and a MouseEvent does not. */
const POINTER_ONLY_FIELDS: ReadonlySet<string> = new Set(['pointerId', 'pointerType', 'isPrimary']);

type CarriedEvent = 'dismiss' | 'pointer' | 'mouse' | 'contextmenu';

const POINTER_EVENTS: ReadonlySet<string> = new Set<NativePointerEventName>([
	'pointerdown',
	'pointermove',
	'pointerup',
	'pointercancel',
	'pointerover',
	'pointerout',
	'pointerenter',
	'pointerleave',
]);

/** The fields a dismiss, pointer or contextmenu event carries, by how a handler reads them off its event parameter. */
const EVENT_FIELDS: Readonly<
	Record<CarriedEvent, Readonly<Record<string, Extract<NativeExpr, { event: string }>['event']>>>
> = {
	dismiss: { 'detail.reason': 'reason', 'detail.pressTarget': 'pressTarget' },
	pointer: {
		target: 'target',
		currentTarget: 'currentTarget',
		relatedTarget: 'relatedTarget',
		button: 'button',
		buttons: 'buttons',
		clientX: 'clientX',
		clientY: 'clientY',
		pointerId: 'pointerId',
		pointerType: 'pointerType',
		isPrimary: 'isPrimary',
		timeStamp: 'timeStamp',
	},
	mouse: {
		target: 'target',
		currentTarget: 'currentTarget',
		relatedTarget: 'relatedTarget',
		button: 'button',
		buttons: 'buttons',
		clientX: 'clientX',
		clientY: 'clientY',
		timeStamp: 'timeStamp',
	},
	contextmenu: {
		target: 'target',
		currentTarget: 'currentTarget',
		clientX: 'clientX',
		clientY: 'clientY',
		timeStamp: 'timeStamp',
	} satisfies Record<NativeContextMenuField, NativeContextMenuField>,
};

/** `event.detail.reason` as `detail.reason` when `expression` is a member path of the read `event`. */
function eventFieldOf(expression: SemanticExpression, event: string): string | undefined {
	const path: string[] = [];
	let at = expression;
	while (at.kind === 'member') {
		path.unshift(at.property);
		at = at.object;
	}
	return at.kind === 'read' && at.name === event && path.length > 0 ? path.join('.') : undefined;
}

/** Whether a module function's body has a statement only a call for its effects can run. */
function holdsEffect(statements: ReadonlyArray<SemanticFunctionStatement>): boolean {
	return statements.some(
		(statement) =>
			statement.kind === 'unsupported' ||
			statement.kind === 'call' ||
			(statement.kind === 'if' &&
				(holdsEffect(statement.whenTrue) || holdsEffect(statement.whenFalse))) ||
			((statement.kind === 'each' || statement.kind === 'count') &&
				holdsEffect(statement.body)),
	);
}

/** The name a called function's body writes its `return` value to, as one of its cells. */
const RETURNED = '\0returned';

/** A function body called for its value: each `return value` first writes `value` to `RETURNED`. */
function returningInto(
	statements: ReadonlyArray<SemanticHandlerStatement>,
): SemanticHandlerStatement[] {
	return statements.flatMap((statement): SemanticHandlerStatement[] => {
		if (statement.kind === 'return')
			return [
				{
					kind: 'assign',
					target: RETURNED,
					value: statement.value ?? { kind: 'literal', value: null },
				},
				{ kind: 'return' },
			];
		if (statement.kind === 'if')
			return [
				{
					...statement,
					whenTrue: returningInto(statement.whenTrue),
					whenFalse: returningInto(statement.whenFalse),
				},
			];
		if (statement.kind === 'try')
			return [
				{
					...statement,
					body: returningInto(statement.body),
					...(statement.handler ? { handler: returningInto(statement.handler) } : {}),
					finalizer: returningInto(statement.finalizer),
				},
			];
		return [statement];
	});
}

/** `<input>` types a person ticks: a press checks them before their handlers run. */
const TICKED_TYPES = new Set(['checkbox', 'radio']);
/** The elements a <label> names (HTML's labelable elements), the first inside it when it has no `for`. */
const LABELABLE_ELEMENTS = new Set([
	'button',
	'input',
	'meter',
	'output',
	'progress',
	'select',
	'textarea',
]);

/** `<input>` types a host draws as a single-line text field (a password masked); each blocks the return key's submit when a form has two. */
const TEXT_TYPES = new Set(['text', 'search', 'tel', 'password', 'email']);
/** The form controls a disabled `<fieldset>` disables. */
const CONTROL_ELEMENTS = new Set(['input', 'button', 'select', 'textarea']);
/** Field attributes the web checks before a submit (or that limit typing) and no host checks yet. */
const UNCHECKED_CONSTRAINTS = ['pattern', 'minlength', 'min', 'max', 'step', 'multiple', 'form'];
/** What a number field's own checks cover: its range and its step. */
const NUMBER_CONSTRAINTS = new Set(['min', 'max', 'step']);
/** A submit button's own overrides of where and how its form is sent. */
const SUBMITTER_OVERRIDES = ['formaction', 'formmethod', 'formenctype', 'formtarget'];

/** Events a phone never fires, so their handlers are left out rather than refused: find-in-page does not exist there. */
const NOT_ON_PHONES = new Set(['beforematch']);

/**
 * Events a phone raises only from a hardware keyboard (a touch or the screen reader's cursor moves neither key nor keyboard
 * focus), except focus and blur on a text field, which the soft keyboard raises; a checkbox or radio button is ticked, not
 * typed in. Hosts have no hardware keyboard yet, so these handlers are left out with a warning that names each one.
 */
const KEYBOARD_ONLY = new Set([
	'keydown',
	'keyup',
	'keypress',
	'focus',
	'blur',
	'focusin',
	'focusout',
]);
const TEXT_ENTRY = new Set(['input', 'textarea']);
export const NATIVE_KEYBOARD_ONLY_CODE = 'MARKLESS_NATIVE_KEYBOARD_ONLY';
/** Events a phone raises only from a connected mouse or trackpad: a touch scrolls and swipes without a wheel event. */
const MOUSE_ONLY = new Set(['wheel']);
export const NATIVE_MOUSE_ONLY_CODE = 'MARKLESS_NATIVE_MOUSE_ONLY';
/** Events a drop target raises only while something is dragged onto it, which a phone's browser does only from another app. */
const DROP_ONLY = new Set(['dragenter', 'dragover', 'dragleave', 'drop']);
export const NATIVE_DROP_ONLY_CODE = 'MARKLESS_NATIVE_DROP_ONLY';
export const NATIVE_ANDROID_ONLY_CODE = 'MARKLESS_NATIVE_ANDROID_ONLY';
export const NATIVE_DEPENDENCY_GLOBAL_CODE = 'MARKLESS_NATIVE_DEPENDENCY_GLOBAL';

type Item =
	| {
			readonly kind: 'host';
			readonly id: string;
			readonly path: ReadonlyArray<number>;
			readonly span?: SourceSpan;
	  }
	| { readonly kind: 'part'; readonly part: NativeTextPart; readonly path: ReadonlyArray<number> }
	| {
			readonly kind: 'branch';
			readonly id: string;
			readonly arms: ReadonlyArray<string>;
			readonly path: ReadonlyArray<number>;
	  }
	| {
			readonly kind: 'repeat';
			readonly id: string;
			readonly row: string;
			readonly empty?: string;
			readonly path: ReadonlyArray<number>;
	  }
	| {
			readonly kind: 'child';
			readonly edge: string;
			readonly template: string;
			readonly projection?: string;
			readonly path: ReadonlyArray<number>;
	  }
	| { readonly kind: 'children'; readonly path: ReadonlyArray<number> }
	| {
			readonly kind: 'dynamic';
			readonly slot: Extract<SemanticMarkupChunk['slots'][number], { kind: 'dynamic-host' }>;
			readonly path: ReadonlyArray<number>;
	  }
	| {
			readonly kind: 'boundary';
			readonly id: string;
			readonly arms: {
				readonly try: string;
				readonly pending?: string;
				readonly catch?: string;
			};
			readonly path: ReadonlyArray<number>;
	  };

/** The members of a page's `url` a phone gives as data; a script reads the rest off a `URL`. */
const PAGE_URL_DATA_MEMBERS = new Set(['pathname', 'search', 'hash']);
/** What a script reads off a page's `url` when the app has no `origin`: none of them depends on one. */
const PAGE_URL_ORIGINLESS_MEMBERS = new Set(['pathname', 'search', 'hash', 'searchParams']);

/** A fixed href as the web's URL parser splits it: the path the router matches, and its query (`?…`, or ''). */
function splitHref(href: string): { readonly path: string; readonly search: string } {
	const hash = href.indexOf('#');
	const beforeHash = hash < 0 ? href : href.slice(0, hash);
	const query = beforeHash.indexOf('?');
	if (query < 0) return { path: beforeHash, search: '' };
	const search = beforeHash.slice(query);
	return { path: beforeHash.slice(0, query), search: search === '?' ? '' : search };
}

/** `Number`'s constants: the finite ones as literals, the non-finite ones by name. */
const NUMBER_CONSTANTS: Readonly<Record<string, NativeExpr>> = {
	POSITIVE_INFINITY: { nonFinite: 'Infinity' },
	NEGATIVE_INFINITY: { nonFinite: '-Infinity' },
	NaN: { nonFinite: 'NaN' },
	MAX_SAFE_INTEGER: { literal: Number.MAX_SAFE_INTEGER },
	MIN_SAFE_INTEGER: { literal: Number.MIN_SAFE_INTEGER },
	MAX_VALUE: { literal: Number.MAX_VALUE },
	MIN_VALUE: { literal: Number.MIN_VALUE },
	EPSILON: { literal: Number.EPSILON },
};

// A non-finite number is a value too: the payload carries it beside its JSON (nativeNonFiniteSplit).
const isNativeValue = (value: unknown): value is NativeValue =>
	value === null ||
	typeof value === 'string' ||
	typeof value === 'boolean' ||
	typeof value === 'number' ||
	(Array.isArray(value) && value.every(isNativeValue)) ||
	(typeof value === 'object' &&
		Object.getPrototypeOf(value) === Object.prototype &&
		Object.values(value as object).every(isNativeValue));

/** Every value an attribute expression can write, when each comes from a literal in it; undefined when one may not. */
/** An attribute's text as the web writes a bound value: `false` and nullish leave it out, `true` writes "true". */
function attributeText(value: NativeExpr): NativeExpr {
	return {
		if: {
			logical: '||',
			left: { binary: '===', left: value, right: { literal: false } },
			right: { binary: '===', left: value, right: { literal: null } },
		},
		whenTrue: { literal: null },
		whenFalse: {
			if: { binary: '===', left: value, right: { literal: true } },
			whenTrue: { literal: 'true' },
			whenFalse: { call: 'String', arguments: [value] },
		},
	};
}

/**
 * A live region's politeness (`'polite'`, `'assertive'` or null) and atomicity as ARIA defines them from `role`,
 * `aria-live` and `aria-atomic`, for an element whose attributes follow state: the host evaluates them when it speaks.
 */
function liveRuleOf(
	element: string,
	attribute: (name: string) => NativeExpr,
): { readonly politeness: NativeExpr; readonly atomic: NativeExpr } {
	const is = (value: NativeExpr, text: string | null): NativeExpr => ({
		binary: '===',
		left: value,
		right: { literal: text },
	});
	const choose = (test: NativeExpr, whenTrue: NativeExpr, whenFalse: NativeExpr): NativeExpr => ({
		if: test,
		whenTrue,
		whenFalse,
	});
	const role = attribute('role');
	const live = attribute('aria-live');
	const atomic = attribute('aria-atomic');
	const implicit: NativeExpr = {
		logical: '||',
		left: { logical: '||', left: is(role, 'status'), right: is(role, 'alert') },
		right: element === 'output' ? is(role, null) : { literal: false },
	};
	const politeness = choose(
		{ logical: '||', left: is(live, 'polite'), right: is(live, 'assertive') },
		live,
		choose(
			is(live, 'off'),
			{ literal: null },
			choose(
				is(role, 'alert'),
				{ literal: 'assertive' },
				choose(
					{ logical: '||', left: implicit, right: is(role, 'log') },
					{ literal: 'polite' },
					{ literal: null },
				),
			),
		),
	);
	return { politeness, atomic: choose(is(atomic, null), implicit, is(atomic, 'true')) };
}

function writtenValuesOf(expr: NativeExpr): Set<string> | undefined {
	if ('literal' in expr)
		return new Set(
			expr.literal === null || expr.literal === false ? [] : [String(expr.literal)],
		);
	const parts =
		'if' in expr
			? [expr.whenTrue, expr.whenFalse]
			: 'logical' in expr
				? [expr.left, expr.right]
				: undefined;
	if (!parts) return undefined;
	const values = new Set<string>();
	for (const part of parts) {
		const inner = writtenValuesOf(part);
		if (!inner) return undefined;
		for (const value of inner) values.add(value);
	}
	return values;
}

/** A first value as a native cell holds it: `undefined` is null, as a native expression spells it. */
const nativeInitialOf = (value: unknown): unknown =>
	value === undefined
		? null
		: Array.isArray(value)
			? value.map(nativeInitialOf)
			: typeof value === 'object' &&
				  value !== null &&
				  Object.getPrototypeOf(value) === Object.prototype
				? Object.fromEntries(
						Object.entries(value).map(([key, field]) => [key, nativeInitialOf(field)]),
					)
				: value;

/** What names mean where an expression is: an input handler's event, arrow parameters, and enclosing rows' items. */
/** A prop as an instance sees it: a value lowered where it was passed, or a callback lowered where it is called. */
type Prop =
	| { readonly kind: 'value'; readonly expr: NativeExpr }
	/** The markup a caller wrote between the component's tags, lowered where the component renders `{children}`. */
	| { readonly kind: 'children'; readonly chunk: SemanticMarkupChunk; readonly scope: Scope }
	| {
			readonly kind: 'callback';
			readonly statements: ReadonlyArray<SemanticHandlerStatement> | undefined;
			readonly parameters: ReadonlyArray<string>;
			readonly scope: Scope;
			/** Where the caller wrote the function, for JavaScript that calls it. */
			readonly span?: SourceSpan;
	  };

/** A caller's event callback a part carries in its rest props, with the scope it was written in. */
type Forwarded = {
	readonly prop: Extract<
		SemanticComponentEdge['props'][number],
		{ readonly kind: 'callback' | 'serializable' | 'opaque' }
	>;
	readonly edge: string;
	readonly scope: Scope;
};

/** A forwarded callback as the event it is on the element that spreads it, as the web's spread forwarding records it. */
const forwardedEvent = ({ prop, edge }: Forwarded, host: string): SemanticEvent => ({
	id: `forwarded:${edge}:${prop.name}`,
	hostNodeId: host,
	eventName: normalizeEventName(prop.name),
	...(prop.source ? { handlerSource: prop.source } : {}),
	...(prop.sourceSpan ? { handlerSpan: prop.sourceSpan } : {}),
	...(prop.catchResets ? { handlerCatchResets: prop.catchResets } : {}),
	...(prop.catchBoundaryId ? { handlerCatchBoundaryId: prop.catchBoundaryId } : {}),
	...(prop.returnsPromise ? { handlerReturnsPromise: true as const } : {}),
	handlerParameters: prop.nativeParameters ?? prop.parameters ?? [],
	...(prop.nativeStatements ? { handlerStatements: prop.nativeStatements } : {}),
	hasSyncPolicyCandidate: prop.hasSyncPolicyCandidate ?? false,
	...(prop.syncPolicy ? { syncPolicy: prop.syncPolicy } : {}),
});

/** One rendered instance of a `shared()` definition: its cells, handles and methods, resolved for one subtree. */
type SharedInstance = {
	readonly definition: SemanticSharedDefinition;
	readonly module: ModuleFacts;
	readonly prefix: string;
	/** The factory's own scope, where its methods run. */
	scope: Scope;
	readonly fields: Map<string, Field>;
	/** Callback slots the widget root filled from its props (`collapsible.onChange = onChange`). */
	readonly slots: Map<string, Prop>;
};

/** What `instance.name` is. */
type Field =
	| { readonly kind: 'cell'; readonly cell: string }
	| { readonly kind: 'handle'; readonly key: string; readonly plural: boolean }
	| {
			readonly kind: 'method';
			readonly statements: ReadonlyArray<SemanticHandlerStatement> | undefined;
			readonly parameters: ReadonlyArray<string>;
			readonly span?: SourceSpan;
	  }
	| { readonly kind: 'slot' }
	| {
			readonly kind: 'expr';
			readonly expression: SemanticExpression | undefined;
			/** The factory's `computed(...)` it reads, by name, which can run as a script computed. */
			readonly computed?: string;
			/** Where that computed's function is written, for one the factory returns without naming it. */
			readonly functionSpan?: SourceSpan;
	  };

/** A name whose members are what a native build reads: a state object split into one cell per field, or a shared instance. */
type ObjectRef =
	| {
			readonly kind: 'fields';
			readonly cells: ReadonlyMap<string, string>;
			readonly instance?: SharedInstance;
	  }
	| { readonly kind: 'instance'; readonly instance: SharedInstance };

/** What names mean where an expression is: the component whose state it reads, its props, rows' items and parameters. */
type Scope = {
	/** The analysis of the module whose template is being lowered. */
	readonly module: ModuleFacts;
	/** The tag each dynamic element (`<{tag}>`) takes in this instance, by host id. */
	readonly tags?: ReadonlyMap<string, string>;
	readonly component: string;
	/** This instance's cells by state name and by the analyzer's binding id. */
	readonly cells: {
		readonly byName: ReadonlyMap<string, string>;
		readonly byBinding: ReadonlyMap<string, string>;
	};
	/** Prefix of every id this component instance emits (`component-edge:0/` inside a child, empty at the root). */
	readonly prefix: string;
	/** Where children projected into a second @if arm are lowered again: the first copy's prefix, which keys its handles. */
	readonly handlePrefix?: string;
	/** The list whose rows this instance renders in: its state and async values are per row. */
	readonly row?: string;
	readonly event?: string;
	/** A click handler's event parameter: only the fields a tap has (`pressed`) may be read. */
	readonly opaque?: string;
	/** The element a tap landed on (`event.target`) and the one whose handler runs (`event.currentTarget`). */
	readonly pressed?: { readonly target: string; readonly currentTarget: string };
	/** A dismiss or pointer handler's event parameter, whose fields in `EVENT_FIELDS` it may read. */
	readonly carried?: { readonly name: string; readonly kind: CarriedEvent };
	/** In a text field's keydown or paste handler: `event.key` or the pasted text is the event's, and `preventDefault()` an op. */
	readonly typing?: 'keydown' | 'keyup' | 'paste';
	/** In a click handler: `event.detail` is the number of presses in a row. */
	readonly clicking?: true;
	/** In an animation event's handler: `event.animationName` and `event.elapsedTime` are the event's. */
	readonly animating?: true;
	/** In a form's submit handler: the form, which `event.preventDefault()` keeps from being sent. */
	readonly submitting?: string;
	readonly locals: ReadonlySet<string>;
	readonly items: ReadonlyMap<string, string>;
	/** A `@for`'s `index` name, by the `repeat` node whose row position it reads. */
	readonly indexes?: ReadonlyMap<string, string>;
	readonly props: ReadonlyMap<string, Prop>;
	/** Names whose members resolve to cells, handles and methods. */
	readonly objects: ReadonlyMap<string, ObjectRef>;
	/** Values bound to a called callback's or method's parameters, such as a sheet's `onChange` reading `false` on dismiss. */
	readonly args: ReadonlyMap<string, NativeExpr>;
	/** The shared instances of the subtree being rendered, by definition id. */
	readonly shared: ReadonlyMap<string, SharedInstance>;
	/** Props the caller passed that the component does not declare: written where it spreads `{...rest}`. */
	readonly rest?: ReadonlyArray<readonly [string, NativeExpr]>;
	/** Event callbacks this instance was given and does not declare: they run on the element its rest spreads onto. */
	readonly forwarded?: ReadonlyArray<Forwarded>;
	/** This instance's device objects by local name (`cam`), each with its payload id. */
	/** In a `shared()` factory's methods: the handles it declares (`const fieldEl = element()`), read by their own names. */
	readonly handles?: ReadonlyMap<string, { readonly key: string; readonly plural: boolean }>;
	readonly deviceObjects: ReadonlyMap<
		string,
		{ readonly id: string; readonly device: NativeDeviceObject }
	>;
	/** The nearest `@catch` around this markup: a handler's failed awaited device call writes its error there. */
	readonly catches?: HandlerCatch;
	/** In a handler: the names it calls as a `@catch`'s `reset`, by the analyzer's id of that `@try`. */
	readonly resets?: ReadonlyMap<string, string>;
	/** Where the expression being lowered is written: a refusal inside it points there. */
	readonly span?: SourceSpan;
	/**
	 * The web keeps this expression in the graph (a handler, a computed, a template read it re-derives), so a body `const`
	 * it reads is rebuilt from its definition each time; elsewhere the page renders it once and it keeps its first value.
	 */
	readonly live?: boolean;
	/** Inside a `@try` arm: the boundary, whose task cells its reads collect, and the name `@catch` binds its error to. */
	readonly boundary?: {
		/** The analyzer's id of the `@try`, which a handler's `reset` names. */
		readonly id: string;
		readonly tasks: Set<string>;
		readonly errorName?: string;
		readonly arm: 'try' | 'pending' | 'catch';
		readonly catches: HandlerCatch;
	};
};

/** A `@try`'s `@catch` as handlers inside its `@try` arm reach it: the cell made the first time one needs it. */
type HandlerCatch = { readonly cell: () => string; readonly used: () => boolean };

/** A call a handler or async computed makes, by the names it is called through (`['cam', 'takePhoto']`). */
type DeviceCallSite = {
	readonly callee: string;
	readonly calleePath: ReadonlyArray<string>;
	readonly arguments: ReadonlyArray<SemanticExpression>;
};

/** Calls every host implements with exact JavaScript meaning (`NativeBuiltin`). */
const BUILTINS = new Set<string>([
	'String',
	'Number',
	'Boolean',
	'Math.abs',
	'Math.floor',
	'Math.max',
	'Math.min',
	'Math.round',
	'encodeURIComponent',
] satisfies NativeBuiltin[]);

/** Methods with JavaScript meaning that return a new value; `reverse` mutates, so only a fresh array may take it. */
const METHODS = new Set<string>([
	'filter',
	'map',
	'findIndex',
	'find',
	'some',
	'every',
	'includes',
	'indexOf',
	'join',
	'concat',
	'slice',
	'reverse',
	'toReversed',
	'toUpperCase',
	'toLowerCase',
	'trim',
]);

/**
 * An element as a value while a handler is lowered (a handle, `event.target`): known when the app is built, so element
 * methods (`contains`, `getAttribute`) are answered then. It never reaches a payload.
 */
type ElementValue = { readonly element: string };
const elementValue = (node: string): NativeExpr => ({ element: node }) as unknown as NativeExpr;
const elementOf = (expr: NativeExpr | null | undefined): string | undefined =>
	expr && 'element' in expr ? (expr as unknown as ElementValue).element : undefined;
/**
 * A `Date` while an expression is lowered (`new Date()`): its time in milliseconds, read through `getTime()` or
 * `toISOString()`. It never reaches a payload: anything else a date does formats it in a time zone or locale.
 */
type DateValue = { readonly date: NativeExpr };
const dateValue = (time: NativeExpr): NativeExpr => ({ date: time }) as unknown as NativeExpr;
const dateOf = (expr: NativeExpr | null | undefined): NativeExpr | undefined =>
	expr && 'date' in expr ? (expr as unknown as DateValue).date : undefined;
function mentionsDate(expr: unknown): boolean {
	if (!expr || typeof expr !== 'object') return false;
	if ('date' in expr && (expr as DateValue).date && typeof (expr as DateValue).date === 'object')
		return true;
	return Object.values(expr).some((child) =>
		Array.isArray(child) ? child.some(mentionsDate) : mentionsDate(child),
	);
}
const DATE_AS_VALUE =
	'a date used as a value (shown, compared or joined), which the web turns into text in a time zone; read `.getTime()` or `.toISOString()`';
/** Methods of a date that do not depend on a time zone or locale. */
const DATE_TIME_METHODS = new Set(['getTime', 'valueOf']);
const DATE_ISO_METHODS = new Set(['toISOString', 'toJSON']);
/** Elements as JavaScript values while folding, so `===`, `??` and truthiness have their meaning. */
const ELEMENT_TOKENS = new Map<string, object>();
const elementToken = (node: string): object => {
	let token = ELEMENT_TOKENS.get(node);
	if (!token) ELEMENT_TOKENS.set(node, (token = { node }));
	return token;
};
const tokenElement = new WeakMap<object, string>();
/**
 * A promise the build can see through while a handler is lowered: what settles it, after which timers. It never reaches a
 * payload; an `await` of it becomes `after` ops.
 */
type Settle =
	| {
			readonly after: NativeExpr;
			readonly capture: ReadonlyArray<readonly [string, NativeExpr]>;
			readonly settles: Settle;
	  }
	| { readonly if: NativeExpr; readonly whenTrue: Settle; readonly whenFalse: Settle }
	| { readonly resolve: NativeExpr }
	| { readonly reject: NativeExpr };
const promiseValue = (settle: Settle): NativeExpr => ({ promise: settle }) as unknown as NativeExpr;
const settleOfValue = (expr: NativeExpr | null | undefined): Settle | undefined =>
	expr && 'promise' in expr ? (expr as unknown as { promise: Settle }).promise : undefined;
/** `new Error(message)` while a handler is lowered: only its `message` (and `name`) can be read. */
const errorValue = (message: NativeExpr): NativeExpr =>
	({ error: message }) as unknown as NativeExpr;
const messageOfError = (expr: NativeExpr | null | undefined): NativeExpr | undefined =>
	expr && 'error' in expr ? (expr as unknown as { error: NativeExpr }).error : undefined;
/** An op that marks where `event.preventDefault()` ran in a submit handler; checked, then taken out. */
const PREVENT = { op: 'prevent' } as unknown as NativeOp;

/** Whether a handler's sync policy cancels its event on every run, before any of its code can await or return. */
const preventsAlways = (policy: SemanticSyncPolicy | undefined): boolean =>
	!!policy &&
	'when' in policy &&
	policy.when.type === 'constant-truthy' &&
	!!policy.when.value &&
	policy.actions.includes('preventDefault');

/** Whether every way through `ops` runs `preventDefault()` before the handler's synchronous part ends. */
const prevents = (ops: ReadonlyArray<NativeOp>): boolean =>
	ops.some(
		(op) =>
			op === PREVENT || (op.op === 'if' && prevents(op.whenTrue) && prevents(op.whenFalse)),
	);
const withoutPrevent = (ops: ReadonlyArray<NativeOp>): NativeOp[] =>
	ops.flatMap((op): NativeOp[] =>
		op === PREVENT
			? []
			: op.op === 'if'
				? [
						{
							...op,
							whenTrue: withoutPrevent(op.whenTrue),
							whenFalse: withoutPrevent(op.whenFalse),
						},
					]
				: op.op === 'after'
					? [{ ...op, ops: withoutPrevent(op.ops) }]
					: [op],
	);

/** Whether an expression reads anything that can change while the app runs, so a value kept past an `await` is captured. */
function readsLive(expr: unknown): boolean {
	if (!expr || typeof expr !== 'object') return false;
	if (['cell', 'local', 'event', 'formData', 'item', 'route', 'field'].some((key) => key in expr))
		return true;
	return Object.values(expr).some((child) =>
		Array.isArray(child) ? child.some(readsLive) : readsLive(child),
	);
}

/** Whether ops use what only data has: a text field's text (`{ field }`, `fieldText`) or a press count (`{ event: 'detail' }`). */
const mentionsDataOnly = (tree: unknown): boolean => {
	if (!tree || typeof tree !== 'object') return false;
	if (
		!Array.isArray(tree) &&
		('field' in tree ||
			(tree as { event?: unknown }).event === 'detail' ||
			(tree as { op?: unknown }).op === 'fieldText')
	)
		return true;
	return Object.values(tree).some(mentionsDataOnly);
};

/** Whether `key` names a node anywhere in a tree of plain objects (an expression or a statement list). */
function mentionsKey(tree: unknown, key: string): boolean {
	if (!tree || typeof tree !== 'object') return false;
	if (!Array.isArray(tree) && key in tree) return true;
	return Object.values(tree).some((child) => mentionsKey(child, key));
}

/** Statements still to run once the list being lowered is done, in the scope they were written in. */
type Frame = {
	readonly statements: ReadonlyArray<SemanticHandlerStatement>;
	readonly scope: Scope;
	/** Where a rejected `await` in these statements goes. */
	readonly rejected?: Rejected;
};
/** A `catch`: the name its error is bound to, then the frames it runs (its body, then what follows the `try`). */
type Rejected = { readonly name?: string; readonly frames: ReadonlyArray<Frame> };
/** Where an `await` may stand: what runs after the current list, and where a rejection goes. */
type Continuation = { readonly next: ReadonlyArray<Frame>; readonly rejected?: Rejected };
type Lowered = { readonly ops: NativeOp[]; readonly returns: boolean; readonly awaited?: true };

/**
 * The awaited value of a statement that is an `await` (`await x;`, `y = await x`, `const y = await x`) and the statement
 * that reads it once settled as `name`; undefined when it awaits nothing, null when an `await` sits inside an expression.
 */
function awaitOf(statement: SemanticHandlerStatement):
	| {
			readonly value: SemanticExpression;
			readonly rewrite: (name: string) => SemanticHandlerStatement[];
	  }
	| undefined
	| null {
	const read = (name: string): SemanticExpression => ({ kind: 'read', name });
	if (statement.kind === 'await')
		return mentionsAwait(statement.value)
			? null
			: { value: statement.value, rewrite: () => [] };
	if (
		(statement.kind === 'assign' || statement.kind === 'const') &&
		statement.value.kind === 'await'
	)
		return mentionsAwait(statement.value.value)
			? null
			: {
					value: statement.value.value,
					rewrite: (name) => [{ ...statement, value: read(name) }],
				};
	if (statement.kind === 'try') return undefined;
	return mentionsAwait(statement) ? null : undefined;
}

function mentionsAwait(tree: unknown): boolean {
	if (!tree || typeof tree !== 'object') return false;
	if (!Array.isArray(tree) && (tree as { kind?: unknown }).kind === 'await') return true;
	// An `if` or `try` holds statements of its own: an `await` there is found when they are lowered.
	if (
		!Array.isArray(tree) &&
		((tree as { kind?: unknown }).kind === 'if' || (tree as { kind?: unknown }).kind === 'try')
	)
		return mentionsAwait((tree as { test?: unknown }).test);
	return Object.values(tree).some(mentionsAwait);
}

/** Whether a value only the build can hold (a promise, an error) is still inside an expression. */
function mentionsBuildValue(expr: unknown): boolean {
	if (!expr || typeof expr !== 'object') return false;
	if ('promise' in expr || 'error' in expr) return true;
	return Object.values(expr).some((child) =>
		Array.isArray(child) ? child.some(mentionsBuildValue) : mentionsBuildValue(child),
	);
}

/** Whether an expression holds an element value anywhere. */
function mentionsElement(expr: unknown): boolean {
	if (!expr || typeof expr !== 'object') return false;
	if ('element' in expr && typeof (expr as ElementValue).element === 'string') return true;
	if ('drawn' in expr && typeof expr.drawn === 'string') return true;
	if ('literal' in expr && expr.literal === NATIVE_UNBOUND_HANDLE) return true;
	return Object.values(expr).some((child) =>
		Array.isArray(child) ? child.some(mentionsElement) : mentionsElement(child),
	);
}

/**
 * A handler's element values as the node ids hosts read (elements are values there), or the first place one is read as
 * something else: a member or method of an element known when the app is built has no meaning a host evaluates.
 */
function elementsAsIds(value: unknown): { readonly value: unknown } | { readonly misuse: string } {
	if (Array.isArray(value)) {
		const items = value.map(elementsAsIds);
		const bad = items.find((item) => 'misuse' in item);
		return bad ?? { value: items.map((item) => (item as { value: unknown }).value) };
	}
	if (!value || typeof value !== 'object') return { value };
	const element = elementOf(value as NativeExpr);
	if (element !== undefined) return { value: { literal: element } };
	const shape = value as {
		member?: NativeExpr;
		property?: string;
		method?: string;
		target?: NativeExpr;
	};
	if (shape.member && elementOf(shape.member) !== undefined)
		return { misuse: `\`.${shape.property}\` of an element` };
	if (shape.method && shape.target && elementOf(shape.target) !== undefined)
		return { misuse: `\`.${shape.method}()\` of an element` };
	const out: Record<string, unknown> = {};
	for (const [key, inner] of Object.entries(value)) {
		// A `command` op's element known at build time is its node id as a string.
		const converted =
			key === 'node' &&
			inner &&
			typeof inner === 'object' &&
			elementOf(inner as NativeExpr) !== undefined
				? { value: elementOf(inner as NativeExpr) }
				: elementsAsIds(inner);
		if ('misuse' in converted) return converted;
		out[key] = converted.value;
	}
	return { value: out };
}

/** The passes of a `for...of` still to run, and the statements after it. */
type LoopPass = {
	readonly items: ReadonlyArray<unknown>;
	readonly name: string;
	readonly body: ReadonlyArray<SemanticFunctionStatement>;
	readonly after: ReadonlyArray<SemanticFunctionStatement>;
};

/** A folded value as an expression again: an element, or JSON as a literal, array or object. */
function expressionOfValue(value: unknown): NativeExpr | undefined {
	if (value && typeof value === 'object' && tokenElement.has(value))
		return elementValue(tokenElement.get(value)!);
	if (isScalar(value)) return { literal: value };
	if (Array.isArray(value)) {
		const items = value.map(expressionOfValue);
		return items.every(Boolean)
			? { array: items.map((item) => ({ spread: false, value: item! })) }
			: undefined;
	}
	if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
		const entries = Object.entries(value).map(
			([key, inner]) => [key, expressionOfValue(inner)] as const,
		);
		return entries.every(([, inner]) => inner)
			? { object: entries as (readonly [string, NativeExpr])[] }
			: undefined;
	}
	return undefined;
}

/** Where a pass of a loop over indices falls off its body without returning: on to the next index. */
const NEXT_PASS = { literal: null } as NativeExpr;

/** Modifier keys: a tap holds none. */
const TOUCH_MODIFIERS = new Set(['shiftKey', 'altKey', 'ctrlKey', 'metaKey']);

/** `a.b.c` as written, for naming a call the build refuses. */
const calleeText = (expression: SemanticExpression): string =>
	expression.kind === 'read'
		? expression.name
		: expression.kind === 'member'
			? `${calleeText(expression.object)}.${expression.property}`
			: '(value)';

/** Types whose `typeof` a native value answers exactly; `undefined` and `object` cannot be told apart from null. */
const EXACT_TYPES = new Set(['string', 'number', 'boolean']);

/** `typeof value === 'string'` (either side, `===` or `!==`) as the tested value and type, when the answer is exact. */
function typeTestOf(
	expression: Extract<SemanticExpression, { kind: 'binary' }>,
): { readonly value: SemanticExpression; readonly type: string } | undefined {
	if (expression.operator !== '===' && expression.operator !== '!==') return undefined;
	for (const [operand, other] of [
		[expression.left, expression.right],
		[expression.right, expression.left],
	] as const) {
		if (
			operand.kind === 'unary' &&
			operand.operator === 'typeof' &&
			other.kind === 'literal' &&
			typeof other.value === 'string' &&
			EXACT_TYPES.has(other.value)
		)
			return { value: operand.value, type: other.value };
	}
	return undefined;
}

const comparePaths = (a: ReadonlyArray<number>, b: ReadonlyArray<number>): number => {
	for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
	return a.length - b.length;
};

const isPrefix = (prefix: ReadonlyArray<number>, path: ReadonlyArray<number>): boolean =>
	prefix.length < path.length && prefix.every((step, i) => path[i] === step);

/** Builds the native view of a module's root component from its semantic graph, or refuses with diagnostics. */
export type NativeViewOptions = {
	/**
	 * A `<link rel="stylesheet">` with a fixed `href`: true when the build read that file (one the app serves), so it styles
	 * the page as the browser's load does; else the link is refused.
	 */
	readonly linkStylesheet?: (href: string) => boolean;
	/**
	 * A default import of a file the build reads as an asset (`import logo from './logo.png'`): the URL the app shows it
	 * by, as Vite gives the web its URL; undefined when the build does not read that file.
	 */
	readonly assetImport?: (specifier: string, importer: string) => string | undefined;
	/** The page's route when the module is a page: the router's pattern and its param names. */
	readonly route?: { readonly pattern: string; readonly params: ReadonlyArray<string> };
	/**
	 * Every analyzed module the build can reach, by filename, and how a specifier written in one module resolves to
	 * another's filename (relative or package). A resolved module with no analysis is reported in `missingModules`.
	 */
	readonly modules?: {
		readonly graphs: ReadonlyMap<string, SemanticGraphArtifact>;
		readonly resolve: (specifier: string, importer: string) => string | undefined;
	};
	/** An app build's routes: links and `navigate()` must name one of them, with its params. */
	readonly routes?: ReadonlyArray<{
		readonly pattern: string;
		readonly params: ReadonlyArray<string>;
	}>;
	/**
	 * The route the app's not-found page is under, when it has one: a path inside the app that no route matches opens it,
	 * as the web's router answers that path with the app's `pages/404.tsrx`.
	 */
	readonly notFound?: string;
	/** Routes of the app whose page did not build: a link to one opens the not-found page when there is one, else does nothing. */
	readonly unbuilt?: ReadonlySet<string>;
	/** Matches a path written in `navigate()` against the app's routes, as the router matches a URL. */
	readonly resolvePath?: (
		path: string,
	) =>
		| { readonly pattern: string; readonly params: Readonly<Record<string, string>> }
		| undefined;
	/**
	 * Where handlers run. `fallback` (the default): as data where they lower, else as their own JavaScript in the phone's
	 * script engine. `all`: as JavaScript wherever a script can run them, to check that both paths mean the same.
	 * `never`: data only.
	 */
	readonly scriptHandlers?: 'fallback' | 'all' | 'never';
	/** The phone this payload is for; without one it serves both, so its script is written for the engine that runs less. */
	readonly target?: 'ios' | 'android';
	/** The engine text the payload's script carries; conformance vectors write markers in its place. */
	readonly scriptEngine?: NativeScriptEngine;
	/** Keep elements' keydown handlers, which a script's `KeyboardEvent` can raise though a phone has no hardware keyboard. */
	readonly keyHandlers?: boolean;
	/** A module's source as the build read it, by filename: where a native build finds a value's own JavaScript. */
	readonly readSource?: (filename: string) => string | undefined;
	/**
	 * Where the app's site is served (`https://shop.example`): a URL from the root (`/api/products`) that the phone's
	 * JavaScript fetches resolves against it, as the web resolves one against the page's origin.
	 */
	readonly origin?: string;
	/** The path of the app's changes connection: the server sends a screen's async values their new answers after a write, and each such screen holds it. */
	readonly changes?: string;
};

/** One module's facts, indexed for lowering its templates. */
type ModuleFacts = ReturnType<typeof moduleFactsOf>;

function moduleFactsOf(graph: SemanticGraphArtifact) {
	const index = <T, K>(items: ReadonlyArray<T>, key: (item: T) => K) => {
		const map = new Map<K, T[]>();
		for (const item of items) map.set(key(item), [...(map.get(key(item)) ?? []), item]);
		return map;
	};
	const propNames = new Map<string, Map<string, string>>();
	for (const binding of graph.componentPropBindings) {
		const names = propNames.get(binding.componentName) ?? new Map<string, string>();
		if (binding.propPath?.length === 1) names.set(binding.localName, binding.propPath[0]!);
		propNames.set(binding.componentName, names);
	}
	return {
		graph,
		chunks: new Map(graph.markup.chunks.map((chunk) => [chunk.id, chunk])),
		propNames,
		readsByHost: index(graph.templateReads, (read) => read.hostNodeId),
		computedReads: new Map(
			graph.templateReads.flatMap((read) =>
				read.computedGraphNodeId && read.target.kind === 'text'
					? [[read.computedGraphNodeId, read] as const]
					: [],
			),
		),
		tagOf: new Map(graph.hostNodes.map((host) => [host.id, host.tagName])),
		/** Hosts carrying the bare `overlay` mark, which the overlay behaviour enlists. */
		overlayHosts: new Set(graph.overlays.map((overlay) => overlay.hostNodeId)),
		hostSpans: new Map(graph.hostNodes.map((host) => [host.id, host.sourceSpan])),
		branchSites: new Map(graph.branchSites.map((site) => [site.id, site])),
		propBindingIds: new Set(
			graph.graphBindings.flatMap((binding) => (binding.kind === 'prop' ? [binding.id] : [])),
		),
		edgesById: new Map(graph.componentEdges.map((edge) => [edge.id, edge])),
		eventsByHost: index(graph.events, (event) => event.hostNodeId),
		behaviorsByHost: index(
			graph.behaviors.map((behavior, at) => ({ behavior, at })),
			(entry) => entry.behavior.hostNodeId,
		),
		repeatsById: new Map(
			[...graph.keyedRepeats, ...(graph.unplacedProjectedRepeats ?? [])].map((repeat) => [
				repeat.id,
				repeat,
			]),
		),
		/** Each computed whose whole body asks where its part stands among its family's parts, by the computed's graph node. */
		rosterPositions: new Map(
			(graph.elementRosterPositions ?? []).map((roster) => [
				roster.computedGraphNodeId,
				roster,
			]),
		),
		/** Sync computeds by component, then name: a read of one inlines its expression. */
		computeds: graph.graphBindings.reduce((byComponent, binding) => {
			if (binding.kind !== 'computed') return byComponent;
			const names =
				byComponent.get(binding.componentName ?? '') ?? new Map<string, typeof binding>();
			names.set(binding.name, binding);
			return byComponent.set(binding.componentName ?? '', names);
		}, new Map<string, Map<string, SemanticGraphArtifact['graphBindings'][number]>>()),
		boundaries: new Map(graph.asyncBoundaries.map((boundary) => [boundary.id, boundary])),
		imports: new Map(
			graph.moduleImports
				.filter((entry) => !entry.typeOnly)
				.map((entry) => [entry.localName, entry]),
		),
		componentFacts: new Map(graph.components.map((component) => [component.name, component])),
		functions: new Map((graph.moduleFunctions ?? []).map((fn) => [fn.name, fn])),
		constants: new Map(
			(graph.moduleConstants ?? []).map((constant) => [constant.name, constant]),
		),
		bindingsById: new Map(graph.graphBindings.map((binding) => [binding.id, binding])),
		sharedDefinitions: new Map(
			graph.sharedDefinitions.map((definition) => [definition.id, definition]),
		),
		sharedInstancesByComponent: index(
			graph.sharedInstances,
			(instance) => instance.componentName ?? '',
		),
		handleBindingsByHost: index(graph.elementHandleBindings, (binding) => binding.hostNodeId),
		elementBindings: new Map(
			graph.graphBindings.flatMap((binding) =>
				binding.kind === 'element' && !binding.sharedDefinitionId
					? [[`${binding.componentName ?? ''}#${binding.name}`, binding.id] as const]
					: [],
			),
		),
	};
}

/** The refusal a native build reports for a construct with no native lowering yet, named in `message`. */
export function nativeUnsupported(message: string, span?: SourceSpan): CompilerDiagnostic {
	return {
		code: NATIVE_UNSUPPORTED_CODE,
		severity: 'error',
		phase: 'serialization',
		title: 'This component cannot be built for a native target yet',
		message,
		why: 'Native hosts build retained views from compiler facts and run handlers as data; this construct has no native lowering yet.',
		...(span ? { primarySpan: span } : {}),
		passId: 'native-view',
		suggestions: [],
		docsUrl: `https://markless.dev/errors/${NATIVE_UNSUPPORTED_CODE}`,
	};
}

const LANGUAGE_GLOBALS = new Set(NATIVE_SCRIPT_LANGUAGE_GLOBALS);
// A box's checkedness is the host's; a script's event cannot report it back yet.
const DATA_ONLY_EVENTS = new Set(['change']);
/** A select's own events: a choice that changes it fires `input`, reading the chosen value. */
const SELECT_EVENTS: ReadonlySet<string> = new Set(['input']);
const RENDER_UNSTEADY = new Set(['Date', 'crypto', 'performance']);
const GLOBAL_OBJECTS = new Set(NATIVE_SCRIPT_GLOBAL_OBJECTS);
/**
 * Whether a phone's script engine lacks this global outright: not the language's, not one the host provides, and not a
 * page's (those keep their own refusal, which says what the phone does instead).
 */
const phoneLacks = (name: string): boolean =>
	!LANGUAGE_GLOBALS.has(name) &&
	!GLOBAL_OBJECTS.has(name) &&
	!Object.hasOwn(NATIVE_SCRIPT_HOST_GLOBALS, name) &&
	!Object.hasOwn(NATIVE_SCRIPT_PAGE_GLOBALS, name) &&
	!Object.hasOwn(NATIVE_SCRIPT_PAGE_MEMBERS, name) &&
	name !== 'FormData';

const isScalar = (value: unknown): value is NativeScalar | null =>
	value === null ||
	typeof value === 'string' ||
	typeof value === 'boolean' ||
	(typeof value === 'number' && Number.isFinite(value));

/** Whether an expression reads a row's item. */
function readsItem(expr: NativeExpr): boolean {
	if (!expr || typeof expr !== 'object') return false;
	if ('item' in expr) return true;
	return Object.values(expr).some((child) =>
		Array.isArray(child)
			? child.some((one) => readsItem(Array.isArray(one) ? one[1] : one))
			: readsItem(child as NativeExpr),
	);
}

/** Whether an expression reads a row's item and nothing that changes after the row is built (no event, local or route). */
function readsItemOnly(expr: NativeExpr): boolean {
	let item = false;
	const walk = (node: unknown): boolean => {
		if (!node || typeof node !== 'object') return true;
		if (Array.isArray(node)) return node.every(walk);
		if ('item' in node) {
			item = true;
			return true;
		}
		if ('event' in node || 'local' in node || 'route' in node || 'element' in node)
			return false;
		return Object.values(node).every(walk);
	};
	return walk(expr) && item;
}

/** `for (const row of rows) if (row.contains(x)) return row;`: a loop that only finds the element holding `x`. */
function findsHolder(loop: Extract<SemanticFunctionStatement, { kind: 'each' }>): boolean {
	const [only, ...more] = loop.body;
	if (
		more.length > 0 ||
		only?.kind !== 'if' ||
		only.whenFalse.length > 0 ||
		only.whenTrue.length !== 1
	)
		return false;
	const test = only.test;
	const exit = only.whenTrue[0]!;
	return (
		test.kind === 'method' &&
		test.method === 'contains' &&
		test.object.kind === 'read' &&
		test.object.name === loop.name &&
		exit.kind === 'return' &&
		exit.value.kind === 'read' &&
		exit.value.name === loop.name
	);
}

const cellsOf = nativeExprCells;

/** The cells whose undefined or null can be the expression's value: never the left side of `??`. */
function nullishCellsOf(expr: NativeExpr): Set<string> {
	return 'logical' in expr && expr.logical === '??' ? nullishCellsOf(expr.right) : cellsOf(expr);
}

const BUILTIN_CALLS: Readonly<Record<string, (...args: never[]) => unknown>> = {
	String,
	Number,
	Boolean,
	'Math.abs': Math.abs,
	'Math.floor': Math.floor,
	'Math.max': Math.max,
	'Math.min': Math.min,
	'Math.round': Math.round,
};

/**
 * An expression's value at build time, with JavaScript's meaning, when it reads only literals and the cells' initial
 * values; `undefined` when it reads anything else. A state's first value and a widget root's seeds are made this way.
 */
function foldConstant(
	expr: NativeExpr,
	initial: (cell: string) => NativeValue | undefined,
): { readonly value: unknown } | undefined {
	const fold = (inner: NativeExpr) => foldConstant(inner, initial);
	if ('literal' in expr) return { value: expr.literal };
	if ('nonFinite' in expr) return { value: Number(expr.nonFinite) };
	const element = elementOf(expr);
	if (element !== undefined) {
		const token = elementToken(element);
		tokenElement.set(token, element);
		return { value: token };
	}
	if ('cell' in expr) {
		const value = initial(expr.cell);
		return value === undefined ? undefined : { value };
	}
	if ('unary' in expr) {
		const value = fold(expr.value);
		if (!value) return undefined;
		const v = value.value as number;
		if (expr.unary === 'typeof') return { value: typeof value.value };
		return { value: expr.unary === '!' ? !v : expr.unary === '-' ? -v : +v };
	}
	if ('binary' in expr) {
		const left = fold(expr.left);
		const right = fold(expr.right);
		if (!left || !right) return undefined;
		const l = left.value as number;
		const r = right.value as number;
		const results: Record<string, () => unknown> = {
			'+': () => l + r,
			'-': () => l - r,
			'*': () => l * r,
			'/': () => l / r,
			'%': () => l % r,
			'===': () => l === r,
			'!==': () => l !== r,
			'<': () => l < r,
			'<=': () => l <= r,
			'>': () => l > r,
			'>=': () => l >= r,
		};
		return { value: results[expr.binary]!() };
	}
	if ('logical' in expr) {
		const left = fold(expr.left);
		if (!left) return undefined;
		const pick =
			expr.logical === '&&'
				? !left.value
				: expr.logical === '||'
					? Boolean(left.value)
					: left.value !== null && left.value !== undefined;
		return pick ? left : fold(expr.right);
	}
	if ('if' in expr) {
		const test = fold(expr.if);
		return test ? fold(test.value ? expr.whenTrue : expr.whenFalse) : undefined;
	}
	if ('template' in expr) {
		let text = '';
		for (const part of expr.template) {
			if (typeof part === 'string') text += part;
			else {
				const value = fold(part);
				if (!value) return undefined;
				text += String(value.value);
			}
		}
		return { value: text };
	}
	if ('object' in expr) {
		const object: Record<string, unknown> = {};
		for (const [key, value] of expr.object) {
			const folded = fold(value);
			if (!folded) return undefined;
			object[key] = folded.value;
		}
		return { value: object };
	}
	if ('merge' in expr) {
		const object: Record<string, unknown> = {};
		for (const part of expr.merge) {
			const folded = fold(part);
			if (!folded) return undefined;
			if (folded.value === null) continue;
			if (typeof folded.value !== 'object' || Array.isArray(folded.value)) return undefined;
			Object.assign(object, folded.value);
		}
		return { value: object };
	}
	if ('array' in expr) {
		const array: unknown[] = [];
		for (const item of expr.array) {
			const folded = fold(item.value);
			if (!folded) return undefined;
			if (item.spread) array.push(...(folded.value as unknown[]));
			else array.push(folded.value);
		}
		return { value: array };
	}
	if ('member' in expr) {
		const object = fold(expr.member);
		if (!object) return undefined;
		const holder = object.value;
		if (expr.optional && holder == null) return { value: null };
		if (holder && typeof holder === 'object' && tokenElement.has(holder)) return undefined;
		if (expr.property === 'length' && (typeof holder === 'string' || Array.isArray(holder)))
			return { value: holder.length };
		return holder && typeof holder === 'object' && Object.hasOwn(holder, expr.property)
			? { value: (holder as Record<string, unknown>)[expr.property] }
			: undefined;
	}
	if ('call' in expr) {
		const args = expr.arguments.map(fold);
		if (args.some((arg) => !arg)) return undefined;
		const call = BUILTIN_CALLS[expr.call];
		return call
			? {
					value: (call as (...values: unknown[]) => unknown)(
						...args.map((arg) => arg!.value),
					),
				}
			: undefined;
	}
	return undefined;
}

export function createNativeViewPayload(
	graph: SemanticGraphArtifact,
	options: NativeViewOptions = {},
): NativeViewArtifact {
	const diagnostics: CompilerDiagnostic[] = [];
	const missingModules = new Set<string>();
	const refuse = (message: string, span?: SourceSpan): null => {
		diagnostics.push(nativeUnsupported(message, span));
		return null;
	};
	const refuseAs = (kind: NativeRefusalKind, message: string, span?: SourceSpan): null => {
		diagnostics.push(nativeRefusal(kind, message, span));
		return null;
	};
	const refuseAt = refuse;
	const features = new Set<NativeDeviceFeature>();
	const keptForScripts = (eventName: string) =>
		options.keyHandlers === true && eventName === 'keydown';
	const keyboardOnly = (what: string, span?: SourceSpan) => {
		diagnostics.push({
			code: NATIVE_KEYBOARD_ONLY_CODE,
			severity: 'warning',
			phase: 'serialization',
			title: 'A keyboard-only handler is left out of the native build',
			message: `${what} runs only from a hardware keyboard on a phone; native hosts have none yet, so it is left out`,
			why: 'A touch or a screen reader moves neither key events nor keyboard focus on iOS and Android.',
			...(span ? { primarySpan: span } : {}),
			passId: 'native-view',
			suggestions: [],
			docsUrl: `https://markless.dev/errors/${NATIVE_KEYBOARD_ONLY_CODE}`,
		});
	};
	const dropOnly = (what: string, span?: SourceSpan) => {
		diagnostics.push({
			code: NATIVE_DROP_ONLY_CODE,
			severity: 'warning',
			phase: 'serialization',
			title: 'A drop handler is left out of the native build',
			message: `${what} runs only while something is dragged onto it; native hosts take no drops yet, so it is left out`,
			why: 'A phone raises drag and drop events only when something is dragged onto the page from another app.',
			...(span ? { primarySpan: span } : {}),
			passId: 'native-view',
			suggestions: [],
			docsUrl: `https://markless.dev/errors/${NATIVE_DROP_ONLY_CODE}`,
		});
	};
	const mouseOnly = (what: string, span?: SourceSpan) => {
		diagnostics.push({
			code: NATIVE_MOUSE_ONLY_CODE,
			severity: 'warning',
			phase: 'serialization',
			title: 'A mouse-only handler is left out of the native build',
			message: `${what} runs only from a mouse or trackpad on a phone; native hosts have none yet, so it is left out`,
			why: 'A touch on iOS and Android scrolls and swipes without raising wheel events.',
			...(span ? { primarySpan: span } : {}),
			passId: 'native-view',
			suggestions: [],
			docsUrl: `https://markless.dev/errors/${NATIVE_MOUSE_ONLY_CODE}`,
		});
	};
	const androidOnly = (what: string, span?: SourceSpan) => {
		diagnostics.push({
			code: NATIVE_ANDROID_ONLY_CODE,
			severity: 'warning',
			phase: 'serialization',
			title: 'A long-press handler runs only on Android',
			message: `${what} runs only on Android, which raises it for a long press as Chrome does; Safari on iOS raises none, so the iOS app never runs it`,
			why: 'Chrome on Android raises `contextmenu` when a person long-presses an element; Safari on iOS raises it for no touch.',
			...(span ? { primarySpan: span } : {}),
			passId: 'native-view',
			suggestions: [],
			docsUrl: `https://markless.dev/errors/${NATIVE_ANDROID_ONLY_CODE}`,
		});
	};
	const elementSources = new Map<
		string,
		{ readonly element: string; readonly span?: SourceSpan }
	>();
	const done = (payload: NativeViewPayload | null): NativeViewArtifact => {
		if (payload && mentionsDate([payload.nodes, payload.handlers])) refuse(DATE_AS_VALUE);
		return finish(payload);
	};
	/** Whether a script function the payload keeps makes a `KeyboardEvent`; set once those functions are known. */
	let scriptsMakeKeys = (): boolean => false;
	const finish = (payload: NativeViewPayload | null): NativeViewArtifact => ({
		passId: 'native-view',
		payload: diagnostics.some((diagnostic) => diagnostic.severity === 'error') ? null : payload,
		features: [...features],
		diagnostics,
		...(missingModules.size > 0 ? { missingModules: [...missingModules] } : {}),
		...(!options.keyHandlers && scriptsMakeKeys() ? { raisesKeys: true as const } : {}),
		elementSources,
	});

	const root = graph.markup.root;
	if (!root) return done(refuse('the module has no root component'));
	const rootModule = moduleFactsOf(graph);
	const rootChunk = rootModule.chunks.get(root.templateId);
	if (!rootChunk) return done(refuse('the root template has no markup'));

	const moduleFactsByFile = new Map<string, ModuleFacts>([[graph.filename, rootModule]]);
	/** The module a specifier written in `importer` names, or undefined (and a request for its analysis) when not given. */
	const moduleAt = (importer: ModuleFacts, specifier: string): ModuleFacts | undefined => {
		const file = options.modules?.resolve(specifier, importer.graph.filename);
		return file === undefined ? undefined : moduleOfFile(file);
	};
	/** The module at `file`, or undefined (and a request for its analysis) when the build was not given it. */
	const moduleOfFile = (file: string): ModuleFacts | undefined => {
		const known = moduleFactsByFile.get(file);
		if (known) return known;
		const analysis = options.modules?.graphs.get(file);
		if (!analysis) {
			missingModules.add(file);
			return undefined;
		}
		const facts = moduleFactsOf(analysis);
		moduleFactsByFile.set(file, facts);
		return facts;
	};
	type Exported =
		| { readonly kind: 'component'; readonly module: ModuleFacts; readonly component: string }
		| { readonly kind: 'namespace'; readonly module: ModuleFacts };
	/** What `name` exported from `module` is, following re-exports (`export * as base`, `export { default as button }`). */
	const exported = (module: ModuleFacts, name: string, depth = 0): Exported | undefined => {
		if (depth > 16) return undefined;
		const own = module.graph.components.find((component) => component.exportName === name);
		if (own) return { kind: 'component', module, component: own.name };
		const reexports = module.graph.moduleGraphInterface?.reexports ?? [];
		const direct = reexports.find((entry) => entry.exportName === name);
		if (direct) {
			const target = moduleAt(module, direct.source);
			if (!target) return undefined;
			return direct.importedName === '*'
				? { kind: 'namespace', module: target }
				: exported(target, direct.importedName, depth + 1);
		}
		for (const entry of reexports) {
			if (entry.exportName !== '*' || entry.source.startsWith('@markless/icons')) continue;
			const target = moduleAt(module, entry.source);
			const found = target && exported(target, name, depth + 1);
			if (found) return found;
		}
		return undefined;
	};
	/** The component a tag names in `module` (`Stepper`, `base.button`), wherever it is defined. */
	const componentAt = (
		module: ModuleFacts,
		tag: string,
	): { readonly module: ModuleFacts; readonly component: string } | undefined => {
		const [local, ...members] = tag.split('.');
		if (members.length === 0 && module.chunks.has(`template:${local}`))
			return { module, component: local! };
		const entry = module.imports.get(local ?? '');
		if (!entry) return undefined;
		const source = moduleAt(module, entry.source);
		if (!source) return undefined;
		let found: Exported | undefined =
			entry.kind === 'namespace'
				? { kind: 'namespace', module: source }
				: exported(source, entry.importedName ?? 'default');
		for (const member of members)
			found = found?.kind === 'namespace' ? exported(found.module, member) : undefined;
		return found?.kind === 'component' ? found : undefined;
	};

	type ModuleFunction = { readonly module: ModuleFacts; readonly fn: SemanticModuleFunction };
	/** The module-level function `name` exported from `module`, following re-exports. */
	const exportedFunction = (
		module: ModuleFacts,
		name: string,
		depth = 0,
	): ModuleFunction | undefined => {
		if (depth > 16) return undefined;
		for (const fn of module.functions.values())
			if (fn.exportNames.includes(name)) return { module, fn };
		const reexports = module.graph.moduleGraphInterface?.reexports ?? [];
		const direct = reexports.find((entry) => entry.exportName === name);
		if (direct) {
			const target =
				direct.importedName === '*' ? undefined : moduleAt(module, direct.source);
			return target && exportedFunction(target, direct.importedName, depth + 1);
		}
		for (const entry of reexports) {
			if (entry.exportName !== '*') continue;
			const target = moduleAt(module, entry.source);
			const found = target && exportedFunction(target, name, depth + 1);
			if (found) return found;
		}
		return undefined;
	};
	type ModuleConstantAt = {
		readonly module: ModuleFacts;
		readonly constant: SemanticModuleConstant;
	};
	/** The module-level `const` `name` exported from `module`, following re-exports. */
	const exportedConstant = (
		module: ModuleFacts,
		name: string,
		depth = 0,
	): ModuleConstantAt | undefined => {
		if (depth > 16) return undefined;
		for (const constant of module.constants.values())
			if (constant.exportNames.includes(name)) return { module, constant };
		const reexports = module.graph.moduleGraphInterface?.reexports ?? [];
		const direct = reexports.find((entry) => entry.exportName === name);
		if (direct) {
			const target =
				direct.importedName === '*' ? undefined : moduleAt(module, direct.source);
			return target && exportedConstant(target, direct.importedName, depth + 1);
		}
		for (const entry of reexports) {
			if (entry.exportName !== '*') continue;
			const target = moduleAt(module, entry.source);
			const found = target && exportedConstant(target, name, depth + 1);
			if (found) return found;
		}
		return undefined;
	};
	/** The module-level `const` a bare name reads from `module`: one it declares, or a named import of one. */
	const constantAt = (module: ModuleFacts, name: string): ModuleConstantAt | undefined => {
		const own = module.constants.get(name);
		if (own) return { module, constant: own };
		const entry = module.imports.get(name);
		if (entry?.kind !== 'named' && entry?.kind !== 'default') return undefined;
		const source = moduleAt(module, entry.source);
		return (
			source &&
			exportedConstant(
				source,
				entry.kind === 'default' ? 'default' : (entry.importedName ?? name),
			)
		);
	};

	/** The function a call by bare name reaches from `module`: one it declares, or a named import of one. */
	const functionAt = (module: ModuleFacts, name: string): ModuleFunction | undefined => {
		const own = module.functions.get(name);
		if (own) return { module, fn: own };
		const entry = module.imports.get(name);
		if (entry?.kind !== 'named') return undefined;
		const source = moduleAt(module, entry.source);
		return source && exportedFunction(source, entry.importedName ?? name);
	};

	/** What each async value's cell settles to, with the module its function is written in. */
	const cellReturns = new Map<string, { readonly returns: SemanticValueSet; readonly module: ModuleFacts }>();
	/** A value set with each call by name replaced by what that function returns, as far as the modules tell. */
	const resolvedSet = (set: SemanticValueSet, module: ModuleFacts, depth = 0): SemanticValueSet => {
		if (depth > 16) return { kind: 'unknown' };
		if (set.kind === 'call') {
			const found = functionAt(module, set.callee);
			return found?.fn.returns ? resolvedSet(found.fn.returns, found.module, depth + 1) : { kind: 'unknown' };
		}
		if (set.kind === 'array') return { kind: 'array', elements: resolvedSet(set.elements, module, depth + 1) };
		if (set.kind === 'object')
			return {
				kind: 'object',
				fields: Object.fromEntries(
					Object.entries(set.fields).map(([name, field]) => [name, resolvedSet(field, module, depth + 1)]),
				),
			};
		return set;
	};
	/** What each computed gives, by the expression a read of it lowers to. */
	const computedReturns = new WeakMap<
		NativeExpr,
		{ readonly returns: SemanticValueSet; readonly module: ModuleFacts }
	>();
	/** What a list read from a computed or an async value's cell can hold, through the members it reads. */
	const listValueSet = (expr: NativeExpr): SemanticValueSet => {
		const computed = computedReturns.get(expr);
		if (computed) return resolvedSet(computed.returns, computed.module);
		if ('member' in expr && typeof expr.property === 'string') {
			const inner = expr.member;
			if ('cell' in inner && expr.property === 'value') {
				const source = cellReturns.get(inner.cell);
				return source ? resolvedSet(source.returns, source.module) : { kind: 'unknown' };
			}
			const object = listValueSet(inner);
			return object.kind === 'object' && Object.hasOwn(object.fields, expr.property)
				? object.fields[expr.property]!
				: { kind: 'unknown' };
		}
		return { kind: 'unknown' };
	};
	/** Each field of a list's items whose values are all literals, by its path joined with `.`. */
	const itemValuesOf = (list: NativeExpr) => {
		const set = listValueSet(list);
		const values: Record<string, ReadonlyArray<string | number | boolean | null>> = {};
		const visit = (item: SemanticValueSet, path: ReadonlyArray<string>) => {
			if (item.kind === 'literals' && path.length > 0) values[path.join('.')] = item.values;
			else if (item.kind === 'object')
				for (const [name, field] of Object.entries(item.fields)) visit(field, [...path, name]);
		};
		if (set.kind === 'array') visit(set.elements, []);
		return Object.keys(values).length > 0 ? values : undefined;
	};

	const cells: NativeViewPayload['cells'][number][] = [];
	const cellIndex = new Map<string, number>();
	/** Cells whose first value is `undefined` on the web; a native cell holds null there. */
	const undefinedFirst = new Set<string>();
	/** Whether ops read a row's cell whose first value is `undefined`: the engine sees a row's value as null there. */
	const readsUndefinedFirst = (tree: unknown): boolean => {
		if (!tree || typeof tree !== 'object') return false;
		const cell = (tree as { cell?: unknown }).cell;
		if (
			typeof cell === 'string' &&
			undefinedFirst.has(cell) &&
			cells[cellIndex.get(cell) ?? -1]?.row !== undefined
		)
			return true;
		return Object.values(tree).some(readsUndefinedFirst);
	};
	const holdsUndefined = (value: unknown): boolean =>
		value === undefined ||
		(value !== null && typeof value === 'object' && Object.values(value).some(holdsUndefined));
	const noteUndefined = (id: string, first: unknown) => {
		if (!holdsUndefined(first)) return;
		undefinedFirst.add(id);
		if (first !== null && typeof first === 'object')
			for (const [field, value] of Object.entries(first))
				if (holdsUndefined(value)) undefinedFirst.add(`${id}.${field}`);
	};
	/** Component instances an @if arm shows, by their cell prefix: their state starts over each time the arm shows them. */
	const armedPrefixes = new Map<string, NativeArmPlace>();
	/** The innermost arm a cell's component sits in, for plain state only (not kept, device, async, clock or seeded values). */
	/** state() written inside an @if arm, by its cell id (its fields are `<id>.<field>`): back to its first value each time the arm opens. */
	const armedCells = new Map<string, NativeArmPlace>();
	const armOfCell = (cell: NativeViewPayload['cells'][number]): NativeArmPlace | undefined => {
		if (
			cell.row ||
			cell.storage ||
			cell.device ||
			cell.object ||
			cell.task ||
			cell.async ||
			cell.clock
		)
			return undefined;
		const own =
			armedCells.get(cell.id) ??
			armedCells.get(cell.id.slice(0, Math.max(0, cell.id.lastIndexOf('.'))));
		if (own) return own;
		let found: { prefix: string; arm: NativeArmPlace } | undefined;
		for (const [prefix, arm] of armedPrefixes)
			if (cell.id.startsWith(prefix) && (!found || prefix.length > found.prefix.length))
				found = { prefix, arm };
		return found?.arm;
	};
	const addCell = (cell: NativeViewPayload['cells'][number]) => {
		if (cellIndex.has(cell.id)) return;
		cellIndex.set(cell.id, cells.length);
		cells.push(cell);
	};
	const initialOf = (cell: string): NativeValue | undefined => {
		const index = cellIndex.get(cell);
		return index === undefined || cells[index]!.clock ? undefined : cells[index]!.initial;
	};
	/** The clock as the page's render reads it: once, when the screen opens. */
	const OPEN_CLOCK = 'clock:open';
	const openClock = (): NativeExpr => {
		addCell({ id: OPEN_CLOCK, name: 'Date.now()', initial: 0, clock: true });
		return { cell: OPEN_CLOCK };
	};
	const setInitial = (cell: string, value: NativeValue) => {
		const index = cellIndex.get(cell)!;
		cells[index] = { ...cells[index]!, initial: value };
	};
	/** A state object becomes one cell per field (`press.pressed`), so each field can change, journal and style on its own. */
	const splitCells = (
		id: string,
		name: string,
		value: Record<string, NativeValue>,
		row: string | undefined,
	): Map<string, string> => {
		const fields = new Map<string, string>();
		for (const [field, initial] of Object.entries(value)) {
			fields.set(field, `${id}.${field}`);
			addCell({
				id: `${id}.${field}`,
				name: `${name}.${field}`,
				initial,
				...(row ? { row } : {}),
			});
		}
		return fields;
	};
	const isPlainObject = (value: unknown): value is Record<string, NativeValue> =>
		isNativeValue(value) &&
		value !== null &&
		typeof value === 'object' &&
		!Array.isArray(value);

	/** Cells, handles, methods and slots of one `shared()` instance, named by the component that created it. */
	const createInstance = (
		definition: SemanticSharedDefinition,
		module: ModuleFacts,
		prefix: string,
		row: string | undefined,
	): SharedInstance => {
		// The module that defines the factory owns its state and methods; another that links it may list its state too.
		const holds = (facts: ModuleFacts) =>
			facts.graph.graphBindings.some(
				(binding) => binding.sharedDefinitionId === definition.id,
			);
		const candidates = [module, ...moduleFactsByFile.values()];
		const owner =
			candidates.find(
				(facts) =>
					sharedDefinitionId(facts.graph.moduleId, definition.exportedName) ===
						definition.id && holds(facts),
			) ??
			candidates.find(holds) ??
			module;
		const byName = new Map<string, string>();
		const byBinding = new Map<string, string>();
		const objects = new Map<string, ObjectRef>();
		const instance: SharedInstance = {
			definition,
			module: owner,
			prefix,
			scope: undefined as unknown as Scope,
			fields: new Map(),
			slots: new Map(),
		};
		const handles = new Map(
			owner.graph.graphBindings.flatMap((binding) =>
				binding.sharedDefinitionId === definition.id && binding.kind === 'element'
					? [
							[
								binding.name,
								{ key: `${prefix}${binding.id}`, plural: binding.plural === true },
							] as const,
						]
					: [],
			),
		);
		instance.scope = {
			module: owner,
			component: '',
			handles,
			cells: { byName, byBinding },
			prefix,
			locals: new Set(),
			items: new Map(),
			props: new Map(),
			objects,
			args: new Map(),
			shared: new Map(),
			deviceObjects: new Map(),
		};
		const objectFields = new Map<string, Map<string, string>>();
		for (const binding of owner.graph.graphBindings) {
			if (binding.sharedDefinitionId !== definition.id || binding.kind !== 'state') continue;
			const id = `${prefix}${binding.id}`;
			let first: unknown = binding.initialValue;
			let known = binding.initialValueKnown === true;
			// A first value that reads module constants is fixed when the app is built, as the web evaluates it once.
			if (!known && binding.nativeExpression) {
				const lowered = attempt(() =>
					exprOf(
						binding.nativeExpression!,
						`the first value of \`${binding.name}\``,
						instance.scope,
					),
				);
				const folded =
					!lowered.failed && lowered.value && cellsOf(lowered.value).size === 0
						? foldConstant(lowered.value, initialOf)
						: undefined;
				lowered.rollBack();
				if (folded) {
					first = folded.value;
					known = true;
				}
			}
			const value = nativeInitialOf(first);
			noteUndefined(id, first);
			if (!known || !isNativeValue(value)) {
				refuse(
					`shared state \`${binding.name}\` of ${definition.name} needs a JSON initial value known at build time`,
				);
				continue;
			}
			if (isPlainObject(value)) {
				const fields = splitCells(id, binding.name, value, row);
				objectFields.set(binding.id, fields);
				objects.set(binding.name, { kind: 'fields', cells: fields, instance });
			} else {
				addCell({ id, name: binding.name, initial: value, ...(row ? { row } : {}) });
				byName.set(binding.name, id);
				byBinding.set(binding.id, id);
			}
		}
		for (const property of definition.returnProperties ?? []) {
			if (property.kind === 'method') {
				instance.fields.set(property.name, {
					kind: 'method',
					statements: property.nativeStatements,
					parameters: property.parameters ?? [],
					...(property.sourceSpan ? { span: property.sourceSpan } : {}),
				});
			} else if (property.kind === 'callback-slot') {
				instance.fields.set(property.name, { kind: 'slot' });
			} else {
				const binding = owner.bindingsById.get(property.graphNodeId);
				const fields = objectFields.get(property.graphNodeId);
				if (binding?.kind === 'element')
					instance.fields.set(property.name, {
						kind: 'handle',
						key: `${prefix}${binding.id}`,
						plural: binding.plural === true,
					});
				else if (fields && property.path.length === 1 && fields.has(property.path[0]!))
					instance.fields.set(property.name, {
						kind: 'cell',
						cell: fields.get(property.path[0]!)!,
					});
				else if (byBinding.has(property.graphNodeId) && property.path.length === 0)
					instance.fields.set(property.name, {
						kind: 'cell',
						cell: byBinding.get(property.graphNodeId)!,
					});
				else if (binding?.kind === 'computed')
					instance.fields.set(property.name, {
						kind: 'expr',
						expression: binding.nativeExpression,
						computed: binding.name,
						...(binding.nativeFunctionSpan
							? { functionSpan: binding.nativeFunctionSpan }
							: {}),
					});
			}
		}
		return instance;
	};

	const widgetRoots = new Map<string, string | undefined>();
	/** Each app-wide shared() definition's one instance on this screen. */
	const appInstances = new Map<string, SharedInstance>();
	/** The cells of those instances: the app holds them across its pages. */
	const appCells = new Set<string>();
	/** The component that roots a definition's widgets: the first in its module whose body seeds it. */
	const widgetRoot = (definition: SemanticSharedDefinition): string | undefined => {
		if (widgetRoots.has(definition.id)) return widgetRoots.get(definition.id);
		const owner = [...moduleFactsByFile.values()].find(
			(facts) =>
				sharedDefinitionId(facts.graph.moduleId, definition.exportedName) === definition.id,
		);
		let root: string | undefined;
		for (const [component, uses] of owner?.sharedInstancesByComponent ?? []) {
			const local = uses.find((use) => use.definitionId === definition.id)?.localName;
			if (local === undefined) continue;
			const seeds = owner!.componentFacts.get(component)?.native?.renderStatements ?? [];
			if (
				seeds.some((statement) => statement.kind === 'assign' && statement.target === local)
			) {
				root = component;
				break;
			}
		}
		const found = owner && root ? `${owner.graph.filename}#${root}` : undefined;
		widgetRoots.set(definition.id, found);
		return found;
	};

	/**
	 * The scope one component instance renders in: its props, its own state (state objects split into cells), the shared
	 * instances it resolves (reusing the subtree's, or creating them), and the writes its body makes while rendering,
	 * which set those cells' first values.
	 */
	const enterComponent = (
		module: ModuleFacts,
		component: string,
		prefix: string,
		props: ReadonlyMap<string, Prop>,
		shared: ReadonlyMap<string, SharedInstance>,
		includeModuleState: boolean,
		/** The list whose rows this instance renders in: its state is per row. */
		row?: string,
	): Scope => {
		const byName = new Map<string, string>();
		const byBinding = new Map<string, string>();
		const objects = new Map<string, ObjectRef>();
		const subtree = new Map(shared);
		const scope: Scope = {
			module,
			component,
			cells: { byName, byBinding },
			prefix,
			...(row ? { row } : {}),
			locals: new Set(),
			items: new Map(),
			props,
			objects,
			args: new Map(),
			shared: subtree,
			deviceObjects: new Map(),
		};
		for (const use of module.sharedInstancesByComponent.get(component) ?? []) {
			const definition =
				module.sharedDefinitions.get(use.definitionId) ??
				[...moduleFactsByFile.values()]
					.map((facts) => facts.sharedDefinitions.get(use.definitionId))
					.find(Boolean);
			if (!definition) {
				refuse(
					`${component} uses ${use.definitionName}, whose shared() definition the build did not analyze`,
				);
				continue;
			}
			if (definition.scope !== 'subtree') {
				const scopeName = definition.scope ?? 'app';
				// One instance for the whole screen, which every component joins, as the web's module-level one.
				if (scopeName === 'app') {
					const before = cells.length;
					const instance =
						appInstances.get(definition.id) ??
						createInstance(definition, module, 'app/', undefined);
					for (const cell of cells.slice(before)) appCells.add(cell.id);
					appInstances.set(definition.id, instance);
					subtree.set(definition.id, instance);
					objects.set(use.localName, { kind: 'instance', instance });
					continue;
				}
				refuse(`${definition.name}: shared() with scope \`${scopeName}\``);
				continue;
			}
			// As on the web, each rendered copy of the definition's root component starts a widget of its own (a checkbox inside
			// a checklist's checkbox), and every other part joins the nearest one above it.
			const known = subtree.get(definition.id);
			const instance =
				known && widgetRoot(definition) !== `${module.graph.filename}#${component}`
					? known
					: createInstance(definition, module, prefix, row);
			subtree.set(definition.id, instance);
			objects.set(use.localName, { kind: 'instance', instance });
		}
		const native = module.componentFacts.get(component)?.native;
		for (const binding of module.graph.graphBindings) {
			if (binding.kind !== 'state' || binding.sharedDefinitionId) continue;
			const moduleLevel = binding.componentName === undefined;
			if (!moduleLevel && binding.componentName !== component) continue;
			if (moduleLevel && !includeModuleState) {
				refuse(`top-level state \`${binding.name}\` in an imported module`);
				continue;
			}
			// Every storage() with one key is one value, as on the web: its cell is named after the key, not the instance.
			const id = moduleLevel || binding.storage ? binding.id : `${prefix}${binding.id}`;
			if (binding.armScope && !row)
				armedCells.set(id, {
					branch: `${prefix}${binding.armScope.branchSiteId}`,
					index: binding.armScope.arm,
				});
			let value: unknown = nativeInitialOf(binding.initialValue);
			noteUndefined(id, binding.initialValue);
			let known = binding.initialValueKnown === true;
			const initializer = native?.stateInitializers[binding.name];
			if (
				!known &&
				initializer?.kind === 'call' &&
				initializer.callee === 'Date.now' &&
				initializer.arguments.length === 0 &&
				!binding.storage
			) {
				// `state(Date.now())`: its first value is the clock when the page renders, so when the screen opens.
				byName.set(binding.name, id);
				byBinding.set(binding.id, id);
				addCell({
					id,
					name: binding.name,
					initial: 0,
					clock: true,
					...(row ? { row } : {}),
				});
				continue;
			}
			if (!known && initializer) {
				const lowered = attempt(() =>
					exprOf(initializer, `the first value of \`${binding.name}\``, {
						...scope,
						...(binding.sourceSpan ? { span: binding.sourceSpan } : {}),
					}),
				);
				const folded =
					!lowered.failed && lowered.value && foldConstant(lowered.value, initialOf);
				if (folded && lowered.value && cellsOf(lowered.value).size === 0) {
					value = folded.value;
					known = true;
					const absent = (e: SemanticExpression) =>
						e.kind === 'read' && absentProp(e.name, scope);
					if (absent(initializer)) undefinedFirst.add(id);
					else {
						undefinedFirst.delete(id);
						if (initializer.kind === 'object')
							for (const [field, e] of initializer.entries)
								if (absent(e)) undefinedFirst.add(`${id}.${field}`);
								else undefinedFirst.delete(`${id}.${field}`);
					}
				} else if (
					!lowered.failed &&
					lowered.value &&
					row &&
					!binding.storage &&
					cellsOf(lowered.value).size === 0 &&
					readsItemOnly(lowered.value)
				) {
					// `state({ value })` in a part a row renders: its first value is the row's item, read when the row is built.
					if ('object' in lowered.value) {
						const fields = new Map<string, string>();
						for (const [field, expr] of lowered.value.object) {
							fields.set(field, `${id}.${field}`);
							addCell({
								id: `${id}.${field}`,
								name: `${binding.name}.${field}`,
								initial: null,
								row,
								first: expr,
							});
						}
						objects.set(binding.name, { kind: 'fields', cells: fields });
					} else {
						byName.set(binding.name, id);
						byBinding.set(binding.id, id);
						addCell({
							id,
							name: binding.name,
							initial: null,
							row,
							first: lowered.value,
						});
					}
					continue;
				} else lowered.rollBack();
			}
			if (!known && !binding.storage && row) {
				refuse(
					`state \`${binding.name}\` of ${component}, which a @for row shows, takes a first value the build cannot know for each row; a native build takes one only when the screen opens`,
					binding.sourceSpan,
				);
				continue;
			}
			if (!known && !binding.storage) {
				const seed = attempt(() =>
					renderValue(
						initializer,
						() => scriptFacts(module)?.stateSeed(binding.componentName, binding.name),
						`the first value of \`${binding.name}\``,
						{ ...scope, ...(binding.sourceSpan ? { span: binding.sourceSpan } : {}) },
					),
				);
				if (seed.value && !seed.failed) {
					byName.set(binding.name, id);
					byBinding.set(binding.id, id);
					addCell({ id, name: binding.name, initial: null, seed: seed.value });
					continue;
				}
				seed.rollBack();
			}
			if (!known || !isNativeValue(value)) {
				refuse(
					`state \`${binding.name}\` needs a JSON initial value known at build time`,
					binding.sourceSpan,
				);
				continue;
			}
			if (row && binding.storage) {
				refuse(`storage \`${binding.name}\` of ${component}, which renders in a @for row`);
				continue;
			}
			if (isPlainObject(value) && !binding.storage) {
				objects.set(binding.name, {
					kind: 'fields',
					cells: splitCells(id, binding.name, value, row),
				});
				continue;
			}
			const kept = binding.storage ? initialOf(id) : undefined;
			if (kept !== undefined && JSON.stringify(kept) !== JSON.stringify(value)) {
				refuse(
					`storage \`${binding.name}\` of ${component} starts at ${JSON.stringify(value)}, but another storage() with key "${binding.storage!.key}" starts at ${JSON.stringify(kept)}`,
					binding.sourceSpan,
				);
				byName.set(binding.name, id);
				byBinding.set(binding.id, id);
				continue;
			}
			byName.set(binding.name, id);
			byBinding.set(binding.id, id);
			addCell({
				id,
				name: binding.name,
				initial: value,
				...(binding.storage ? { storage: { key: binding.storage.key } } : {}),
				...(row ? { row } : {}),
			});
		}
		for (const statement of native?.renderStatements ?? []) seed(statement, scope);
		return scope;
	};

	/** A write a widget root makes while rendering: a cell's first value, or a callback slot filled from a prop. */
	const seed = (statement: SemanticHandlerStatement, scope: Scope) => {
		const what = `${scope.component} while rendering`;
		if (statement.kind !== 'assign' || statement.path?.length !== 1) {
			refuse(
				`${what} runs ${statement.kind === 'unsupported' ? statement.construct : `a ${statement.kind} statement`}`,
			);
			return;
		}
		const object = scope.objects.get(statement.target);
		const fieldName = statement.path[0]!;
		const instance = object?.kind === 'instance' ? object.instance : object?.instance;
		const field = object?.kind === 'fields' ? undefined : instance?.fields.get(fieldName);
		if (
			field?.kind === 'slot' ||
			(object?.kind === 'fields' && instance?.fields.get(fieldName)?.kind === 'slot')
		) {
			const value = statement.value;
			const prop = value.kind === 'read' ? propOf(value.name, scope) : undefined;
			if (prop?.kind === 'callback') instance!.slots.set(fieldName, prop);
			else if (!(value.kind === 'read' && isPropName(value.name, scope)))
				refuse(
					`${what} fills \`${statement.target}.${fieldName}\` with something other than a callback prop`,
				);
			return;
		}
		const cell =
			object?.kind === 'fields'
				? object.cells.get(fieldName)
				: field?.kind === 'cell'
					? field.cell
					: undefined;
		if (!cell) {
			refuse(`${what} writes \`${statement.target}.${fieldName}\`, which is not state`);
			return;
		}
		const lowered = exprOf(
			statement.value,
			`${what}, \`${statement.target}.${fieldName}\``,
			scope,
		);
		if (!lowered) return;
		const folded = foldConstant(lowered, initialOf);
		const rowCell = cells[cellIndex.get(cell)!]!;
		// A part in a row seeds its state from what the row passes: the row's item, read once when the row is built.
		if (
			!folded &&
			cellsOf(lowered).size === 0 &&
			rowCell.row !== undefined &&
			readsItemOnly(lowered)
		) {
			cells[cellIndex.get(cell)!] = { ...rowCell, first: lowered };
			return;
		}
		if (cellsOf(lowered).size > 0 && rowCell.row === undefined) {
			cells[cellIndex.get(cell)!] = { ...rowCell, follows: lowered };
			undefinedFirst.delete(cell);
			return;
		}
		// An element handle passed down is known once the tree is bound: the host reads it when the screen opens.
		if (rowCell.row === undefined && cellsOf(lowered).size === 0 && mentionsDeferredHandle(lowered)) {
			cells[cellIndex.get(cell)!] = { ...rowCell, initial: null, seed: lowered };
			undefinedFirst.delete(cell);
			return;
		}
		if (!folded || cellsOf(lowered).size > 0 || !isNativeValue(folded.value)) {
			refuse(
				`${what} sets \`${statement.target}.${fieldName}\` from a value that follows state; pass a fixed value or leave the prop out`,
			);
			return;
		}
		const absent = statement.value.kind === 'read' && absentProp(statement.value.name, scope);
		if (absent) undefinedFirst.add(cell);
		else undefinedFirst.delete(cell);
		setInitial(cell, folded.value);
	};

	/** A prop given a computed (a template expression, a family's derived member) or a shared state field, lowered where it is written. */
	const graphValue = (
		prop: Extract<
			SemanticGraphArtifact['componentEdges'][number]['props'][number],
			{ kind: 'graph-reference' }
		>,
		scope: Scope,
	): NativeExpr | null => {
		const what = `the \`${prop.name}\` prop`;
		const own = scope.module.bindingsById.get(prop.graphNodeId);
		if (
			own?.kind === 'computed' &&
			!own.sharedDefinitionId &&
			prop.path.length === 0 &&
			own.nativeExpression
		) {
			if (!prop.nativeExpression) return exprOf(own.nativeExpression, what, scope);
			// Where data cannot lower it, the prop's own expression may still run as a script.
			const data = attempt(() => exprOf(own.nativeExpression, what, scope));
			if (data.failed) data.rollBack();
			return data.failed ? null : data.value;
		}
		const local =
			own?.kind === 'state' && !own.sharedDefinitionId
				? scope.objects.get(own.name)
				: undefined;
		if (local?.kind === 'fields' && prop.path.length === 1 && local.cells.has(prop.path[0]!))
			return { cell: local.cells.get(prop.path[0]!)! };
		for (const object of scope.objects.values()) {
			const instance = object.kind === 'instance' ? object.instance : object.instance;
			if (
				!instance ||
				!prop.graphNodeId.startsWith(
					`shared:${instance.module.graph.filename}#${instance.definition.name}/`,
				)
			)
				continue;
			const binding = instance.module.bindingsById.get(prop.graphNodeId);
			for (const [name, field] of instance.fields) {
				if (
					binding?.kind === 'computed' &&
					field.kind === 'expr' &&
					field.computed === binding.name &&
					prop.path.length === 0
				)
					return sharedExpr(
						instance,
						name,
						field.expression,
						field.computed,
						field.functionSpan,
					);
				if (
					binding?.kind === 'state' &&
					field.kind === 'cell' &&
					prop.path.length === 1 &&
					name === prop.path[0]
				)
					return { cell: field.cell };
			}
		}
		return null;
	};
	const propOf = (name: string, scope: Scope): Prop | undefined =>
		scope.props.get(scope.module.propNames.get(scope.component)?.get(name) ?? '');
	const isPropName = (name: string, scope: Scope): boolean =>
		scope.module.propNames.get(scope.component)?.has(name) === true;
	/** A prop the part was not given and has no default for, which reads `undefined` on the web. */
	const absentProp = (name: string, scope: Scope): boolean =>
		isPropName(name, scope) &&
		!propOf(name, scope) &&
		!Object.hasOwn(
			scope.module.componentFacts.get(scope.component)?.native?.propDefaults ?? {},
			name,
		);

	const cellOf = (name: string, scope: Scope): string | undefined => scope.cells.byName.get(name);
	const isRouterLink = (scope: Scope, name: string): boolean => {
		const entry = scope.module.imports.get(name);
		return entry?.source === '@markless/router' && entry.importedName === 'Link';
	};
	/** A link's params: strings fixed at build time, or values this build computes when the link is followed. */
	const linkParams = (
		prop: SemanticGraphArtifact['componentEdges'][number]['props'][number],
		scope: Scope,
	): Record<string, string | NativeExpr> | null => {
		const fixed =
			prop.kind === 'opaque'
				? prop.buildTimeValue?.value
				: prop.kind === 'serializable'
					? prop.value
					: undefined;
		if (
			fixed &&
			typeof fixed === 'object' &&
			Object.values(fixed).every((value) => typeof value === 'string')
		)
			return fixed as Record<string, string>;
		const tree = 'nativeExpression' in prop ? prop.nativeExpression : undefined;
		if (tree?.kind !== 'object') return null;
		const entries: [string, string | NativeExpr][] = [];
		for (const [name, value] of tree.entries) {
			const lowered = exprOf(value, `the link param \`${name}\``, scope);
			if (!lowered) return null;
			entries.push([
				name,
				'literal' in lowered && typeof lowered.literal === 'string'
					? lowered.literal
					: lowered,
			]);
		}
		return Object.fromEntries(entries);
	};
	/** A link to a page that did not build when the app has no not-found page: the tap leads nowhere. */
	const NO_ROUTE: { route: string; params: Record<string, string | NativeExpr> } = {
		route: '',
		params: {},
	};
	/** A link or `navigate()` target as a route pattern and params, checked against the app's routes when they are known. */
	/** A path inside the app (`/logout`), not another site (`//cdn.example`, `https://…`): only it falls to the not-found page. */
	const inApp = (start: string | NativeExpr | undefined) =>
		typeof start === 'string' && start.startsWith('/') && !start.startsWith('//');
	const linkRoute = (
		pattern: string,
		params: Record<string, string | NativeExpr>,
		span: SourceSpan | undefined,
	): { route: string; params: Record<string, string | NativeExpr> } | null => {
		if (options.unbuilt?.has(pattern))
			return options.notFound ? linkRoute(options.notFound, {}, span) : NO_ROUTE;
		const known =
			options.routes?.find((route) => route.pattern === pattern) ??
			(pattern === options.notFound ? { pattern, params: [] } : undefined);
		if (options.routes && !known)
			return refuse(`a link to ${pattern}, which is not a route of this app`, span);
		const names = Object.keys(params).sort().join(',');
		if (known && [...known.params].sort().join(',') !== names)
			return refuse(
				`a link to ${pattern} with the params ${names || 'none'}, not ${known.params.join(', ') || 'none'}`,
				span,
			);
		return { route: pattern, params };
	};
	/** A <Link> prop as the anchor's attribute value: fixed, or the expression it follows. */
	const linkAttribute = (
		prop: SemanticGraphArtifact['componentEdges'][number]['props'][number],
		edge: SemanticComponentEdge,
		scope: Scope,
	): NativeExpr | null => {
		const what = `the \`${prop.name}\` prop of a <Link>`;
		const span = prop.sourceSpan ?? edge.sourceSpan;
		if (prop.kind === 'serializable')
			return expressionOfValue(prop.value) ?? refuse(`${what} is not JSON`, span);
		if (
			prop.kind === 'graph-reference' &&
			prop.path.length === 0 &&
			scope.cells.byBinding.has(prop.graphNodeId)
		)
			return { cell: scope.cells.byBinding.get(prop.graphNodeId)! };
		if ((prop.kind === 'opaque' || prop.kind === 'graph-reference') && prop.nativeExpression)
			return exprOf(prop.nativeExpression, what, {
				...scope,
				...(span ? { span } : {}),
				...(prop.kind === 'graph-reference' ? { live: true } : {}),
			});
		return refuse(what, span);
	};
	/**
	 * The route an href built while rendering (`/notes/${id}`) opens: the one route whose segments it can match, each
	 * expression filling a whole `[name]` segment. Refused when an expression could also spell a fixed segment of
	 * another route, since the web's router decides that only when the link is followed.
	 */
	const pathRoute = (
		path: NativeExpr,
		span: SourceSpan | undefined,
	): { route: string; params: Record<string, string | NativeExpr> } | null => {
		const what = 'a <Link> whose href is built while the page renders';
		const parts = 'template' in path ? path.template : undefined;
		if (!parts || !options.routes)
			return refuse(`${what} from something other than a path with fixed segments`, span);
		const pieces = parts.map((part) =>
			typeof part !== 'string' && 'literal' in part && typeof part.literal === 'string'
				? part.literal
				: part,
		);
		if (typeof pieces[0] !== 'string' || !pieces[0].startsWith('/'))
			return refuse(`${what} that does not start with a fixed \`/\``, span);
		const segments: (string | NativeExpr)[][] = [[]];
		for (const piece of pieces) {
			if (typeof piece !== 'string') {
				segments.at(-1)!.push(piece);
				continue;
			}
			const [first, ...rest] = piece.split('/');
			if (first) segments.at(-1)!.push(first);
			for (const next of rest) segments.push(next ? [next] : []);
		}
		const filled = segments.filter((segment) => segment.length > 0);
		const shapes: (string | NativeExpr)[] = [];
		for (const segment of filled) {
			if (segment.every((piece) => typeof piece === 'string')) shapes.push(segment.join(''));
			else if (segment.length === 1) shapes.push(segment[0]!);
			else
				return refuse(
					`${what} with a segment that mixes fixed text and a value; a route param fills a whole segment`,
					span,
				);
		}
		const isParam = (part: string) =>
			part.startsWith('[') &&
			part.endsWith(']') &&
			!part.startsWith('[[') &&
			!part.startsWith('[...');
		const candidates = options.routes.flatMap((route) => {
			const pattern = route.pattern.split('/').filter((part) => part.length > 0);
			if (pattern.some((part) => part.startsWith('[') && !isParam(part)))
				return [{ route, exact: false, params: {} }];
			if (pattern.length !== shapes.length) return [];
			let exact = true;
			const params: Record<string, string | NativeExpr> = {};
			for (const [index, part] of pattern.entries()) {
				const shape = shapes[index]!;
				if (isParam(part))
					params[part.slice(1, -1)] =
						typeof shape === 'string' ? shape : { template: [shape] };
				else if (typeof shape !== 'string') exact = false;
				else if (shape !== part) return [];
			}
			return [{ route, exact, params }];
		});
		const [only] = candidates;
		if (candidates.length === 1 && only?.exact)
			return linkRoute(only.route.pattern, only.params, span);
		if (candidates.length === 0 && options.notFound && inApp(parts[0]))
			return linkRoute(options.notFound, {}, span);
		return refuse(
			candidates.length === 0
				? `${what} that matches no route of this app`
				: `${what} that could open ${candidates.map((candidate) => candidate.route.pattern).join(' or ')}; the web's router picks one only when it is followed`,
			span,
		);
	};
	const isPlatformSheet = (edge: SemanticComponentEdge): boolean =>
		edge.importSource === PLATFORM_PIECES_PACKAGE &&
		edge.importedName === PLATFORM_PIECES_NAMESPACE &&
		edge.importedMemberPath?.length === 1 &&
		edge.importedMemberPath[0] === 'sheet';
	/** `haptics.tap` for `['haptics', 'tap']` when `haptics` is this module's import from `@markless/device`. */
	const deviceName = (path: ReadonlyArray<string>, scope: Scope): string | undefined => {
		const [local, property, ...rest] = path;
		if (
			local === undefined ||
			property === undefined ||
			rest.length > 0 ||
			scope.locals.has(local)
		)
			return undefined;
		const entry = scope.module.imports.get(local);
		return entry?.source === DEVICE_MODULE && entry.importedName
			? `${entry.importedName}.${property}`
			: undefined;
	};
	/** `haptics.tap(...)` or `cam.takePhoto(...)`: a method called on a name, as the device reads it. */
	const methodCallSite = (expression: SemanticExpression | undefined): DeviceCallSite | null =>
		expression?.kind === 'method' && expression.object.kind === 'read'
			? {
					callee: `${expression.object.name}.${expression.method}`,
					calleePath: [expression.object.name, expression.method],
					arguments: expression.arguments,
				}
			: null;
	/** Whether a call site names `@markless/device` or one of this instance's device objects. */
	const isDeviceCallSite = (site: DeviceCallSite, scope: Scope): boolean => {
		const [local] = site.calleePath;
		return (
			deviceName(site.calleePath, scope) !== undefined ||
			(local !== undefined && !scope.locals.has(local) && scope.deviceObjects.has(local))
		);
	};
	const importsDevice = (name: string, scope: Scope): boolean =>
		!scope.locals.has(name) && scope.module.imports.get(name)?.source === DEVICE_MODULE;
	const deviceValueCell = (name: NativeDeviceValue): string => {
		const id = `device:${name}`;
		features.add(DEVICE_VALUES[name].feature);
		addCell({ id, name, initial: DEVICE_VALUES[name].initial, device: name });
		return id;
	};
	/** An async computed's value: its task cell's `value`, read only inside the `@try` arm that waits on it. */
	const asyncRead = (
		computed: SemanticGraphArtifact['graphBindings'][number],
		what: string,
		scope: Scope,
	): NativeExpr | null => {
		if (scope.boundary?.arm !== 'try')
			return refuse(`${what} reads the async value \`${computed.name}\` outside a @try`);
		const body = computed.nativeExpression;
		const call = methodCallSite(body?.kind === 'await' ? body.value : body);
		const device = call ? deviceName(call.calleePath, scope) : undefined;
		const id = `${scope.prefix}task:${computed.id}`;
		if (!call || device === undefined || !isDeviceCall(device) || !DEVICE_CALLS[device].async) {
			if (scriptTaskCell(computed, scope, what) === null) return null;
			scope.boundary.tasks.add(id);
			return { member: { cell: id }, property: 'value' };
		}
		if (!cells.some((cell) => cell.id === id)) {
			const args = call.arguments.map((argument) =>
				exprOf(argument, `the async value \`${computed.name}\``, {
					...scope,
					boundary: undefined,
				}),
			);
			if (!args.every((argument) => argument !== null)) return null;
			features.add(DEVICE_CALLS[device].feature);
			addCell({
				id,
				name: computed.name,
				initial: { state: 'pending' },
				task: { call: device, arguments: args as NativeExpr[] },
			});
		}
		scope.boundary.tasks.add(id);
		return { member: { cell: id }, property: 'value' };
	};
	const objects: { id: string; device: NativeDeviceObject; owner: string }[] = [];
	/** A component instance's device objects (`const cam = camera()`), each one per instance; `own` names their owner node. */
	const instanceObjects = (module: ModuleFacts, component: string, prefix: string) => {
		const made: { id: string; device: NativeDeviceObject; owner: string }[] = [];
		const byName = new Map(
			(module.graph.deviceObjects ?? []).flatMap((fact) => {
				if (fact.componentName !== component || !Object.hasOwn(DEVICE_OBJECTS, fact.device))
					return [];
				const object = {
					id: `object:${prefix}${fact.name}`,
					device: fact.device as NativeDeviceObject,
					owner: '',
				};
				if (!objects.some((known) => known.id === object.id)) {
					objects.push(object);
					made.push(object);
				}
				features.add(DEVICE_OBJECTS[object.device].feature);
				return [[fact.name, object] as const];
			}),
		);
		return {
			byName,
			/** The instance's first node owns its objects: they live while it is shown. */
			own: (firstNode: number) => {
				const owner = nodes[firstNode];
				if (made.length > 0 && !owner)
					refuse(`<${component}> makes a device object and renders nothing`);
				for (const object of made) object.owner = owner?.id ?? '';
			},
		};
	};
	/** A device object's field (`cam.ready`) as its device cell. */
	const objectFieldCell = (
		local: string,
		object: { id: string; device: NativeDeviceObject },
		field: string,
		what: string,
	): string | null => {
		const name = `${object.device}.${field}`;
		if (!isDeviceValue(name) || !('object' in DEVICE_VALUES[name]))
			return refuse(
				`${what} reads \`${local}.${field}\`, which a ${object.device} has no native field for yet`,
			);
		const id = `${object.id}:${field}`;
		addCell({
			id,
			name: `${local}.${field}`,
			initial: DEVICE_VALUES[name].initial,
			device: name,
			object: object.id,
		});
		return id;
	};
	const isDeviceValue = (name: string): name is NativeDeviceValue =>
		Object.hasOwn(DEVICE_VALUES, name);
	const isDeviceCall = (name: string): name is NativeDeviceCall =>
		Object.hasOwn(DEVICE_CALLS, name);
	const scriptMode = options.scriptHandlers ?? 'fallback';
	const factsByFile = new Map<string, ScriptFacts | undefined>();
	/** A module's script facts, from its source as the build read it; none when the build was given no source. */
	const scriptFacts = (module: ModuleFacts): ScriptFacts | undefined => {
		const file = module.graph.filename;
		if (!factsByFile.has(file)) {
			const source = options.readSource?.(file);
			// JavaScriptCore runs classes as written; Hermes runs none, so a build that may reach Android lowers them.
			const classes = options.target === 'ios' ? 'keep' : 'lower';
			// A definition from another module is not in this module's phone script, so its instance is bound, not re-run.
			const sharedCalls = new Set(
				module.graph.sharedInstances.flatMap((use) => {
					const definition = module.sharedDefinitions.get(use.definitionId);
					const own =
						definition !== undefined &&
						sharedDefinitionId(module.graph.moduleId, definition.exportedName) ===
							use.definitionId;
					return !own && use.sourceSpan?.filename === file ? [use.sourceSpan.start] : [];
				}),
			);
			factsByFile.set(
				file,
				source === undefined ? undefined : scriptFactsOf(source, file, classes, sharedCalls),
			);
		}
		return factsByFile.get(file);
	};
	const readScript = (module: ModuleFacts, span: SourceSpan | undefined) =>
		span && scriptFacts(module)?.value(span);
	const listScript = (
		module: ModuleFacts,
		rowHost: string | undefined,
		collectionSpan: SourceSpan | undefined,
	) => {
		const span =
			rowHost && module.graph.hostNodes.find((host) => host.id === rowHost)?.sourceSpan;
		if (span) return scriptFacts(module)?.forList(span);
		// Rows that are a component have no row element; the list is found where it is written.
		return collectionSpan ? scriptFacts(module)?.value(collectionSpan) : undefined;
	};
	/** Script functions by where they are written; each payload numbers its own. */
	const scriptFunctions = new Map<
		string,
		{
			readonly id: string;
			readonly module: ModuleFacts;
			readonly fact: SemanticScriptFunction;
			/** The async values it reads as their settled values (`__settled` in the engine). */
			settled?: ReadonlyArray<string>;
		}
	>();
	const scriptServices = new Set<NativeScriptService>();
	/** Task cells whose script is being lowered: an async value that reads one of them back would never settle. */
	const taskCellsBuilding = new Set<string>();
	/** The web standards a script uses, whose code the build adds for engines that lack them. */
	const scriptStandards = new Set<NativeScriptStandard>();
	let scriptBindsPageUrl = false;
	let scriptChanges: string | undefined;
	/** The next name read may be the page's `url` as a whole: a member read's object, or a script's binding. */
	let pageUrlReadable = false;
	/** A script adds listeners to the document, so the hosts report every touch for them. */
	let documentEvents = false;
	scriptsMakeKeys = () =>
		[...scriptFunctions.values()].some(({ fact }) =>
			fact.globals.some(
				(global) =>
					global.reach !== 'typeof' && (global.property ?? global.name) === 'KeyboardEvent',
			),
		);
	let scriptNamesDomClasses = false;
	/** Forms whose submit handler runs as JavaScript: their script may build FormData from the form it is given. */
	const scriptSubmits = new Set<string>();
	/** A drawing's geometry follows state, so the engine carries the svg grammars. */
	let svgGeometry = false;
	/**
	 * A `d` or `viewBox` that follows state, as the engine turns it into numbers: the outline as Dragon's verb-coded numbers
	 * (or the viewBox's four), space-separated, so no phone parses SVG.
	 */
	const geometryOf = (
		kind: 'path' | 'viewBox',
		value: NativeExpr,
		module: ModuleFacts,
	): NativeExpr => {
		svgGeometry = true;
		const key = `${module.graph.filename}\0svg:${kind}`;
		let id = scriptFunctions.get(key)?.id;
		if (!id) {
			id = `fn:${scriptFunctions.size}`;
			scriptFunctions.set(key, {
				id,
				module,
				fact: {
					code: `return function () { return ${kind === 'path' ? '__svgPath' : '__svgViewBox'}(__s.v); };`,
					names: [],
					module: [],
					imports: [],
					globals: [],
					framework: [],
					unsupported: [],
					navigates: [],
					devices: [],
					span: { filename: module.graph.filename, start: 0, end: 0 },
				},
			});
		}
		return { script: id, bindings: { v: { value } } };
	};
	const refuseScript = (message: string, span?: SourceSpan): null => {
		diagnostics.push(nativeRefusal('javascript', message, span));
		return null;
	};
	/** Whether a script's `navigate()` calls can open a page: the host matches each path against the app's routes. */
	function checkNavigates(navigates: ReadonlyArray<SourceSpan>, what: string): boolean {
		if (navigates.length === 0) return true;
		if (options.routes && options.route) {
			scriptServices.add('navigate');
			return true;
		}
		for (const span of navigates)
			refuseScript(
				`${what} calls \`navigate\` from @markless/router inside JavaScript that runs on the phone, which needs the app's routes; build the app, not one component`,
				span,
			);
		return false;
	}

	/** A script's `@markless/device` calls: the host makes each, and the app declares what each needs. */
	function checkDevices(devices: SemanticScriptFunction['devices']): void {
		if (devices.length === 0) return;
		scriptServices.add('device');
		for (const { call } of devices)
			features.add(DEVICE_CALLS[call as NativeDeviceCall].feature);
	}

	/** Dependency reads already warned of: a statement is checked again each time a script that reaches it is built. */
	const warnedReads = new Set<string>();
	/** Whether every global a script reads is one a phone's engine has; refuses each other one by name, file and line. */
	function checkGlobals(
		globals: ReadonlyArray<SemanticScriptGlobal>,
		what: string,
		rendering: boolean,
		forms: boolean,
	): boolean {
		let ok = true;
		for (const global of globals) {
			if (global.reach === 'typeof') continue;
			// Dependency code the app cannot change: the read throws, naming its line, only if a phone ever reaches it.
			if (global.standIn) {
				const read = `${global.span.filename}\0${global.span.start}`;
				if (warnedReads.has(read)) continue;
				warnedReads.add(read);
				diagnostics.push({
					code: NATIVE_DEPENDENCY_GLOBAL_CODE,
					severity: 'warning',
					phase: 'serialization',
					title: "Dependency code reads a global a phone's script engine lacks",
					message: `${what} reads \`${global.name}\`, which a phone's script engine does not provide; it is dependency code, so the build keeps it, and a phone that reaches this read throws a ReferenceError naming it`,
					why: "Libraries often read a web global only behind a feature test or for an input the app never passes. A phone's engine has the language, timers, fetch and console but no other web globals; the same read in the app's own code is refused.",
					primarySpan: global.span,
					passId: 'native-view',
					suggestions: [],
					docsUrl: `https://markless.dev/errors/${NATIVE_DEPENDENCY_GLOBAL_CODE}`,
				});
				continue;
			}
			const name =
				GLOBAL_OBJECTS.has(global.name) && global.property !== undefined
					? global.property
					: global.name;
			if (name === 'FormData' && forms) continue;
			// Every engine has the runtime's FormData; only one built from a form outside its submit handler would differ from the web.
			if (name === 'FormData' && !global.constructedWithArguments) continue;
			if (GLOBAL_OBJECTS.has(name) && name === 'globalThis' && global.property === undefined)
				continue;
			if (LANGUAGE_GLOBALS.has(name)) continue;
			if (
				name === global.name &&
				global.member !== undefined &&
				Object.hasOwn(NATIVE_SCRIPT_PAGE_MEMBERS, name) &&
				NATIVE_SCRIPT_PAGE_MEMBERS[name]!.includes(global.member)
			) {
				if (name === 'document' && global.member !== 'activeElement') documentEvents = true;
				if (!rendering || global.deferred) continue;
				ok = false;
				refuseScript(
					`${what} reads \`${name}.${global.member}\` while rendering; a phone answers it only in a handler`,
					global.span,
				);
				continue;
			}
			const service = Object.hasOwn(NATIVE_SCRIPT_HOST_GLOBALS, name)
				? NATIVE_SCRIPT_HOST_GLOBALS[name]
				: undefined;
			if ((service === 'media' || service === 'screen') && rendering) {
				ok = false;
				refuseScript(
					`${what} reads \`${name}\` while rendering; a phone answers ${service === 'media' ? 'a media query' : 'it'} only in a handler`,
					global.span,
				);
				continue;
			}
			if (service) {
				if (service === 'url' || service === 'encoding' || service === 'abort') {
					scriptStandards.add(service);
					// AbortSignal.timeout aborts from a timer.
					if (service === 'abort') scriptServices.add('timers');
				} else if (service !== 'engine') scriptServices.add(service);
				if (Object.hasOwn(NATIVE_SCRIPT_DOM_CLASSES, name)) scriptNamesDomClasses = true;
				continue;
			}
			if (global.reach === 'ifPresent') continue;
			const page = Object.hasOwn(NATIVE_SCRIPT_PAGE_GLOBALS, name)
				? NATIVE_SCRIPT_PAGE_GLOBALS[name]
				: undefined;
			// Read off the global object, a name the phone lacks is undefined, as in a browser that lacks it.
			if (name === global.property && !page) continue;
			ok = false;
			const spelled = name === global.name ? name : `${global.name}.${name}`;
			refuseScript(
				page
					? `${what} uses \`${spelled}\`: ${page}`
					: `${what} uses \`${spelled}\`, which a phone's script engine does not provide`,
				global.span,
			);
		}
		return ok;
	}

	/** The payload's id of a script function, registered once; null when it uses what no phone script has. */
	function scriptFunctionId(
		fact: SemanticScriptFunction,
		module: ModuleFacts,
		what: string,
		rendering = false,
		forms = false,
	): string | null {
		const key = `${fact.span.filename}\0${fact.span.start}`;
		const known = scriptFunctions.get(key);
		if (known) return known.id;
		let ok = checkGlobals(fact.globals, what, rendering, forms);
		if (!checkNavigates(fact.navigates, what)) ok = false;
		checkDevices(fact.devices);
		for (const use of fact.framework) {
			ok = false;
			refuseScript(
				`${what} calls \`${use.name}\` from ${use.source} inside JavaScript that runs on the phone, which it cannot reach there yet`,
				use.span,
			);
		}
		for (const construct of fact.unsupported) {
			ok = false;
			refuseScript(
				`${what} uses ${construct.construct}, which a phone's script cannot run`,
				construct.span,
			);
		}
		if (!ok) return null;
		const entry = { id: `fn:${scriptFunctions.size}`, module, fact };
		// What the function reaches in its modules is refused now, while the handler can still stay data.
		const before = diagnostics.length;
		const services = [...scriptServices];
		buildScript([entry], forms);
		scriptServices.clear();
		for (const service of services) scriptServices.add(service);
		if (diagnostics.slice(before).some((diagnostic) => diagnostic.severity === 'error'))
			return null;
		scriptFunctions.set(key, entry);
		return entry.id;
	}

	/** What each name a script function reads from its component means there: a cell, a state object's cells, or a value. */
	/**
	 * A shared object's members as a script reads them: cells it may write, element handles as proxies, values, and its
	 * methods as script functions; a computed, which only reads, gets the object without methods.
	 */
	function sharedMembers(
		instance: SharedInstance,
		name: string,
		reading: boolean,
		span: SourceSpan | undefined,
		used?: ReadonlyArray<string>,
	): Record<string, NativeScriptBinding> | null {
		const members: Record<string, NativeScriptBinding> = {};
		for (const [field, member] of instance.fields) {
			const label = `\`${name}.${field}\``;
			if (member.kind === 'cell') members[field] = { cell: member.cell };
			else if (member.kind === 'method') {
				if (reading) continue;
				// A method the script never names is not bound, so a method the build cannot read does not refuse it.
				if (used && !used.includes(field)) continue;
				if (!member.span)
					return refuseScript(
						`${label} has no source the build read, so it cannot run as JavaScript`,
						span,
					);
				const method = methodBinding(instance, member.span, label);
				if (!method) return null;
				members[field] = method;
			} else if (member.kind === 'handle') {
				// A computed never reads an element handle (the web refuses it), so only a handler's object carries them.
				if (reading) continue;
				const value = handleValue(member.key, member.plural, label);
				if (!value) return null;
				members[field] = { elements: value };
			} else if (member.kind === 'expr' && member.expression) {
				const value = sharedExpr(
					instance,
					field,
					member.expression,
					member.computed,
					member.functionSpan,
				);
				if (!value) return null;
				members[field] = mentionsElement(value) ? { elements: value } : { value };
			}
		}
		return members;
	}

	function scriptBindings(
		fact: SemanticScriptFunction,
		scope: Scope,
		what: string,
		reading = false,
		forms = false,
		settled?: string[],
	): Record<string, NativeScriptBinding> | null {
		const was = scriptReading;
		scriptReading = true;
		try {
			return scriptBindingsOf(fact, scope, what, reading, forms, settled);
		} finally {
			scriptReading = was;
		}
	}

	function scriptBindingsOf(
		fact: SemanticScriptFunction,
		scope: Scope,
		what: string,
		reading: boolean,
		forms: boolean,
		settled?: string[],
	): Record<string, NativeScriptBinding> | null {
		const bindings: Record<string, NativeScriptBinding> = {};
		let ok = true;
		for (const { name, written, span, calledOnly, membersOnly } of fact.names) {
			const upstream =
				settled && !written && !scope.locals.has(name) ? asyncComputedOf(name, scope) : undefined;
			if (settled && upstream) {
				const cell = scriptTaskCell(upstream, scope, `${what}'s \`${name}\``);
				if (cell === null) {
					ok = false;
					continue;
				}
				bindings[name] = { cell };
				settled.push(name);
				continue;
			}
			const prop = propOf(name, scope);
			if (prop?.kind === 'callback') {
				const callback = written
					? undefined
					: prop.span && scriptFacts(prop.scope.module)?.handler(prop.span);
				const label = `the \`${name}\` function ${what} calls`;
				const fn =
					callback && scriptFunctionId(callback, prop.scope.module, label, false, forms);
				const own =
					callback && fn && scriptBindings(callback, prop.scope, label, false, forms);
				if (!fn || !own) {
					ok = false;
					if (!callback)
						refuseScript(
							written
								? `${what} assigns \`${name}\`, which is not state`
								: `${what} calls \`${name}\`, a function whose source the build did not read`,
							span,
						);
					continue;
				}
				bindings[name] = { callback: fn };
				for (const [inner, binding] of Object.entries(own))
					bindings[`${name}.${inner}`] = binding;
				continue;
			}
			const object = scope.objects.get(name);
			if (object?.kind === 'fields') {
				bindings[name] = { fields: Object.fromEntries(object.cells) };
				continue;
			}
			// A family's shared object, or the accessor that returns it, reaches the script member by member.
			const owned =
				object?.kind === 'instance'
					? object.instance
					: [...scope.objects.values()].find(
							(candidate): candidate is Extract<ObjectRef, { kind: 'instance' }> =>
								candidate.kind === 'instance' &&
								candidate.instance.definition.name === name,
						)?.instance;
			if (owned && !scope.locals.has(name)) {
				const members = sharedMembers(owned, name, reading, span, membersOnly);
				if (!members) {
					ok = false;
					continue;
				}
				bindings[name] =
					object?.kind === 'instance' ? { object: members } : { shared: members };
				continue;
			}
			const device = object ? undefined : scope.deviceObjects.get(name);
			if (
				device &&
				!written &&
				calledOnly?.every((method) => {
					const call = `${device.device}.${method}`;
					return isDeviceCall(call) && 'object' in DEVICE_CALLS[call];
				})
			) {
				scriptServices.add('device');
				bindings[name] = { device: device.device, object: device.id };
				continue;
			}
			if (device) {
				ok = false;
				refuseScript(
					`${what} uses \`${name}\` (a device object) other than to call its methods, which JavaScript on a phone cannot do yet`,
					span,
				);
				continue;
			}
			const read = attempt(() => {
				pageUrlReadable = true;
				return exprOf({ kind: 'read', name }, `${what}'s \`${name}\``, scope);
			});
			if (read.value && 'cell' in read.value && !read.failed) {
				bindings[name] = { cell: read.value.cell };
				continue;
			}
			if (written) {
				read.rollBack();
				ok = false;
				refuseScript(`${what} assigns \`${name}\`, which is not state`, span);
				continue;
			}
			if (read.failed || !read.value) {
				const added = read.value === null || read.failed;
				read.rollBack();
				if (added) {
					ok = false;
					refuseScript(
						`${what} reads \`${name}\`, which JavaScript on a phone cannot reach (not state, a prop value, a row item or a computed)`,
						span,
					);
				}
				continue;
			}
			if ('route' in read.value && read.value.route === 'url') {
				const unplaced =
					options.origin === undefined
						? membersOnly === undefined
							? [null]
							: membersOnly.filter((member) => !PAGE_URL_ORIGINLESS_MEMBERS.has(member))
						: [];
				if (unplaced.length > 0) {
					ok = false;
					refuseScript(
						unplaced[0] === null
							? `${what} uses the page's \`${name}\` whole, whose origin a phone knows only from app.json "origin"`
							: `${what} reads \`${name}.${unplaced[0]}\` of the page's url, which needs the app's origin; set app.json "origin"`,
						span,
					);
					continue;
				}
				scriptBindsPageUrl = true;
				bindings[name] = { url: true };
				continue;
			}
			// An element handle (or a list of them) reaches the script as proxies the host answers.
			if (mentionsElement(read.value)) {
				bindings[name] = { elements: read.value };
				continue;
			}
			bindings[name] = { value: read.value };
		}
		return ok ? bindings : null;
	}

	/**
	 * A value the page renders (a text run, an attribute, a `@for` list): data where it lowers, else a call into the script,
	 * which a host evaluates when it builds the view and again whenever the cells it reads change.
	 */
	function renderValue(
		expression: SemanticExpression | undefined,
		scriptOf: () => SemanticScriptFunction | undefined,
		what: string,
		scope: Scope,
	): NativeExpr | null {
		if (scriptMode === 'never') return exprOf(expression, what, scope);
		const data = attempt(() => exprOf(expression, what, scope));
		if (!data.failed) return data.value;
		const script = scriptOf();
		if (!script) return data.value;
		data.rollBack();
		// The web renders the clock and random numbers once; a host evaluates a script value again whenever the page changes.
		const unsteady = script.globals.filter(
			(global) => global.reach !== 'typeof' && RENDER_UNSTEADY.has(global.property ?? global.name),
		);
		const fn = attempt(() => scriptFunctionId(script, scope.module, what, true));
		const bindings = attempt(() => scriptBindings(script, scope, what, true));
		if (fn.value !== null && bindings.value !== null && unsteady.length === 0)
			return { script: fn.value, bindings: bindings.value };
		// Neither runs it: the data path's refusal is the specific one; what the script lacks (a global, a framework call) adds to it.
		const reasons = fn.refusals();
		bindings.rollBack();
		fn.rollBack();
		const value = exprOf(expression, what, scope);
		diagnostics.push(...reasons);
		return value;
	}

	/**
	 * A shared object's derived field: data where it lowers, else the factory's `computed(...)` it names, run as a script
	 * computed over the factory's own state (a date or a locale's spelling, which data has no meaning for).
	 */
	function sharedExpr(
		instance: SharedInstance,
		field: string,
		expression: SemanticExpression | undefined,
		computed: string | undefined,
		functionSpan?: SourceSpan,
	): NativeExpr | null {
		const label = `${instance.definition.name}.${field}`;
		const scope = { ...instance.scope, live: true };
		const data = attempt(() => exprOf(expression, label, scope));
		if (!data.failed || scriptMode === 'never' || computed === undefined) return data.value;
		const facts = scriptFacts(instance.module);
		const fact =
			facts?.computed(undefined, computed) ??
			(functionSpan && facts?.computedAt(functionSpan));
		if (!fact) return data.value;
		data.rollBack();
		const script = attempt(() => {
			const fn = scriptFunctionId(fact, instance.module, `the computed \`${label}\``);
			const bindings = scriptBindings(fact, scope, `the computed \`${label}\``, true);
			return fn === null || bindings === null
				? null
				: ({ script: fn, bindings } as NativeExpr);
		});
		if (script.value && !script.failed) return script.value;
		const reasons = script.refusals();
		script.rollBack();
		const value = exprOf(expression, label, scope);
		diagnostics.push(...reasons);
		return value;
	}

	/** Whether a `style` value is being lowered, where a helper returning one template keeps its text around number holes. */
	let readingStyle = false;
	/** Whether the call's own source is one `return` of a template literal, as the analyzer read the function. */
	const returnsTemplate = (found: ModuleFunction | undefined): boolean => {
		const [only, ...more] = found?.fn.native.statements ?? [];
		return more.length === 0 && only?.kind === 'return' && only.value.kind === 'template';
	};
	/** A template whose holes are each a number the build can see, not a script value that may be text. */
	const numberHoles = (value: NativeExpr): boolean =>
		'template' in value &&
		value.template.every(
			(part) => typeof part === 'string' || (!('script' in part) && mayBeNumber(part)),
		);
	/** Whether a call to an app function the data path cannot evaluate runs in the script instead: in a submit or change handler. */
	let handlerCallsScript = false;
	/** The script functions that call an app function for a handler: each such value runs once where it is written. */
	const calledFacts = new WeakSet<SemanticScriptFunction>();
	const callsScript = (tree: unknown): boolean => {
		if (!tree || typeof tree !== 'object') return false;
		const id = (tree as { script?: unknown }).script;
		if (typeof id === 'string')
			for (const entry of scriptFunctions.values())
				if (entry.id === id && calledFacts.has(entry.fact)) return true;
		return Object.values(tree).some(callsScript);
	};

	/** Whether a value is a form's entries, or an object or array literal holding them. */
	const holdsEntries = (value: NativeExpr): boolean =>
		'formData' in value ||
		entryLists.has(JSON.stringify(value)) ||
		('object' in value && value.object.some(([, field]) => holdsEntries(field))) ||
		('array' in value && value.array.some((item) => holdsEntries(item.value))) ||
		('merge' in value && value.merge.some(holdsEntries));

	/** A call to an app function as a call into the script, its arguments evaluated as data and passed as JSON. */
	function scriptCall(
		module: ModuleFacts,
		name: string,
		args: ReadonlyArray<NativeExpr>,
		what: string,
		span: SourceSpan | undefined,
	): NativeExpr | null {
		return keepingFunctions(() => {
			const fact = scriptFacts(module)?.moduleCall(name);
			if (!fact)
				return refuseScript(
					`${what} calls \`${name}\`, which is not an app function whose source the build read, so it cannot run as JavaScript`,
					span,
				);
			for (const arg of args) {
				if (mentionsElement(arg))
					return refuseScript(
						`${what} passes an element to \`${name}\`, which JavaScript on a phone cannot hold yet`,
						span,
					);
				if (holdsEntries(arg))
					return refuseScript(
						`${what} passes a form's FormData to \`${name}\`, which JavaScript on a phone cannot hold yet`,
						span,
					);
			}
			const fn = scriptFunctionId(fact, module, `the function \`${name}\``);
			if (fn === null) return null;
			calledFacts.add(fact);
			return {
				script: fn,
				bindings: {
					args: { value: { array: args.map((value) => ({ spread: false, value })) } },
				},
			};
		});
	}

	/** A computed whose body is not data, as a call into the script; null with a refusal when no script runs it either. */
	function scriptComputed(
		computed: SemanticGraphArtifact['graphBindings'][number],
		scope: Scope,
		what: string,
	): NativeExpr | null {
		return keepingFunctions(() => {
			const fact = scriptFacts(scope.module)?.computed(computed.componentName, computed.name);
			if (!fact || scriptMode === 'never')
				return refuse(
					`${what} reads the computed \`${computed.name}\`, whose body needs a script engine`,
				);
			const label = `the computed \`${computed.name}\``;
			const fn = scriptFunctionId(fact, scope.module, label, true);
			const bindings = scriptBindings(fact, scope, label, true);
			if (fn === null || bindings === null) return null;
			const value = { script: fn, bindings };
			if (computed.nativeReturns)
				computedReturns.set(value, { returns: computed.nativeReturns, module: scope.module });
			return value;
		});
	}

	/** An async computed that is not one device call, as the script function a host runs to settle its task cell. */
	function scriptAsync(
		computed: SemanticGraphArtifact['graphBindings'][number],
		scope: Scope,
		what: string,
	): { script: string; bindings: Record<string, NativeScriptBinding> } | null {
		return keepingFunctions(() => {
			const fact = scriptFacts(scope.module)?.computed(computed.componentName, computed.name);
			if (!fact || scriptMode === 'never')
				return refuse(
					`${what} reads the async value \`${computed.name}\`, whose body needs a script engine`,
				);
			const label = `the async value \`${computed.name}\``;
			const fn = scriptFunctionId(fact, scope.module, label);
			const settled: string[] = [];
			const bindings = scriptBindings(fact, scope, label, false, false, settled);
			if (fn === null || bindings === null) return null;
			if (settled.length > 0)
				scriptFunctions.get(`${fact.span.filename}\0${fact.span.start}`)!.settled = settled;
			return { script: fn, bindings };
		});
	}

	/** The async computed a name reads in this component, if it is one. */
	function asyncComputedOf(name: string, scope: Scope) {
		const computed =
			scope.module.computeds.get(scope.component)?.get(name) ??
			scope.module.computeds.get('')?.get(name);
		return computed?.kind === 'computed' && computed.async ? computed : undefined;
	}

	/** The task cell of an async value its script runs, made the first time something reads it. */
	function scriptTaskCell(
		computed: SemanticGraphArtifact['graphBindings'][number],
		scope: Scope,
		what: string,
	): string | null {
		const id = `${scope.prefix}task:${computed.id}`;
		if (cells.some((cell) => cell.id === id)) return id;
		if (taskCellsBuilding.has(id))
			return refuse(`${what} reads the async value \`${computed.name}\`, which reads it back`);
		taskCellsBuilding.add(id);
		try {
			const script = scriptAsync(computed, { ...scope, boundary: undefined }, what);
			if (script === null) return null;
			if (computed.nativeReturns)
				cellReturns.set(id, { returns: computed.nativeReturns, module: scope.module });
			addCell({
				id,
				name: computed.name,
				initial: { state: 'pending' },
				async: { ...script, boundaries: [] },
				...(scope.row ? { row: scope.row } : {}),
			});
			if (options.changes) {
				scriptServices.add('socket');
				scriptChanges = options.changes;
			}
			return id;
		} finally {
			taskCellsBuilding.delete(id);
		}
	}

	/**
	 * The payload's script: the statements its functions reach, module by module, through the analyzer's references, each
	 * module's effects, and the exports something reads. A module the build was not given is asked for (`missingModules`);
	 * one it cannot read is refused by name.
	 */
	/** The payload's script, or with `only`, just the walk over what those functions reach, refusing what cannot run. */
	function buildScript(
		only?: ReadonlyArray<{
			readonly id: string;
			readonly module: ModuleFacts;
			readonly fact: SemanticScriptFunction;
		}>,
		forms = false,
	): NativeViewPayload['script'] | undefined {
		if (!only && scriptFunctions.size === 0) return undefined;
		type Included = {
			readonly module: ModuleFacts;
			readonly index: number;
			readonly statements: Set<number>;
			readonly exports: Map<string, string>;
			readonly slots: Map<number, number | null>;
			/** Slots that import an asset (`import logo from './logo.png'`), with the URL the app shows it by. */
			readonly assets: Map<number, string>;
		};
		const included = new Map<ModuleFacts, Included>();
		const order: Included[] = [];
		const where = (module: ModuleFacts) => module.graph.filename;
		const factsOf = (module: ModuleFacts) => scriptFacts(module)?.module(phoneLacks);
		const enter = (module: ModuleFacts): Included | undefined => {
			const known = included.get(module);
			if (known) return known;
			const facts = factsOf(module);
			if (!facts) {
				refuseScript(
					`${where(module)} has no script facts; it was not analyzed for a native build`,
				);
				return undefined;
			}
			const entry: Included = {
				module,
				index: order.length,
				statements: new Set(),
				exports: new Map(),
				slots: new Map(),
				assets: new Map(),
			};
			included.set(module, entry);
			order.push(entry);
			if (facts.commonjs)
				refuseScript(
					`${where(module)} is a CommonJS module, which a phone's script does not load; use its ES module build`,
				);
			facts.statements.forEach((statement, index) => {
				if (statement.effect) include(entry, index);
			});
			return entry;
		};
		const target = (entry: Included, slot: number): Included | undefined => {
			if (entry.slots.has(slot)) {
				const known = entry.slots.get(slot);
				return known === null || known === undefined ? undefined : order[known];
			}
			const { specifier, span } = factsOf(entry.module)!.imports[slot]!;
			const module = moduleAt(entry.module, specifier);
			const asset = module
				? undefined
				: options.assetImport?.(specifier, entry.module.graph.filename);
			if (asset !== undefined) {
				entry.assets.set(slot, asset);
				entry.slots.set(slot, null);
				return undefined;
			}
			if (!module && missingModules.size === 0)
				refuseScript(
					`${where(entry.module)} imports \`${specifier}\`, which the build could not read for the phone's script`,
					span,
				);
			const reached = module && enter(module);
			entry.slots.set(slot, reached ? reached.index : null);
			return reached;
		};
		const include = (entry: Included, index: number): void => {
			if (entry.statements.has(index)) return;
			entry.statements.add(index);
			const statement = factsOf(entry.module)!.statements[index]!;
			const at = where(entry.module);
			// A CommonJS module is refused as a whole; its `require` and `exports` say nothing more.
			if (factsOf(entry.module)!.commonjs) return;
			for (const use of statement.dropped)
				refuseScript(
					`${at} uses \`${use.name}\` (a component or framework state) outside a component, which a phone's script cannot run`,
					use.span,
				);
			for (const use of statement.framework)
				refuseScript(
					`${at} uses \`${use.name}\` from ${use.source} outside a component, which a phone's script cannot run`,
					use.span,
				);
			for (const construct of statement.unsupported)
				refuseScript(
					`${at} uses ${construct.construct}, which a phone's script cannot run`,
					construct.span,
				);
			checkGlobals(statement.globals, at, true, forms || scriptSubmits.size > 0);
			checkNavigates(statement.navigates, at);
			checkDevices(statement.devices);
			for (const name of statement.uses) local(entry, name);
			for (const use of statement.imports) imported(entry, use.slot, use.name, use.members);
		};
		const local = (entry: Included, name: string): void =>
			factsOf(entry.module)!.statements.forEach((statement, index) => {
				if (statement.declares.includes(name)) include(entry, index);
			});
		const imported = (
			entry: Included,
			slot: number,
			name: string | null,
			members?: ReadonlyArray<string>,
		): void => {
			const reached = target(entry, slot);
			if (!reached) return;
			if (name === null) {
				if (members) for (const member of members) exported(reached, member);
				else everything(reached);
			} else exported(reached, name, members);
		};
		/** Whether a module exports `name`, itself or through `export *`. */
		const exports = (
			module: ModuleFacts,
			name: string,
			seen = new Set<ModuleFacts>(),
		): boolean => {
			if (seen.has(module)) return false;
			seen.add(module);
			const facts = factsOf(module);
			if (!facts) return false;
			return facts.exports.some((entry) => {
				if ('star' in entry) {
					const next = moduleAt(module, facts.imports[entry.star]!.specifier);
					return name !== 'default' && !!next && exports(next, name, seen);
				}
				return entry.name === name;
			});
		};
		const exported = (entry: Included, name: string, members?: ReadonlyArray<string>): void => {
			const facts = factsOf(entry.module)!;
			const direct = facts.exports.find(
				(candidate) => !('star' in candidate) && candidate.name === name,
			);
			// `export * as toaster`, read only as `toaster.say`: the namespace carries just the members read.
			if (members && direct && 'slot' in direct && direct.from === null) {
				entry.exports.set(name, `__i[${direct.slot}]`);
				imported(entry, direct.slot, null, members);
				return;
			}
			if (entry.exports.has(name)) return;
			if (direct && 'local' in direct) {
				entry.exports.set(name, direct.local);
				local(entry, direct.local);
				return;
			}
			if (direct && 'slot' in direct) {
				entry.exports.set(
					name,
					`__i[${direct.slot}]${direct.from === null ? '' : `[${JSON.stringify(direct.from)}]`}`,
				);
				imported(entry, direct.slot, direct.from);
				return;
			}
			for (const candidate of facts.exports) {
				if (!('star' in candidate) || name === 'default') continue;
				const next = moduleAt(entry.module, facts.imports[candidate.star]!.specifier);
				if (!next || !exports(next, name)) continue;
				entry.exports.set(name, `__i[${candidate.star}][${JSON.stringify(name)}]`);
				imported(entry, candidate.star, name);
				return;
			}
			// A shared() definition is framework code, so the module's phone script neither declares nor exports it.
			if (entry.module.graph.sharedDefinitions.some((definition) => definition.exportedName === name))
				refuseScript(
					`a handler that runs as a phone's script reads \`${name}\` from ${where(entry.module)}, a shared() definition, which that module's phone script does not carry`,
				);
		};
		const everything = (entry: Included): void => {
			const facts = factsOf(entry.module)!;
			for (const candidate of facts.exports) {
				if ('star' in candidate) {
					const reached = target(entry, candidate.star);
					if (reached) everything(reached);
					entry.exports.set(`*${candidate.star}`, `__i[${candidate.star}]`);
				} else exported(entry, candidate.name);
			}
		};
		for (const { module, fact } of only ?? scriptFunctions.values()) {
			const entry = enter(module);
			if (!entry) continue;
			for (const name of fact.module) local(entry, name);
			for (const use of fact.imports) imported(entry, use.slot, use.name, use.members);
		}
		if (only) return undefined;
		const inputs: NativeScriptModuleInput[] = order.map((entry) => {
			const facts = factsOf(entry.module)!;
			const getters = [...entry.exports].filter(([name]) => !name.startsWith('*'));
			const stars = [...entry.exports]
				.filter(([name]) => name.startsWith('*'))
				.map(([, value]) => value);
			return {
				code: [
					...(getters.length > 0
						? [
								`__export(exports, {\n${getters.map(([name, value]) => `${JSON.stringify(name)}: function () { return ${value}; }`).join(',\n')}\n});`,
							]
						: []),
					...stars.map((value) => `__exportStar(exports, ${value});`),
					...facts.statements.flatMap((statement, index) =>
						entry.statements.has(index) ? [statement.code] : [],
					),
				].join('\n'),
				imports: facts.imports.map((_, slot) => {
					const asset = entry.assets.get(slot);
					return asset !== undefined ? { asset } : (entry.slots.get(slot) ?? null);
				}),
				functions: [...scriptFunctions.values()]
					.filter((fn) => fn.module === entry.module)
					.map((fn) => ({
						id: fn.id,
						code: fn.settled?.length
							? `__s = __settled(__s, ${JSON.stringify(fn.settled)});\n${fn.fact.code}`
							: fn.fact.code,
					})),
			};
		});
		// Each element's DOM interface, so a proxy answers `instanceof` as the browser's element does.
		const classes = scriptNamesDomClasses
			? Object.fromEntries(
					nodes.flatMap((node) =>
						node.kind === 'element'
							? [
									[
										node.id,
										NATIVE_ELEMENT_INTERFACES[node.element] ?? 'HTMLElement',
									] as const,
								]
							: [],
					),
				)
			: undefined;
		return nativeScriptOf(
			inputs,
			[...scriptServices].sort(),
			classes,
			scriptServices.has('navigate') && options.routes && options.route
				? {
						here: options.route.pattern,
						routes: options.routes.map((route) => route.pattern),
					}
				: undefined,
			svgGeometry,
			options.origin,
			options.scriptEngine,
			scriptStandards,
			scriptBindsPageUrl,
			scriptChanges,
		);
	}

	const inlining = new Set<string>();
	/** `scope` where `name` reads `value`, hiding any outer meaning of that name. */
	const bindName = (scope: Scope, name: string, value: NativeExpr): Scope => {
		const objects = new Map(scope.objects);
		objects.delete(name);
		return {
			...scope,
			args: new Map(scope.args).set(name, value),
			locals: new Set([...scope.locals].filter((local) => local !== name)),
			objects,
			...(scope.event === name ? { event: undefined } : {}),
			...(scope.opaque === name ? { opaque: undefined } : {}),
			...(scope.carried?.name === name ? { carried: undefined } : {}),
		};
	};
	/** Whether `name` means something in `scope` besides a global (`document`). */
	const isBound = (name: string, scope: Scope): boolean =>
		scope.locals.has(name) ||
		scope.args.has(name) ||
		scope.opaque === name ||
		scope.carried?.name === name ||
		scope.event === name ||
		scope.items.has(name) ||
		scope.objects.has(name) ||
		isPropName(name, scope) ||
		scope.cells.byName.has(name);
	/** A module's `new WeakSet()` or `new Set()` constant, kept as one cell holding its members, made on first use. */
	const setCell = (module: ModuleFacts, name: string, scope: Scope): string | undefined => {
		if (isBound(name, scope)) return undefined;
		const found = constantAt(module, name);
		const value = found?.constant.value;
		if (
			value?.kind !== 'new' ||
			(value.callee !== 'WeakSet' && value.callee !== 'Set') ||
			value.arguments.length > 0
		)
			return undefined;
		const id = `module:${found!.module.graph.filename}#${found!.constant.name}`;
		addCell({ id, name, initial: [] });
		setCells.add(id);
		return id;
	};
	const setCells = new Set<string>();
	/** Whether data ops read or write a module's set cell, whose members a script's own copy of the module never sees. */
	const mentionsSetCell = (tree: unknown): boolean => {
		if (!tree || typeof tree !== 'object') return false;
		const cell = (tree as { cell?: unknown }).cell;
		if (typeof cell === 'string' && setCells.has(cell)) return true;
		return Object.values(tree).some(mentionsSetCell);
	};
	/** Set while handlers are lowered, after the whole tree: only then does every handle know the elements it is bound to. */
	let lateLowering = false;
	/** Handles read as a value while the tree is lowered (a prop or a seed): each one's expression, filled in once every element is bound. */
	const deferredHandles: { readonly expr: Record<string, unknown>; readonly key: string; readonly plural: boolean; readonly what: string }[] = [];
	const deferredExprs = new WeakSet<object>();
	const mentionsDeferredHandle = (tree: unknown): boolean =>
		!!tree && typeof tree === 'object' && (deferredExprs.has(tree) || Object.values(tree).some(mentionsDeferredHandle));
	/** The @for row whose element a tap run is lowered for, while it is. */
	let pressedRow: string | undefined;
	/** Set while a tap's handler is lowered for where the tap landed. */
	let tapRun = false;
	/** Handles read in such a run as the tapped row's copy alone: how many rows there are is not known then. */
	const rowCopies = new WeakSet<object>();
	/** While a script's bindings are built: a handle list bound in a row is every row's copy. */
	let scriptReading = false;
	/** Whether the handler being lowered read the element a tap landed on. */
	let pressedTargetRead = false;
	/** The text field whose input handler is being lowered: its `value` there is what was typed. */
	let typedField: string | undefined;
	/** Text fields whose text a handler reads (`field.value`). */
	const readFields = new Set<string>();
	const nodeById = () => new Map(nodes.map((node) => [node.id, node]));

	/** Each part's place read as a number while lowering, checked once every part is bound. */
	const rosterReads: {
		readonly key: string;
		readonly host: string;
		readonly index: number;
		readonly what: string;
	}[] = [];
	/**
	 * Where a part stands among its family's parts (`roster.indexOf(mine)`): the web's render order, which is tree order here, so
	 * the parts bound before it in the build. A part not bound yet (its own attributes) is the next one.
	 */
	const rosterPosition = (
		roster: SemanticElementRosterPosition,
		scope: Scope,
		what: string,
	): NativeExpr | null => {
		if (scope.row)
			return refuse(
				`${what} reads where a part stands among its family's parts inside a @for row`,
			);
		const key = handleKey(roster.rosterGraphNodeId, scope);
		if (!key)
			return refuse(`${what} reads where a part stands among parts this build does not bind`);
		const host = scope.prefix + roster.hostNodeId;
		const bound = boundHandles.get(key) ?? [];
		const at = bound.indexOf(host);
		const index = at >= 0 ? at : bound.length;
		rosterReads.push({ key, host, index, what });
		return { literal: index };
	};

	/** A handle read as a value in a handler: its element (null when unbound), or its elements in order when plural. */
	const handleValue = (key: string, plural: boolean, what: string): NativeExpr | null => {
		if (!lateLowering) {
			const expr: Record<string, unknown> = {};
			deferredHandles.push({ expr, key, plural, what });
			deferredExprs.add(expr);
			return expr as NativeExpr;
		}
		const bound = boundHandles.get(key) ?? [];
		const byId = nodeById();
		if (bound.some((id) => byId.get(id)?.arm) && !bound.some((id) => byId.get(id)?.row)) {
			if (plural)
				return {
					array: bound.map((id) =>
						byId.get(id)?.arm
							? {
									spread: true,
									value: {
										if: { drawn: id },
										whenTrue: {
											array: [{ spread: false, value: elementValue(id) }],
										},
										whenFalse: { array: [] },
									},
								}
							: { spread: false, value: elementValue(id) },
					),
				};
			const unarmed = bound.filter((id) => !byId.get(id)?.arm);
			if (unarmed.length > 0 && bound.length > 1)
				return refuse(`${what}, a handle bound to more than one element`);
			const drawn = bound
				.map((id): NativeExpr => ({ drawn: id }))
				.reduceRight((right, left) => ({ logical: '??', left, right }));
			return scriptReading
				? { logical: '??', left: drawn, right: { literal: NATIVE_UNBOUND_HANDLE } }
				: drawn;
		}
		if (bound.some((id) => byId.get(id)?.arm))
			return refuse(`${what}, a handle bound inside an @if arm within a @for row`);
		if (scriptReading && plural && bound.some((id) => byId.get(id)?.row)) {
			// JavaScript gets every row's copy, in the rows' order, as the web's handle list holds them.
			const repeat = byId.get(bound[0]!)?.row;
			const list = repeat ? byId.get(repeat) : undefined;
			if (bound.length !== 1 || list?.kind !== 'repeat' || list.row || list.arm)
				return refuse(
					`${what}, a handle list bound inside a @for row that JavaScript reaches only for one element of a top-level @for`,
				);
			const key = list.key.reduce<NativeExpr>(
				(object, property) => ({ member: object, property }),
				{ local: '__row' },
			);
			return {
				method: 'map',
				target: list.list,
				arguments: [{ lambda: ['__row'], body: { template: [`${bound[0]}@`, key] } }],
			};
		}
		if (bound.some((id) => byId.get(id)?.row)) {
			// In the run of a tap on one row, the row's copy is the only one that holds what was tapped.
			const rows = new Set(bound.map((id) => byId.get(id)?.row));
			if (
				!plural ||
				!tapRun ||
				rows.size !== 1 ||
				(pressedRow !== undefined && !rows.has(pressedRow))
			)
				return refuse(`${what}, a handle bound inside a @for row`);
			const copies: NativeExpr = {
				array: bound.map((id) => ({ spread: false, value: elementValue(id) })),
			};
			rowCopies.add(copies);
			return copies;
		}
		if (plural)
			return { array: bound.map((id) => ({ spread: false, value: elementValue(id) })) };
		if (bound.length > 1) return refuse(`${what}, a handle bound to more than one element`);
		if (bound[0]) return elementValue(bound[0]);
		return scriptReading ? { literal: NATIVE_UNBOUND_HANDLE } : { literal: null };
	};

	/** Whether a node is an `<input>` a person ticks: a checkbox or a radio button. */
	const isTicked = (id: string): boolean => {
		const node = nodeById().get(id);
		return (
			node?.kind === 'element' &&
			node.element === 'input' &&
			TICKED_TYPES.has(node.attributes?.['type'] ?? '')
		);
	};

	/** Whether a node is a `<select>`, whose `change` handler reads the chosen option's value as its event's. */
	const isSelect = (id: string): boolean => {
		const node = nodeById().get(id);
		return node?.kind === 'element' && node.element === 'select';
	};
	const isFileInput = (id: string): boolean => {
		const node = nodeById().get(id);
		return (
			node?.kind === 'element' &&
			node.element === 'input' &&
			node.attributes?.['type']?.toLowerCase() === 'file'
		);
	};

	/** Whether `inner` is `outer` or inside it. */
	const isWithin = (inner: string, outer: string): boolean => {
		const byId = nodeById();
		for (let at: string | null | undefined = inner; at; at = byId.get(at)?.parent)
			if (at === outer) return true;
		return false;
	};

	/** An element's attribute as the web writes it (null when absent), from what it was built with or a binding. */
	/** What a screen reader announces when the text inside changes, as ARIA defines it from the attributes written. */
	const liveRegionOf = (
		element: string,
		attributes: Readonly<Record<string, string>>,
		bindings: ReadonlyArray<{ readonly attribute: string } | { readonly property: string }>,
	): Pick<Extract<NativeNode, { kind: 'element' }>, 'live' | 'liveFollows'> => {
		const LIVE_VALUES: Readonly<Record<string, ReadonlySet<string>>> = {
			role: new Set(['status', 'alert', 'log']),
			'aria-live': new Set(['polite', 'assertive']),
			'aria-atomic': new Set(['true', 'false']),
		};
		const boundTo = (name: string) =>
			bindings.find(
				(binding): binding is { readonly attribute: string; readonly value: NativeExpr } =>
					'attribute' in binding && binding.attribute === name,
			);
		const follows = Object.entries(LIVE_VALUES).some(([name, live]) => {
			const bound = boundTo(name);
			if (!bound) return false;
			const values = writtenValuesOf(bound.value);
			return !values || [...values].some((value) => live.has(value));
		});
		// In a @for row each copy is its own live region, its rule read in that row.
		if (follows) {
			return {
				liveFollows: liveRuleOf(element, (name) => {
					const bound = boundTo(name);
					return bound
						? attributeText(bound.value)
						: { literal: attributes[name] ?? null };
				}),
			};
		}
		const role = attributes['role'];
		const implicit =
			role === 'status' || role === 'alert' || (role === undefined && element === 'output');
		const written = attributes['aria-live'];
		const politeness =
			written === 'polite' || written === 'assertive'
				? written
				: written === 'off'
					? undefined
					: role === 'alert'
						? 'assertive'
						: implicit || role === 'log'
							? 'polite'
							: undefined;
		if (!politeness) return {};
		const atomic =
			attributes['aria-atomic'] === undefined
				? implicit
				: attributes['aria-atomic'] === 'true';
		return { live: { politeness, atomic } };
	};
	/** Whether a click on the element does nothing on the web beyond its handlers, so `preventDefault()` there changes nothing. */
	const clickHasNoDefault = (id: string): boolean => {
		const byId = nodeById();
		const node = byId.get(id);
		if (node?.kind !== 'element') return false;
		const has = (name: string) =>
			(node.attributes && name in node.attributes) ||
			node.bindings?.some((binding) => 'attribute' in binding && binding.attribute === name);
		if (node.element === 'a') return !has('href');
		if (node.element === 'button') {
			if (node.attributes?.['type'] === 'button') return true;
			for (let at = node.parent; at; at = byId.get(at)?.parent ?? null) {
				const around = byId.get(at);
				if (around?.kind === 'element' && around.element === 'form') return false;
			}
			return !has('form');
		}
		return ![
			'input',
			'label',
			'textarea',
			'select',
			'option',
			'summary',
			'details',
			'area',
			'form',
		].includes(node.element);
	};
	const attributeOf = (element: string, name: string): NativeExpr => {
		const node = nodeById().get(element);
		if (node?.kind !== 'element') return { literal: null };
		const binding = node.bindings?.find((one) => 'attribute' in one && one.attribute === name);
		if (!binding) return { literal: node.attributes?.[name] ?? null };
		const value = binding.value;
		const known = buildTime(value);
		if (known && (isScalar(known.value) || known.value === undefined))
			return { literal: marklessAttributeValue(name, known.value) };
		const spelled = (flag: boolean): NativeExpr => ({
			literal: marklessAttributeValue(name, flag),
		});
		return {
			if: { binary: '===', left: value, right: { literal: null } },
			whenTrue: { literal: null },
			whenFalse: {
				if: { binary: '===', left: value, right: { literal: true } },
				whenTrue: spelled(true),
				whenFalse: {
					if: { binary: '===', left: value, right: { literal: false } },
					whenTrue: spelled(false),
					whenFalse: { call: 'String', arguments: [value] },
				},
			},
		};
	};

	/** `setPointerCapture(pointer)` or `releasePointerCapture(pointer)` on an element value. */
	const captureOn = (
		node: NativeExpr,
		pointer: SemanticExpression,
		method: string,
		optional: boolean,
		what: string,
		scope: Scope,
	): NativeOp[] => {
		if ('literal' in node && node.literal === null && optional) return [];
		const id = exprOf(pointer, what, scope);
		if (!id) return [];
		const element = elementOf(node);
		return [
			{
				op: 'capture',
				node: element ?? node,
				pointer: id,
				...(method === 'releasePointerCapture' ? { release: true as const } : {}),
			},
		];
	};

	/** `contains`, `getAttribute` and `hasAttribute` on an element known when the app is built. */
	const elementMethod = (
		element: string,
		method: string,
		args: ReadonlyArray<SemanticExpression>,
		what: string,
		scope: Scope,
	): NativeExpr | null => {
		const [first, ...more] = args;
		if (method === 'hasPointerCapture' && first && more.length === 0) {
			const pointer = exprOf(first, what, scope);
			return pointer && { captures: elementValue(element), pointer };
		}
		if (method === 'contains' && first && more.length === 0) {
			const other = exprOf(first, what, scope);
			if (!other) return null;
			const inner = elementOf(other);
			if (inner !== undefined) return { literal: isWithin(inner, element) };
			if ('literal' in other && other.literal === null) return { literal: false };
			return { contains: elementValue(element), node: other };
		}
		if (
			(method === 'getAttribute' || method === 'hasAttribute') &&
			first?.kind === 'literal' &&
			typeof first.value === 'string' &&
			more.length === 0
		) {
			const value = attributeOf(element, first.value);
			return method === 'getAttribute'
				? value
				: { binary: '!==', left: value, right: { literal: null } };
		}
		return refuse(
			`${what} calls \`.${method}()\` on an element, which has no native meaning yet`,
			scope.span,
		);
	};

	/** Whether `expr` is known when the app is built (no cell, row item or event read), and what it is then. */
	const buildTime = (expr: NativeExpr): { readonly value: unknown } | undefined =>
		cellsOf(expr).size === 0 ? foldConstant(expr, () => undefined) : undefined;

	/**
	 * A module function's return value where it is called: each statement runs with the values of its locals so far, an
	 * `if` whose test is known when the app is built takes its branch (else both, joined by a conditional), and a loop over
	 * a list known then runs its body once per item. `loops` holds the passes still to run of the loops being run.
	 */
	function evaluateFunction(
		statements: ReadonlyArray<SemanticFunctionStatement>,
		what: string,
		scope: Scope,
		locals: ReadonlySet<string>,
		loops: ReadonlyArray<LoopPass> = [],
		end: NativeExpr = { literal: null },
	): NativeExpr | null {
		const refuse = (message: string, span?: SourceSpan): null =>
			refuseAt(message, span ?? scope.span);
		const [first, ...rest] = statements;
		if (!first) {
			const [loop, ...outer] = loops;
			if (!loop) return end;
			return runLoop(loop, what, scope, locals, outer, end);
		}
		const next = (inner: Scope, names = locals) =>
			evaluateFunction(rest, what, inner, names, loops, end);
		switch (first.kind) {
			case 'unsupported':
				return refuse(`${what} uses ${first.construct}, which needs a script engine`);
			case 'call':
				return refuse(
					`${what} calls \`${first.callee}\` for its effect, which needs a script engine`,
				);
			case 'return':
				return exprOf(first.value, what, scope);
			case 'let':
			case 'set': {
				if (first.kind === 'set' && !locals.has(first.name))
					return refuse(
						`${what} writes \`${first.name}\`, which is not one of its own names`,
					);
				const value = exprOf(first.value, what, scope);
				return (
					value &&
					next(bindName(scope, first.name, value), new Set([...locals, first.name]))
				);
			}
			case 'push': {
				const list = locals.has(first.name) ? scope.args.get(first.name) : undefined;
				if (!list)
					return refuse(
						`${what} pushes onto \`${first.name}\`, which is not one of its own names`,
					);
				const value = exprOf(first.value, what, scope);
				if (!value) return null;
				const grown: NativeExpr =
					'array' in list
						? { array: [...list.array, { spread: false, value }] }
						: {
								array: [
									{ spread: true, value: list },
									{ spread: false, value },
								],
							};
				return next(bindName(scope, first.name, grown));
			}
			case 'if': {
				const test = exprOf(first.test, `${what}'s \`if\` test`, scope);
				if (!test) return null;
				const known = buildTime(test);
				if (known)
					return evaluateFunction(
						[...(known.value ? first.whenTrue : first.whenFalse), ...rest],
						what,
						scope,
						locals,
						loops,
						end,
					);
				const whenTrue = evaluateFunction(
					[...first.whenTrue, ...rest],
					what,
					scope,
					locals,
					loops,
					end,
				);
				const whenFalse = evaluateFunction(
					[...first.whenFalse, ...rest],
					what,
					scope,
					locals,
					loops,
					end,
				);
				return whenTrue && whenFalse && { if: test, whenTrue, whenFalse };
			}
			case 'each': {
				const list = exprOf(first.list, what, scope);
				if (!list) return null;
				// Row copies stand for the tapped row alone, which is right only for asking which row holds what was tapped.
				if (rowCopies.has(list) && !findsHolder(first))
					return refuse(
						`${what} loops over the elements of a @for's rows for something other than which one holds what was tapped`,
					);
				const known = buildTime(list);
				if (!known || !Array.isArray(known.value))
					return refuse(`${what} loops over a list known only while the app runs`);
				const loop: LoopPass = {
					items: known.value,
					name: first.name,
					body: first.body,
					after: rest,
				};
				return runLoop(loop, what, scope, locals, loops, end);
			}
			case 'count': {
				// Over a list known only while the app runs: a body that only returns one value is `some` over the indices.
				const over = exprOf(first.over, what, scope);
				if (!over) return null;
				const index: NativeExpr = { local: first.name };
				const passes = evaluateFunction(
					first.body,
					what,
					bindName(scope, first.name, index),
					new Set(),
					[],
					NEXT_PASS,
				);
				if (!passes) return null;
				const returned = new Set<string>();
				const exits = (tree: NativeExpr): NativeExpr => {
					if (tree === NEXT_PASS) return { literal: false };
					if ('if' in tree && tree !== NEXT_PASS)
						return {
							if: tree.if,
							whenTrue: exits(tree.whenTrue),
							whenFalse: exits(tree.whenFalse),
						};
					returned.add(JSON.stringify(tree));
					return { literal: true };
				};
				const test = exits(passes);
				const after = next(scope);
				if (returned.size === 0 || !after) return after;
				const [value] = [...returned];
				if (returned.size > 1 || value!.includes(JSON.stringify(index)))
					return refuse(
						`${what} returns from a loop over indices a value that depends on where it stopped`,
					);
				return {
					if: {
						method: 'some',
						target: over,
						arguments: [{ lambda: [`${first.name}:item`, first.name], body: test }],
					},
					whenTrue: JSON.parse(value!) as NativeExpr,
					whenFalse: after,
				};
			}
		}
	}

	/** The next pass of a loop (its name bound to the next item), or what follows the loop once no item is left. */
	function runLoop(
		loop: LoopPass,
		what: string,
		scope: Scope,
		locals: ReadonlySet<string>,
		outer: ReadonlyArray<LoopPass>,
		end: NativeExpr,
	): NativeExpr | null {
		const [item, ...more] = loop.items;
		if (loop.items.length === 0)
			return evaluateFunction(loop.after, what, scope, locals, outer, end);
		const value = expressionOfValue(item);
		if (!value) return refuse(`${what} loops over a list whose items are not JSON or elements`);
		return evaluateFunction(
			loop.body,
			what,
			bindName(scope, loop.name, value),
			new Set([...locals, loop.name]),
			[{ ...loop, items: more }, ...outer],
			end,
		);
	}

	/** Where a module-level function's body is lowered: only its parameters (bound by the caller) and other functions. */
	const helperScope = (module: ModuleFacts, caller: Scope): Scope => ({
		...(caller.live ? { live: true } : {}),
		...(caller.span ? { span: caller.span } : {}),
		module,
		component: '',
		cells: { byName: new Map(), byBinding: new Map() },
		prefix: caller.prefix,
		locals: new Set(),
		items: new Map(),
		props: new Map(),
		objects: new Map(),
		args: new Map(),
		shared: new Map(),
		deviceObjects: new Map(),
	});
	/** Names a component body's `const` binds, kept in reach while a definition is inlined; never seen by a payload. */
	const definitionScope = (scope: Scope): Scope => ({
		...scope,
		locals: new Set(),
		items: new Map(),
		args: new Map(),
		event: undefined,
		opaque: undefined,
		pressed: undefined,
		carried: undefined,
	});
	/** Cells whose first value the build knows: what a body `const` the page renders once may be folded over. */
	const foldable = (cell: string): boolean => {
		const index = cellIndex.get(cell);
		const known = index === undefined ? undefined : cells[index];
		return (
			known !== undefined &&
			!known.device &&
			!known.task &&
			!known.storage &&
			!known.object &&
			!known.clock
		);
	};
	/**
	 * A component body's `const` read by name: its definition, inlined where it is read. Where the web keeps the read in
	 * the graph (`scope.live`) the definition follows state; elsewhere the page renders it once, so it is the value the
	 * definition has with every cell at its first value.
	 */
	function bodyLocal(name: string, what: string, scope: Scope): NativeExpr | null | undefined {
		const locals = scope.module.componentFacts.get(scope.component)?.native?.locals;
		if (!locals || !Object.hasOwn(locals, name)) return undefined;
		const key = `${scope.module.graph.filename}#${scope.component}/${name}`;
		if (inlining.has(key))
			return refuseAt(`${what} reads \`${name}\` inside its own definition`, scope.span);
		inlining.add(key);
		let value: NativeExpr | null;
		try {
			value = exprOf(locals[name], `${what} through \`${name}\``, definitionScope(scope));
		} finally {
			inlining.delete(key);
		}
		if (!value) return value;
		const read = cellsOf(value);
		// The clock the page rendered with is the same for the whole screen, wherever it is read.
		read.delete(OPEN_CLOCK);
		if (read.size === 0) {
			const known = buildTime(value);
			return (known && expressionOfValue(known.value)) || value;
		}
		if (scope.live) return value;
		const folded = [...read].every(foldable) ? foldConstant(value, initialOf) : undefined;
		const literal = folded && expressionOfValue(folded.value);
		return (
			literal ??
			refuseAt(
				`${what} reads \`${name}\`, which the web computes once when the page renders, from values this build does not know then`,
				scope.span,
			)
		);
	}
	/** A module's top-level `const`: its definition, lowered where the module's own names mean what they mean there. */
	function moduleConstant(
		found: ModuleConstantAt,
		what: string,
		scope: Scope,
	): NativeExpr | null {
		const key = `${found.module.graph.filename}#const:${found.constant.name}`;
		if (inlining.has(key))
			return refuseAt(
				`${what} reads \`${found.constant.name}\` inside its own definition`,
				scope.span,
			);
		inlining.add(key);
		try {
			const value = exprOf(
				found.constant.value,
				`${what} through \`${found.constant.name}\``,
				{
					...helperScope(found.module, scope),
					live: false,
					span: found.constant.span,
				},
			);
			if (value && cellsOf(value).has(OPEN_CLOCK))
				return refuseAt(
					`${what} reads \`${found.constant.name}\`, which reads the clock when its module loads (on the web, when the server or the page's script starts); a phone has no such moment`,
					found.constant.span,
				);
			const known = value && buildTime(value);
			return (known && expressionOfValue(known.value)) || value;
		} finally {
			inlining.delete(key);
		}
	}
	/** The text a caller's children are when they are text alone (`<Caption>30 rows</Caption>`), which the web passes as a string. */
	const projectedText = (chunk: SemanticMarkupChunk): string | undefined => {
		const [only, ...more] = chunk.texts ?? [];
		return chunk.hosts.length === 0 &&
			chunk.slots.length === 0 &&
			only &&
			more.length === 0 &&
			only.coordinate.path.length === 1
			? only.text
			: undefined;
	};

	/** `expression` where only its truth is read: children a caller passed are true there, as on the web. */
	function testOf(
		expression: SemanticExpression | undefined,
		what: string,
		scope: Scope,
	): NativeExpr | null {
		if (
			expression?.kind === 'read' &&
			!scope.locals.has(expression.name) &&
			!scope.args.has(expression.name) &&
			!scope.items.has(expression.name) &&
			propOf(expression.name, scope)?.kind === 'children'
		)
			return { literal: true };
		return exprOf(expression, what, scope);
	}

	function exprOf(
		expression: SemanticExpression | undefined,
		what: string,
		scope: Scope,
	): NativeExpr | null {
		const refuse = (message: string, span?: SourceSpan): null =>
			refuseAt(message, span ?? scope.span);
		if (!expression) return refuse(`${what} has no expression the compiler recorded`);
		const all = (list: ReadonlyArray<SemanticExpression>): NativeExpr[] | null => {
			const lowered = list.map((item) => exprOf(item, what, scope));
			return lowered.every((item) => item !== null) ? (lowered as NativeExpr[]) : null;
		};
		switch (expression.kind) {
			case 'read': {
				const holdsMember = pageUrlReadable;
				pageUrlReadable = false;
				if (scope.locals.has(expression.name)) return { local: expression.name };
				const bound = scope.args.get(expression.name);
				if (bound) return bound;
				if (expression.name === 'Infinity') return { nonFinite: 'Infinity' };
				if (expression.name === 'NaN') return { nonFinite: 'NaN' };
				if (scope.opaque === expression.name || scope.carried?.name === expression.name)
					return refuse(`${what} reads its event`);
				if (scope.deviceObjects.has(expression.name))
					return refuse(
						`${what} reads the device object \`${expression.name}\` as a value; read one of its fields`,
					);
				if (
					scope.boundary?.arm === 'catch' &&
					expression.name === scope.boundary.errorName
				) {
					const [task] = scope.boundary.tasks;
					const handlerError = scope.boundary.catches.used()
						? scope.boundary.catches.cell()
						: undefined;
					const taskError: NativeExpr | undefined = task
						? { member: { cell: task }, property: 'error' }
						: undefined;
					if (handlerError && taskError)
						return {
							if: {
								binary: '!==',
								left: { cell: handlerError },
								right: { literal: null },
							},
							whenTrue: { cell: handlerError },
							whenFalse: taskError,
						};
					return handlerError
						? { cell: handlerError }
						: (taskError ??
								refuse(
									`${what} reads the @catch error of a @try that reads no device value`,
								));
				}
				if (importsDevice(expression.name, scope))
					return refuse(
						`${what} reads \`${expression.name}\` from ${DEVICE_MODULE} as a value; read one of its fields`,
					);
				const repeat = scope.items.get(expression.name);
				if (repeat) return { item: repeat };
				const positioned = scope.indexes?.get(expression.name);
				if (positioned) return { index: positioned };
				const prop = propOf(expression.name, scope);
				if (
					prop?.kind === 'value' &&
					'route' in prop.expr &&
					prop.expr.route === 'url' &&
					!holdsMember
				)
					return refuse(
						`${what} uses the page's \`${expression.name}\` whole, which a phone reads only in JavaScript`,
					);
				if (prop?.kind === 'value') return prop.expr;
				const text = prop?.kind === 'children' ? projectedText(prop.chunk) : undefined;
				if (text !== undefined) return { literal: text };
				if (prop)
					return refuse(`${what} reads the callback \`${expression.name}\` as a value`);
				if (isPropName(expression.name, scope)) {
					const fallback = scope.module.componentFacts.get(scope.component)?.native
						?.propDefaults[expression.name];
					return fallback ? exprOf(fallback, what, scope) : { literal: null };
				}
				const computed =
					scope.module.computeds.get(scope.component)?.get(expression.name) ??
					scope.module.computeds.get('')?.get(expression.name);
				if (computed?.kind === 'computed' && computed.async)
					return asyncRead(computed, what, scope);
				// How many parts a family's roster has: render order, settled once the tree is built.
				const count =
					computed &&
					scope.module.graph.elementRosterCounts?.find(
						(fact) => fact.computedGraphNodeId === computed.id,
					);
				if (count) {
					const rosterKey = handleKey(count.rosterGraphNodeId, scope);
					if (rosterKey === undefined)
						return refuse(
							`${what} reads \`${expression.name}\`, a roster whose handle this build cannot place`,
						);
					const counted: { literal: number } = { literal: 0 };
					if (lateLowering) settleRosterCount({ expr: counted, roster: rosterKey, what });
					else rosterCounts.push({ expr: counted, roster: rosterKey, what });
					return counted;
				}
				if (computed) {
					if (inlining.has(computed.id))
						return refuse(
							`${what} reads the computed \`${expression.name}\` inside itself`,
						);
					inlining.add(computed.id);
					try {
						const roster = scope.module.rosterPositions.get(computed.id);
						if (roster) return rosterPosition(roster, scope, what);
						if (!computed.nativeExpression)
							return scriptComputed(computed, scope, what);
						const data = attempt(() =>
							exprOf(
								computed.nativeExpression,
								`the computed \`${expression.name}\``,
								{ ...scope, live: true },
							),
						);
						if (!data.failed || scriptMode === 'never') {
							if (data.value && computed.nativeReturns)
								computedReturns.set(data.value, {
									returns: computed.nativeReturns,
									module: scope.module,
								});
							return data.value;
						}
						data.rollBack();
						return scriptComputed(computed, scope, what);
					} finally {
						inlining.delete(computed.id);
					}
				}
				const cell = cellOf(expression.name, scope);
				if (cell) return { cell };
				const set = setCell(scope.module, expression.name, scope);
				if (set) return { cell: set };
				const ownHandle = scope.module.elementBindings.get(
					`${scope.component}#${expression.name}`,
				);
				if (ownHandle) {
					const binding = scope.module.bindingsById.get(ownHandle);
					return handleValue(
						`${scope.prefix}${ownHandle}`,
						binding?.plural === true,
						`${what} reads \`${expression.name}\``,
					);
				}
				const factoryHandle = scope.locals.has(expression.name)
					? undefined
					: scope.handles?.get(expression.name);
				if (factoryHandle)
					return handleValue(
						factoryHandle.key,
						factoryHandle.plural,
						`${what} reads \`${expression.name}\``,
					);
				if (scope.objects.has(expression.name))
					return refuse(
						`${what} reads \`${expression.name}\` whole; a native build reads its fields`,
					);
				const local = bodyLocal(expression.name, what, scope);
				if (local !== undefined) return local;
				const constant = constantAt(scope.module, expression.name);
				if (constant) return moduleConstant(constant, what, scope);
				const imported = scope.module.imports.get(expression.name);
				const asset =
					imported?.kind === 'default'
						? options.assetImport?.(imported.source, scope.module.graph.filename)
						: undefined;
				if (asset !== undefined) return { literal: asset };
				if (imported)
					return refuse(
						`${what} reads \`${expression.name}\` from \`${imported.source}\`, which this build cannot read as data`,
					);
				return refuse(
					`${what} reads \`${expression.name}\`, which is not state of this component`,
				);
			}
			case 'literal':
				return { literal: expression.value };
			case 'unary': {
				if (expression.operator === 'typeof')
					return refuse(
						`${what} uses \`typeof\` other than compared with 'string', 'number' or 'boolean'; a native value does not tell undefined from null`,
					);
				const value =
					expression.operator === '!'
						? testOf(expression.value, what, scope)
						: exprOf(expression.value, what, scope);
				return value && { unary: expression.operator, value };
			}
			case 'binary':
			case 'logical': {
				const typeTest = expression.kind === 'binary' ? typeTestOf(expression) : undefined;
				if (typeTest) {
					const value = exprOf(typeTest.value, what, scope);
					return (
						value && {
							binary: expression.operator as '===' | '!==',
							left: { unary: 'typeof', value },
							right: { literal: typeTest.type },
						}
					);
				}
				const left =
					expression.kind === 'logical' && expression.operator === '&&'
						? testOf(expression.left, what, scope)
						: exprOf(expression.left, what, scope);
				// As in JavaScript, a left side known when the app is built either decides `&&`, `||` or `??` (the right side never
				// runs) or hands the whole value to the right side.
				if (left && expression.kind === 'logical') {
					const known = buildTime(left);
					if (known) {
						const value = known.value;
						const decided =
							expression.operator === '&&'
								? !value
								: expression.operator === '||'
									? Boolean(value)
									: value !== null && value !== undefined;
						return decided ? left : exprOf(expression.right, what, scope);
					}
				}
				const right = exprOf(expression.right, what, scope);
				if (!left || !right) return null;
				// Strict equality tells undefined from null on the web; a native value does not, so a cell first holding the other one is refused.
				if (
					expression.kind === 'binary' &&
					(expression.operator === '===' || expression.operator === '!==')
				)
					for (const [written, other] of [
						[expression.left, right],
						[expression.right, left],
					] as const) {
						if (written.kind !== 'literal' || written.value !== null) continue;
						const spelled = written.undefined ? 'undefined' : 'null';
						const mixed = [...nullishCellsOf(other)].some((cell) =>
							written.undefined
								? initialOf(cell) === null && !undefinedFirst.has(cell)
								: undefinedFirst.has(cell),
						);
						if (mixed)
							return refuse(
								`${what} compares with \`${spelled}\` a value whose first value is \`${written.undefined ? 'null' : 'undefined'}\`; a native value does not tell undefined from null`,
							);
					}
				return expression.kind === 'binary'
					? { binary: expression.operator, left, right }
					: { logical: expression.operator, left, right };
			}
			case 'conditional': {
				const test = testOf(expression.test, what, scope);
				// A test known when the app is built picks its branch; the other never runs, as in JavaScript.
				const decided = test ? buildTime(test) : undefined;
				if (decided)
					return exprOf(
						decided.value ? expression.consequent : expression.alternate,
						what,
						scope,
					);
				const whenTrue = exprOf(expression.consequent, what, scope);
				const whenFalse = exprOf(expression.alternate, what, scope);
				return test && whenTrue && whenFalse ? { if: test, whenTrue, whenFalse } : null;
			}
			case 'template': {
				const parts = expression.parts.map((part) =>
					typeof part === 'string' ? part : exprOf(part, what, scope),
				);
				return parts.every((part) => part !== null)
					? { template: parts as (string | NativeExpr)[] }
					: null;
			}
			case 'member': {
				const holder = expression.object;
				// Number's constants, as JavaScript gives them; the non-finite ones travel as their names.
				if (
					holder.kind === 'read' &&
					holder.name === 'Number' &&
					!scope.locals.has('Number') &&
					!scope.args.has('Number') &&
					Object.hasOwn(NUMBER_CONSTANTS, expression.property)
				)
					return NUMBER_CONSTANTS[expression.property]!;
				if (
					holder.kind === 'read' &&
					scope.objects.has(holder.name) &&
					!scope.locals.has(holder.name)
				) {
					const object = scope.objects.get(holder.name)!;
					if (object.kind === 'fields') {
						const cell = object.cells.get(expression.property);
						return cell
							? { cell }
							: refuse(
									`${what} reads \`${holder.name}.${expression.property}\`, which is not one of its fields`,
								);
					}
					const field = object.instance.fields.get(expression.property);
					if (field?.kind === 'cell') return { cell: field.cell };
					if (field?.kind === 'expr')
						return sharedExpr(
							object.instance,
							expression.property,
							field.expression,
							field.computed,
							field.functionSpan,
						);
					if (field?.kind === 'handle')
						return handleValue(
							field.key,
							field.plural,
							`${what} reads \`${holder.name}.${expression.property}\``,
						);
					return refuse(
						`${what} reads \`${holder.name}.${expression.property}\` as a value`,
					);
				}
				const carried = scope.carried && eventFieldOf(expression, scope.carried.name);
				if (carried && scope.carried) {
					const field = EVENT_FIELDS[scope.carried.kind][carried];
					return field
						? { event: field }
						: refuse(
								`${what} reads \`${scope.carried.name}.${carried}\`, which a phone does not report yet`,
							);
				}
				if (
					holder.kind === 'read' &&
					holder.name === 'document' &&
					!isBound('document', scope)
				)
					return expression.property === 'activeElement'
						? { focused: true }
						: refuse(`${what} reads \`document.${expression.property}\``);
				if (
					expression.property === 'body' &&
					holder.kind === 'member' &&
					holder.property === 'ownerDocument'
				)
					return { literal: NATIVE_DOCUMENT_BODY };
				if (expression.property === OVERLAY_FOCUS_ORIGIN_PROPERTY) {
					const overlay = exprOf(holder, what, scope);
					return overlay && { focusOrigin: overlay };
				}
				if (
					holder.kind === 'read' &&
					holder.name === scope.opaque &&
					!scope.args.has(holder.name)
				) {
					if (TOUCH_MODIFIERS.has(expression.property)) return { literal: false };
					if (
						(scope.typing === 'keydown' || scope.typing === 'keyup') &&
						expression.property === 'key'
					)
						return { event: 'key' };
					if (scope.clicking && expression.property === 'detail')
						return { event: 'detail' };
					if (scope.animating && (expression.property === 'animationName' || expression.property === 'elapsedTime'))
						return { event: expression.property };
					// No ::before or ::after box is animated on a phone: an animation event's pseudo-element is always ''.
					if (scope.animating && expression.property === 'pseudoElement') return { literal: '' };
					if (
						(scope.typing === 'keydown' || scope.typing === 'keyup') &&
						expression.property === 'isComposing'
					)
						return { literal: false };
					if (
						scope.pressed &&
						(expression.property === 'target' ||
							expression.property === 'currentTarget')
					) {
						if (expression.property === 'target') pressedTargetRead = true;
						return elementValue(scope.pressed[expression.property]);
					}
					return refuse(
						`${what} reads \`${holder.name}.${expression.property}\`, which a tap on a phone does not have`,
					);
				}
				if (
					scope.event !== undefined &&
					expression.property === 'value' &&
					holder.kind === 'member' &&
					(holder.property === 'currentTarget' || holder.property === 'target') &&
					holder.object.kind === 'read' &&
					holder.object.name === scope.event
				)
					return { event: 'value' };
				// An input event's target is the field typed into, as an element its handler can pass on.
				if (
					scope.event !== undefined &&
					typedField !== undefined &&
					(expression.property === 'currentTarget' || expression.property === 'target') &&
					holder.kind === 'read' &&
					holder.name === scope.event &&
					!scope.locals.has(holder.name)
				)
					return elementValue(typedField);
				if (
					holder.kind === 'read' &&
					!scope.locals.has(holder.name) &&
					scope.deviceObjects.has(holder.name)
				) {
					const cell = objectFieldCell(
						holder.name,
						scope.deviceObjects.get(holder.name)!,
						expression.property,
						what,
					);
					return cell === null ? null : { cell };
				}
				if (holder.kind === 'read') {
					const device = deviceName([holder.name, expression.property], scope);
					if (
						device !== undefined &&
						holder.name !== undefined &&
						scope.module.imports.get(holder.name)?.importedName === 'platform'
					)
						return refuse(
							`${what} reads \`${device}\`, which is decided per phone; build the payload with a target`,
						);
					if (device !== undefined)
						return isDeviceValue(device)
							? { cell: deviceValueCell(device) }
							: refuse(
									`${what} reads \`${device}\`, which ${DEVICE_MODULE} has no native value for yet`,
								);
				}
				pageUrlReadable = holder.kind === 'read';
				const object = exprOf(expression.object, what, scope);
				pageUrlReadable = false;
				if (object && 'route' in object && object.route === 'url')
					return PAGE_URL_DATA_MEMBERS.has(expression.property)
						? { member: object, property: expression.property }
						: refuse(
								`${what} reads \`.${expression.property}\` of the page's url; outside JavaScript a phone reads only its pathname, search and hash`,
							);
				const message = messageOfError(object);
				if (message)
					return expression.property === 'message'
						? message
						: expression.property === 'name'
							? { literal: 'Error' }
							: refuse(
									`${what} reads \`.${expression.property}\` of an error; a native build reads its \`message\` and \`name\``,
								);
				const element = elementOf(object);
				if (
					element !== undefined &&
					element === typedField &&
					expression.property === 'value'
				)
					return { event: 'value' };
				if (element !== undefined && expression.property === 'value' && scope.live) {
					const node = nodeById().get(element);
					if (
						node?.kind === 'element' &&
						TEXT_ENTRY.has(node.element) &&
						!isTicked(element) &&
						node.attributes?.['type'] !== 'hidden'
					) {
						if (node.row)
							return refuse(
								`${what} reads the text of a field in a @for row, which a native build cannot name yet`,
							);
						readFields.add(element);
						return { field: element };
					}
				}
				if (element !== undefined && isTicked(element)) {
					if (expression.property === 'checked') return { checked: element };
					if (expression.property === 'value')
						return {
							logical: '??',
							left: attributeOf(element, 'value'),
							right: { literal: 'on' },
						};
				}
				if (!object) return null;
				const member: NativeExpr = {
					member: object,
					property: expression.property,
					...(expression.optional ? { optional: true as const } : {}),
				};
				// A field of an object or array known when the app is built is that field's value.
				if (rowCopies.has(object))
					return refuse(
						`${what} counts or indexes the elements of a @for's rows, which a native build does not know when it is built`,
					);
				const field =
					'array' in object || 'object' in object ? buildTime(member) : undefined;
				return field && isScalar(field.value) ? { literal: field.value } : member;
			}
			case 'call': {
				if (expression.callee === 'Date.now' || expression.callee === 'new Date') {
					if (expression.arguments.length > 0)
						return refuse(
							`${what} makes a date from a value (\`${expression.callee}(…)\`); only the clock (\`new Date()\`, \`Date.now()\`) has a native meaning yet`,
						);
					// A render reads the clock when the page is served (when the screen opens); a handler or computed when it runs.
					const now: NativeExpr = scope.live
						? { call: 'Date.now', arguments: [] }
						: openClock();
					return expression.callee === 'Date.now' ? now : dateValue(now);
				}
				if (!BUILTINS.has(expression.callee))
					return refuse(
						`${what} uses a call to \`${expression.callee}\`, which needs a script engine`,
					);
				const args = all(expression.arguments);
				return args && { call: expression.callee as NativeBuiltin, arguments: args };
			}
			case 'index': {
				const of = exprOf(expression.object, what, scope);
				const at = exprOf(expression.index, what, scope);
				if (!of || !at) return null;
				// Data and a key both known when the app is built: the member they name, `undefined` (null) when absent.
				const holder = buildTime(of);
				const key = buildTime(at);
				if (
					holder &&
					key &&
					(typeof key.value === 'string' || typeof key.value === 'number')
				) {
					const data = holder.value;
					const name = String(key.value);
					if (data !== null && typeof data === 'object' && !tokenElement.has(data)) {
						const found = Object.hasOwn(data, name)
							? (data as Record<string, unknown>)[name]
							: null;
						const literal = expressionOfValue(found ?? null);
						if (literal) return literal;
					}
				}
				// A record known when the app is built, read by a key that is not: the value of the key it equals, null for none.
				const record = holder?.value;
				if (
					record !== null &&
					typeof record === 'object' &&
					!Array.isArray(record) &&
					!tokenElement.has(record)
				) {
					const key: NativeExpr = { call: 'String', arguments: [at] };
					let chosen: NativeExpr = { literal: null };
					for (const [name, value] of Object.entries(record).reverse()) {
						const literal = expressionOfValue(value);
						if (!literal)
							return refuse(
								`${what} reads \`${name}\` of a record whose value is not data`,
							);
						chosen = {
							if: { binary: '===', left: key, right: { literal: name } },
							whenTrue: literal,
							whenFalse: chosen,
						};
					}
					return chosen;
				}
				return { at, of };
			}
			case 'apply': {
				const name = expression.callee;
				if (
					scope.locals.has(name) ||
					scope.args.has(name) ||
					scope.items.has(name) ||
					scope.objects.has(name) ||
					isPropName(name, scope) ||
					cellOf(name, scope)
				)
					return refuse(`${what} calls \`${name}\`, a value the build cannot call`);
				const found = functionAt(scope.module, name);
				const unknown = () =>
					refuse(`${what} uses a call to \`${name}\`, which needs a script engine`);
				if (!found && !handlerCallsScript) return unknown();
				const key = found && `${found.module.graph.filename}#${found.fn.name}`;
				if (key && inlining.has(key))
					return refuse(`${what} calls \`${name}\` inside itself`);
				const args = all(expression.arguments);
				if (!args) return null;
				const evaluate = (): NativeExpr | null => {
					if (!found || !key) return unknown();
					const { parameters, statements } = found.fn.native;
					const inner = parameters.reduce<Scope>(
						(bound, parameter, index) =>
							bindName(bound, parameter, args[index] ?? { literal: null }),
						helperScope(found.module, scope),
					);
					inlining.add(key);
					try {
						return evaluateFunction(
							statements,
							`the function \`${found.fn.name}\``,
							inner,
							new Set(parameters),
						);
					} finally {
						inlining.delete(key);
					}
				};
				if (!handlerCallsScript) {
					if (!readingStyle || !returnsTemplate(found)) return evaluate();
					const data = attempt(evaluate);
					if (!data.failed) return data.value;
					data.rollBack();
					// A style helper's one returned template keeps its text; a call in a hole that data cannot spell runs as JavaScript.
					handlerCallsScript = true;
					const holed = attempt(() => {
						try {
							return evaluate();
						} finally {
							handlerCallsScript = false;
						}
					});
					if (!holed.failed && holed.value && numberHoles(holed.value))
						return holed.value;
					holed.rollBack();
					return evaluate();
				}
				// The outermost call runs whole in the script, so a value its body uses twice is computed once.
				const asData = <T>(run: () => T): T => {
					handlerCallsScript = false;
					try {
						return run();
					} finally {
						handlerCallsScript = true;
					}
				};
				const data = asData(() => attempt(evaluate));
				if (!data.failed) return data.value;
				data.rollBack();
				const called = attempt(() =>
					scriptCall(scope.module, name, args, what, scope.span),
				);
				if (called.value && !called.failed) return called.value;
				called.rollBack();
				return asData(evaluate);
			}
			case 'instanceof': {
				const value = exprOf(expression.value, what, scope);
				if (!value) return null;
				if (elementOf(value) !== undefined) return { literal: true };
				if ('literal' in value) return { literal: false };
				return { isElement: value };
			}
			case 'array': {
				const items = expression.items.map((item) => {
					const value = exprOf(item.value, what, scope);
					return value && { spread: item.spread, value };
				});
				return items.every((item) => item !== null)
					? { array: items as { spread: boolean; value: NativeExpr }[] }
					: null;
			}
			case 'object': {
				const entries = expression.entries.map(([key, value]) => {
					const lowered = exprOf(value, what, scope);
					return lowered && ([key, lowered] as const);
				});
				return entries.every((entry) => entry !== null)
					? { object: entries as (readonly [string, NativeExpr])[] }
					: null;
			}
			case 'merge': {
				const parts = expression.parts.map((part) => exprOf(part, what, scope));
				return parts.every((part) => part !== null)
					? { merge: parts as NativeExpr[] }
					: null;
			}
			case 'method': {
				if (
					expression.method === 'getElementById' &&
					expression.object.kind === 'read' &&
					expression.object.name === 'document' &&
					!isBound('document', scope) &&
					expression.arguments.length === 1
				) {
					const id = exprOf(expression.arguments[0], what, scope);
					return id && { byId: id };
				}
				if (
					expression.method === 'has' &&
					expression.object.kind === 'read' &&
					expression.arguments.length === 1
				) {
					const set = setCell(scope.module, expression.object.name, scope);
					if (set) {
						const member = exprOf(expression.arguments[0], what, scope);
						return (
							member && {
								method: 'includes',
								target: { cell: set },
								arguments: [member],
							}
						);
					}
				}
				if (
					scope.typing === 'paste' &&
					expression.method === 'getData' &&
					expression.object.kind === 'member' &&
					expression.object.property === 'clipboardData' &&
					expression.object.object.kind === 'read' &&
					expression.object.object.name === scope.opaque &&
					!scope.args.has(scope.opaque)
				) {
					const [format, ...rest] = expression.arguments;
					if (
						rest.length === 0 &&
						format?.kind === 'literal' &&
						(format.value === 'text' || format.value === 'text/plain')
					)
						return { event: 'text' };
					return refuse(
						`${what} reads the clipboard other than as plain text (\`getData('text')\`), which a phone's paste does not give`,
					);
				}
				if (!METHODS.has(expression.method)) {
					const site = methodCallSite(expression);
					if (site && isDeviceCallSite(site, scope))
						return refuse(
							`${what} calls \`${site.callee}\` inside an expression; call it as a handler statement or as an async computed's body`,
						);
					const mark = diagnostics.length;
					const holder = exprOf(expression.object, what, scope);
					// A call's own refusal (`new Date(value)`) already says what it is.
					if (!holder && expression.object.kind === 'call') return null;
					const time = dateOf(holder);
					if (time) {
						if (
							expression.arguments.length === 0 &&
							DATE_TIME_METHODS.has(expression.method)
						)
							return time;
						if (
							expression.arguments.length === 0 &&
							DATE_ISO_METHODS.has(expression.method)
						)
							return { call: 'Date.toISOString', arguments: [time] };
						return refuse(
							`${what} calls \`.${expression.method}()\` on a date, which depends on a time zone or locale (the web uses the server's where it renders); only \`getTime()\`, \`valueOf()\`, \`toISOString()\` and \`toJSON()\` have a native meaning yet`,
						);
					}
					if (holder && ('formData' in holder || entryLists.has(JSON.stringify(holder))))
						return entryRead(
							holder,
							expression.method,
							expression.arguments,
							what,
							scope,
						);
					const element = elementOf(holder);
					if (
						element === undefined &&
						holder &&
						expression.method === 'contains' &&
						expression.arguments.length === 1
					) {
						const node = exprOf(expression.arguments[0], what, scope);
						return node && { contains: holder, node };
					}
					if (
						element === undefined &&
						holder &&
						expression.method === 'hasPointerCapture' &&
						expression.arguments.length === 1
					) {
						const pointer = exprOf(expression.arguments[0], what, scope);
						return pointer && { captures: holder, pointer };
					}
					if (element === undefined) {
						if (holder === null && expression.object.kind === 'new') return null;
						diagnostics.length = mark;
						return refuse(
							`${what} uses a call to \`${calleeText(expression.object)}.${expression.method}\`, which needs a script engine`,
						);
					}
					return elementMethod(
						element,
						expression.method,
						expression.arguments,
						what,
						scope,
					);
				}
				if (expression.method === 'reverse' && expression.object.kind !== 'array')
					return refuse(
						`${what} reverses an array in place; reverse a copy (\`[...list].reverse()\`)`,
					);
				const target = exprOf(expression.object, what, scope);
				const args = expression.arguments.map((argument) => {
					if (argument.kind !== 'lambda') return exprOf(argument, what, scope);
					const inner: Scope = {
						...scope,
						locals: new Set([...scope.locals, ...argument.parameters]),
					};
					const lambdaBody = exprOf(argument.body, what, inner);
					return lambdaBody && { lambda: argument.parameters, body: lambdaBody };
				});
				return target && args.every((argument) => argument !== null)
					? {
							method: expression.method as NativeMethod,
							target,
							arguments: args as NativeExpr[],
						}
					: null;
			}
			case 'let': {
				const value = exprOf(expression.value, what, scope);
				return (
					value && exprOf(expression.body, what, bindName(scope, expression.name, value))
				);
			}
			case 'lambda':
			case 'function':
				return refuse(`${what} uses a function value outside a method call`);
			case 'await':
				return refuse(
					`${what} awaits inside an expression; a native build awaits only the whole value of a statement`,
				);
			case 'new':
				return newOf(expression, what, scope);
			case 'unsupported':
				return refuse(`${what} uses ${expression.construct}, which needs a script engine`);
		}
	}

	/** `new FormData(form)`, `new Error(message)` and `new Promise(executor)`; any other `new` needs a script engine. */
	function newOf(
		expression: Extract<SemanticExpression, { kind: 'new' }>,
		what: string,
		scope: Scope,
	): NativeExpr | null {
		const [first, ...more] = expression.arguments;
		if (expression.callee === 'FormData') {
			if (more.length > 0)
				return refuse(
					`${what} builds FormData with a submitter, which a native build does not read yet`,
				);
			const holder = first && exprOf(first, what, scope);
			const element = elementOf(holder);
			const node = element === undefined ? undefined : nodeById().get(element);
			if (node?.kind !== 'element' || node.element !== 'form')
				return holder === null
					? null
					: refuse(`${what} builds FormData from something other than its form`);
			return { formData: node.id };
		}
		if (expression.callee === 'Error') {
			const message = first ? exprOf(first, what, scope) : { literal: '' };
			return message && errorValue({ call: 'String', arguments: [message] });
		}
		if (expression.callee === 'Promise') {
			if (first?.kind !== 'function' || more.length > 0)
				return refuse(`${what} makes a promise from something other than one function`);
			const [resolve, reject] = first.parameters;
			const settle = settleOf(
				first.body,
				scope,
				{ ...(resolve ? { resolve } : {}), ...(reject ? { reject } : {}) },
				what,
			);
			return settle && promiseValue(settle);
		}
		return refuse(`${what} uses \`new ${expression.callee}\`, which needs a script engine`);
	}

	/** `get`, `getAll` and `has` on a form's entries, `[name, value]` pairs, with FormData's meaning. */
	function entryRead(
		entries: NativeExpr,
		method: string,
		args: ReadonlyArray<SemanticExpression>,
		what: string,
		scope: Scope,
	): NativeExpr | null {
		const [first, ...more] = args;
		if (
			(method !== 'get' && method !== 'getAll' && method !== 'has') ||
			!first ||
			more.length > 0
		)
			return refuse(
				`${what} calls FormData's \`${method}()\`; a native build reads \`get\`, \`getAll\` and \`has\``,
			);
		const name = exprOf(first, what, scope);
		if (!name) return null;
		const entry = 'formdata:entry';
		const named = {
			lambda: [entry],
			body: {
				binary: '===',
				left: { member: { local: entry }, property: '0' },
				right: { call: 'String', arguments: [name] },
			},
		} as NativeExpr;
		const matching: NativeExpr = { method: 'filter', target: entries, arguments: [named] };
		if (method === 'has') return { method: 'some', target: entries, arguments: [named] };
		if (method === 'getAll')
			return {
				method: 'map',
				target: matching,
				arguments: [{ lambda: [entry], body: { member: { local: entry }, property: '1' } }],
			};
		return {
			if: { method: 'some', target: entries, arguments: [named] },
			whenTrue: { member: { member: matching, property: '0' }, property: '1' },
			whenFalse: { literal: null },
		};
	}

	/** Attributes whose value is an element handle, by host: lowered to the bound elements' node ids once all are known. */
	const handleAttributes = (chunk: SemanticMarkupChunk, path: ReadonlyArray<number>) =>
		chunk.slots.flatMap((slot) =>
			slot.kind === 'attribute' &&
			comparePaths(slot.coordinate.path, path) === 0 &&
			(slot.residue.kind === 'element-handle-id' ||
				slot.residue.kind === 'element-handle-id-list')
				? [
						{
							name: slot.name,
							handles:
								slot.residue.kind === 'element-handle-id'
									? [slot.residue.handleGraphNodeId]
									: slot.residue.handleGraphNodeIds,
						},
					]
				: [],
		);
	/** Where a handle graph node lives in this build: the shared instance (or component instance) the scope resolved. */
	const handleKey = (graphNodeId: string, scope: Scope): string | undefined => {
		const binding = scope.module.bindingsById.get(graphNodeId);
		if (binding?.sharedDefinitionId) {
			for (const object of scope.objects.values()) {
				const instance = object.kind === 'instance' ? object.instance : object.instance;
				if (instance?.definition.id === binding.sharedDefinitionId)
					return `${instance.prefix}${graphNodeId}`;
			}
			return undefined;
		}
		return binding ? `${scope.handlePrefix ?? scope.prefix}${graphNodeId}` : undefined;
	};
	const boundHandles = new Map<string, string[]>();
	/** How many times each caller's children have been lowered, by the caller's prefix and the children's chunk. */
	const projections = new Map<string, number>();
	/** The @if arms a node sits in, outermost to innermost, by branch. */
	const armsOf = (id: string): Map<string, number> => {
		const byId = nodeById();
		const arms = new Map<string, number>();
		for (let node = byId.get(id); node; node = node.parent ? byId.get(node.parent) : undefined)
			if (node.arm && !arms.has(node.arm.branch)) arms.set(node.arm.branch, node.arm.index);
		return arms;
	};
	/** Whether two nodes sit in different arms of one @if, so at most one of them is ever shown. */
	const excludes = (a: string, b: string): boolean => {
		const inB = armsOf(b);
		return [...armsOf(a)].some(
			([branch, index]) => inB.has(branch) && inB.get(branch) !== index,
		);
	};
	/** Roster sizes read while the tree was walked, settled from the handles bound once it is built. */
	const rosterCounts: { expr: { literal: number }; roster: string; what: string }[] = [];
	/** A roster's size, once every part is bound: a handler's copy of the expression takes it, as the web counts the parts it rendered. */
	const settleRosterCount = (read: (typeof rosterCounts)[number]) => {
		const byId = nodeById();
		const members = boundHandles.get(read.roster) ?? [];
		// A part in an @if arm or a @for row joins and leaves the roster while the app runs, which a fixed number cannot follow.
		if (members.some((id) => byId.get(id)?.arm || byId.get(id)?.row))
			refuse(
				`${read.what}: a roster with a part inside an @if arm or @for row, whose size changes while the app runs`,
			);
		else read.expr.literal = members.length;
	};
	const dialogOps: { op: 'dialog'; node: string; method: 'showModal' | 'close' }[] = [];
	const handleReferences: {
		readonly node: string;
		readonly attribute: string;
		readonly keys: ReadonlyArray<string | undefined>;
	}[] = [];

	/** Each element's `style` that follows state, by element id, as text and number holes. */
	const styleParts = new Map<string, StylePart[]>();
	const caseOf = new Map<string, NonNullable<ReturnType<typeof styleCaseOf>>>();
	const styleCases: { readonly id: string; readonly value: NativeExpr }[] = [];
	const slots: {
		readonly id: string;
		readonly value: NativeExpr;
		readonly integer?: true;
		readonly when?: { readonly case: string; readonly value: boolean };
		readonly row?: string;
	}[] = [];
	const bindingsOf = (
		host: string,
		outer: Scope,
		skip: ReadonlySet<string>,
		textField: boolean,
	): ElementBindings =>
		(outer.module.readsByHost.get(host) ?? []).flatMap((read): ElementBindings => {
			const scope = readScope(read, outer);
			const target = read.target;
			if (target.kind === 'text') return [];
			if (target.kind === 'style') {
				readingStyle = true;
				let value: NativeExpr | null;
				try {
					value = exprOf(read.expression, 'the `style` attribute', scope);
				} finally {
					readingStyle = false;
				}
				if (!value) return [];
				const given = joinedStyle(stylePartsOf(value));
				// A style that is one hole and no text is text the build cannot see (a helper's return), never a bare number.
				const parts = given?.some((part) => typeof part === 'string') ? given : null;
				const styleCase = parts || isChosenText(value) ? null : styleCaseOf(value);
				if (parts) styleParts.set(outer.prefix + host, parts);
				else if (isChosenText(value)) return [{ attribute: 'style', value }];
				else if (styleCase) {
					styleParts.set(outer.prefix + host, styleCase.parts);
					caseOf.set(outer.prefix + host, styleCase);
				} else
					refuse(
						'a `style` that follows state whose text is not known when the app is built (only numbers in it may follow state)',
					);
				return [];
			}
			if (target.kind === 'attribute' && skip.has(target.name)) return [];
			// A checkbox's checkedness and mixed look are its state, not attributes: a form reads `checked`.
			if (
				target.kind === 'property' &&
				(target.name === 'checked' || target.name === 'indeterminate') &&
				scope.module.tagOf.get(host) === 'input' &&
				!textField
			) {
				const value = exprOf(read.expression, `the \`${target.name}\` property`, scope);
				return value ? [{ property: target.name, value }] : [];
			}
			if (
				target.kind === 'property' &&
				target.name === 'selected' &&
				scope.module.tagOf.get(host) === 'option'
			) {
				const value = exprOf(read.expression, 'the `selected` property', scope);
				return value ? [{ property: 'selected' as const, value }] : [];
			}
			// A button's or checkbox's `value` is the form value its `value` attribute reflects; only a text field shows one.
			if (
				target.kind === 'property' &&
				target.name === 'value' &&
				(!TEXT_ENTRY.has(scope.module.tagOf.get(host) ?? '') || !textField)
			) {
				const value = exprOf(read.expression, 'the `value` attribute', scope);
				return value ? [{ attribute: 'value', value }] : [];
			}
			if (target.kind === 'property' && target.name === 'value') {
				const value = exprOf(read.expression, 'the `value` property', scope);
				return value ? [{ property: 'value' as const, value }] : [];
			}
			if (target.kind === 'attribute') {
				const value = renderValue(
					read.expression,
					() => readScript(scope.module, read.sourceSpan),
					`the \`${target.name}\` attribute`,
					scope,
				);
				return value ? [{ attribute: target.name, value }] : [];
			}
			if (target.kind === 'class') {
				const given = renderValue(
					read.expression,
					() => readScript(scope.module, read.sourceSpan),
					'the class',
					scope,
				);
				if (!given) return [];
				const value: NativeExpr =
					target.trueValue !== undefined && target.falseValue !== undefined
						? {
								if: given,
								whenTrue: { literal: target.trueValue },
								whenFalse: { literal: target.falseValue },
							}
						: given;
				const lead = target.leadingClass || undefined;
				const constant = target.constantClass || undefined;
				// As the web writes it: `[leading, value, constant].filter(Boolean).join(' ')`, the scopes kept around the value.
				const fixed = [lead, constant].filter(Boolean).join(' ');
				return [
					{
						attribute: 'class',
						value:
							fixed === ''
								? value
								: {
										if: value,
										whenTrue: {
											template: [
												...(lead ? [`${lead} `] : []),
												value,
												...(constant ? [` ${constant}`] : []),
											],
										},
										whenFalse: { literal: fixed },
									},
					},
				];
			}
			refuse(`a ${target.kind} binding${'name' in target ? ` (\`${target.name}\`)` : ''}`);
			return [];
		});
	/** A template read's scope: where it is written, and whether the web re-derives it (a computed) or renders it once. */
	const readScope = (
		read: SemanticGraphArtifact['templateReads'][number],
		scope: Scope,
	): Scope => ({
		...scope,
		live: read.computedGraphNodeId !== undefined,
		...(read.sourceSpan ? { span: read.sourceSpan } : {}),
	});
	const textPartOf = (graphNodeId: string, scope: Scope): NativeTextPart | null => {
		const cell = scope.cells.byBinding.get(graphNodeId);
		if (cell) return { cell };
		const read = scope.module.computedReads.get(graphNodeId);
		const expr = read
			? renderValue(
					read.expression,
					() => readScript(scope.module, read.sourceSpan),
					'a text expression',
					readScope(read, scope),
				)
			: refuse('a text binding that is not state');
		return expr && { expr };
	};

	const nodes: NativeNode[] = [];
	/** Where each element node is written, for refusals found after lowering. */
	const nodeSpans = new Map<string, SourceSpan | undefined>();
	/** Each list's row key as an expression of its row item: how a row's instance ids are spelt (`<node>@<key>`). */
	/** A row's key as its instance ids spell it: an inner row's is its outer row's, `@`, then its own. */
	const rowKeys = new Map<string, ReadonlyArray<string | NativeExpr>>();
	const textRuns = new Map<string, number>();
	const lowered = new Set<string>();

	const events: NativeViewPayload['events'][number][] = [];
	const handlers: { readonly id: string; ops: NativeOp[] }[] = [];
	const pendingHandlers: {
		readonly handler: { readonly id: string; ops: NativeOp[] };
		readonly event: SemanticEvent;
		readonly scope: Scope;
		readonly host: string;
		/** A forwarded callback's run, added after what the handler already runs. */
		readonly after?: true;
	}[] = [];
	const loweredEvents = new Set<string>();
	const loweredBehaviors = new Set<number>();
	/** An element's `attach` behavior as the handlers a phone runs: its own run when the element shows, and the cleanup it returns when the element leaves. */
	/** The cleanup events of `attach` behaviors with no cleanup written inline: only a script's run can return one. */
	const cleanupsUnwritten = new Set<string>();
	const attachEvents = (behavior: SemanticBehavior, id: string): SemanticEvent[] => {
		const what = `the attach behavior \`${behavior.source}\``;
		if (!behavior.functionSpan || !behavior.statements) {
			refuse(`${what} is not a function written inline, which is the only attach a native build runs as data`);
			return [];
		}
		if ((behavior.functionParameters?.length ?? 0) > 1) {
			refuse(`${what} takes more than its element`, behavior.functionSpan);
			return [];
		}
		const shared = {
			hostNodeId: behavior.hostNodeId,
			hasSyncPolicyCandidate: false,
			handlerSpan: behavior.functionSpan,
			...(behavior.catchResets ? { handlerCatchResets: behavior.catchResets } : {}),
		};
		if (!behavior.cleanupStatements) cleanupsUnwritten.add(`${id}/cleanup`);
		return [
			{
				...shared,
				id,
				eventName: ATTACH_EVENT,
				handlerParameters: behavior.functionParameters ?? [],
				handlerStatements: behavior.statements,
			},
			// A script `attach` may return a cleanup data cannot see, so the cleanup event is always made; it is dropped again
			// when `attach` ran as data and returned none.
			{
				...shared,
				id: `${id}/cleanup`,
				eventName: DETACH_EVENT,
				handlerParameters: [],
				handlerStatements: behavior.cleanupStatements ?? [],
			},
		];
	};
	const lowerChunk = (
		chunk: SemanticMarkupChunk,
		baseParent: string | null,
		place: NativePlace,
		scope: Scope,
	) => {
		if (scope.module === rootModule) lowered.add(chunk.id);
		const items: Item[] = [
			...chunk.hosts.map((host): Item => ({
				kind: 'host',
				id: host.hostNodeId,
				path: host.coordinate.path,
				...(host.sourceSpan ? { span: host.sourceSpan } : {}),
			})),
			...(chunk.texts ?? []).map((text): Item => ({
				kind: 'part',
				part: { text: text.text },
				path: text.coordinate.path,
			})),
		];
		for (const slot of chunk.slots) {
			if (slot.kind === 'attribute' || slot.kind === 'spread-attributes') continue;
			if (slot.kind === 'child-component') {
				items.push({
					kind: 'child',
					edge: slot.componentEdgeId,
					template: slot.childTemplateId,
					...(slot.projectionChunkId ? { projection: slot.projectionChunkId } : {}),
					path: slot.coordinate.path,
				});
				continue;
			}
			if (slot.kind === 'repeat') {
				items.push({
					kind: 'repeat',
					id: slot.repeatId,
					row: slot.rowTemplateId,
					...(slot.emptyTemplateId ? { empty: slot.emptyTemplateId } : {}),
					path: slot.coordinate.path,
				});
				continue;
			}
			if (slot.kind === 'branch') {
				items.push({
					kind: 'branch',
					id: slot.branchSiteId,
					arms: slot.armTemplateIds,
					path: slot.coordinate.path,
				});
				continue;
			}
			if (slot.kind === 'async') {
				items.push({
					kind: 'boundary',
					id: slot.boundaryId,
					arms: slot.armTemplateIds,
					path: slot.coordinate.path,
				});
				continue;
			}
			if (slot.kind === 'dynamic-host') {
				items.push({ kind: 'dynamic', slot, path: slot.coordinate.path });
				continue;
			}
			if (slot.kind !== 'text') {
				refuse(`a ${(slot as { readonly kind: string }).kind} binding`);
				continue;
			}
			if (slot.raw) {
				items.push({ kind: 'children', path: slot.coordinate.path });
				continue;
			}
			if (slot.nativeExpression && slot.residue.kind !== 'element-handle-id') {
				const lowered = renderValue(
					slot.nativeExpression,
					() => readScript(scope.module, slot.nativeSpan),
					'a text expression',
					{
						...scope,
						live: slot.residue.kind === 'graph-read',
						...(slot.nativeSpan ? { span: slot.nativeSpan } : {}),
					},
				);
				const expr =
					lowered && mentionsDate(lowered)
						? refuse(`a text expression shows ${DATE_AS_VALUE}`, slot.nativeSpan)
						: lowered;
				if (expr)
					items.push({
						kind: 'part',
						part: 'cell' in expr ? { cell: expr.cell } : { expr },
						path: slot.coordinate.path,
					});
				continue;
			}
			if (slot.residue.kind === 'repeat-item') {
				const repeatId = slot.residue.repeatId;
				const expr = slot.residue.path.reduce<NativeExpr>(
					(object, property) => ({ member: object, property }),
					{ item: repeatId },
				);
				items.push({ kind: 'part', part: { expr }, path: slot.coordinate.path });
				continue;
			}
			if (slot.residue.kind !== 'graph-read') {
				refuse(`a text binding the compiler renders once (${slot.residue.kind})`);
				continue;
			}
			const path = slot.residue.path;
			if (scope.module.propBindingIds.has(slot.residue.graphNodeId)) {
				const [name, ...rest] = path;
				const prop = name === undefined ? undefined : scope.props.get(name);
				if (prop?.kind !== 'value') {
					refuse(
						`a text binding that reads the prop \`${name ?? ''}\` this instance was not given as a value`,
					);
					continue;
				}
				const expr = rest.reduce<NativeExpr>(
					(object, property) => ({ member: object, property }),
					prop.expr,
				);
				items.push({
					kind: 'part',
					part: 'cell' in expr ? { cell: expr.cell } : { expr },
					path: slot.coordinate.path,
				});
				continue;
			}
			if (path.length > 1 || (path.length === 1 && path[0] !== 'length')) {
				refuse(`a text binding that reads \`.${path.join('.')}\` of state`);
				continue;
			}
			const read = textPartOf(slot.residue.graphNodeId, scope);
			const part: NativeTextPart | null =
				read && path.length === 1 && 'cell' in read
					? { expr: { member: { cell: read.cell }, property: 'length' } }
					: read;
			if (part) items.push({ kind: 'part', part, path: slot.coordinate.path });
		}
		items.sort((a, b) => comparePaths(a.path, b.path));

		const hostPaths = items.filter((item) => item.kind === 'host');
		const parentOf = (path: ReadonlyArray<number>): string | null => {
			let parent: (typeof hostPaths)[number] | null = null;
			for (const host of hostPaths) {
				if (isPrefix(host.path, path) && (!parent || host.path.length > parent.path.length))
					parent = host;
			}
			return parent ? scope.prefix + parent.id : baseParent;
		};

		let open: {
			parent: string | null;
			parts: NativeTextPart[];
			last: ReadonlyArray<number>;
		} | null = null;
		const close = () => {
			if (!open) return;
			// Text at the top of the page has no element: its runs are numbered per component instance.
			const runs = open.parent ?? `\0${scope.prefix}`;
			const index = textRuns.get(runs) ?? 0;
			textRuns.set(runs, index + 1);
			nodes.push({
				kind: 'text',
				id:
					open.parent === null
						? `${scope.prefix}text${index}`
						: `${open.parent}:text${index}`,
				parent: open.parent,
				parts: open.parts,
				...place,
			});
			open = null;
		};
		const attributesAt = (path: ReadonlyArray<number>) =>
			Object.fromEntries(
				(chunk.attributes ?? [])
					.filter((attribute) => comparePaths(attribute.coordinate.path, path) === 0)
					.map((attribute) => [attribute.name, attribute.value]),
			) as Record<string, string>;
		const boundAt = (path: ReadonlyArray<number>) =>
			chunk.slots.flatMap((slot) =>
				slot.kind === 'attribute' && comparePaths(slot.coordinate.path, path) === 0
					? [slot.name]
					: [],
			);
		// A <select> hidden from sight and from screen readers only carries a value for its form: outside one it does nothing.
		const hiddenFormValue = (path: ReadonlyArray<number>): boolean =>
			attributesAt(path)['aria-hidden'] === 'true' && !boundAt(path).includes('aria-hidden');
		/** Subtrees lowered whole (an `<svg>`) or never shown (`<template>`): their items are not lowered one by one. */
		const consumed: ReadonlyArray<number>[] = [];
		/** Inside a consumed `<svg>`, components and `{children}` whose shapes it draws while the app runs. */
		const drawnLive: ReadonlyArray<number>[] = [];
		for (const item of items) {
			if (
				consumed.some((path) => isPrefix(path, item.path)) &&
				!drawnLive.some((path) => path === item.path || isPrefix(path, item.path))
			)
				continue;
			const parent = parentOf(item.path);
			if (item.kind === 'dynamic') {
				close();
				const { slot } = item;
				const span = scope.module.hostSpans.get(slot.hostNodeId);
				const tagExpr =
					slot.nativeTag && exprOf(slot.nativeTag, 'the tag of a dynamic element', scope);
				// A tag that reads state could change while the app runs; a phone builds one element for each use.
				const tag =
					tagExpr && cellsOf(tagExpr).size === 0
						? foldConstant(tagExpr, initialOf)?.value
						: undefined;
				const children = scope.module.chunks.get(slot.childChunkId);
				if (typeof tag !== 'string' || tag === '' || !children) {
					refuse(
						'a dynamic element (`<{tag}>`) whose tag is not one element name when the app is built; each use must name one',
						span,
					);
					continue;
				}
				// The element the web renders for this use, laid out as a written one: its attributes at the anchor's path,
				// its children under it.
				const under = (coordinate: {
					readonly kind: string;
					readonly path: ReadonlyArray<number>;
				}) => ({
					...coordinate,
					path: [...item.path, ...coordinate.path],
				});
				const at = { kind: 'child-index' as const, path: item.path };
				const written: SemanticMarkupChunk = {
					...children,
					hosts: [
						{
							hostNodeId: slot.hostNodeId,
							tagName: tag,
							coordinate: at,
							...(span ? { sourceSpan: span } : {}),
						},
						...children.hosts.map((host) => ({
							...host,
							coordinate: under(host.coordinate) as typeof host.coordinate,
						})),
					],
					attributes: [
						...Object.entries(slot.staticAttributes).map(([name, value]) => ({
							coordinate: at,
							name,
							value,
						})),
						...(children.attributes ?? []).map((attribute) => ({
							...attribute,
							coordinate: under(attribute.coordinate) as typeof attribute.coordinate,
						})),
					],
					...(children.texts
						? {
								texts: children.texts.map((text) => ({
									...text,
									coordinate: under(text.coordinate) as typeof text.coordinate,
								})),
							}
						: {}),
					slots: [
						...slot.attributeSlots.map(
							(attribute): SemanticMarkupChunk['slots'][number] =>
								attribute.kind === 'spread'
									? {
											kind: 'spread-attributes',
											coordinate: at,
											residue: attribute.residue,
											excludeNames: attribute.excludeNames ?? [],
											staticIndex: slot.staticIndex,
										}
									: {
											kind: 'attribute',
											name: attribute.name,
											coordinate: at,
											residue: attribute.residue,
											staticIndex: slot.staticIndex,
										},
						),
						...children.slots.map(
							(child) =>
								({
									...child,
									coordinate: under(child.coordinate),
								}) as SemanticMarkupChunk['slots'][number],
						),
					],
				};
				lowerChunk(written, parent, place, {
					...scope,
					tags: new Map([...(scope.tags ?? []), [slot.hostNodeId, tag]]),
				});
				continue;
			}
			if (item.kind === 'host') {
				close();
				const element = scope.tags?.get(item.id) ?? scope.module.tagOf.get(item.id);
				const span = scope.module.hostSpans.get(item.id);
				const around = parent === null ? undefined : nodeById().get(parent);
				const drawnIn =
					element !== undefined &&
					SHAPES.has(element) &&
					around?.kind === 'element' &&
					around.drawing
						? around
						: undefined;
				if (!element || element === '*') refuse(`host ${item.id} has no static tag`, span);
				else if (
					(!nativeElementStyle(element) && element !== 'title' && !drawnIn) ||
					(element === 'select' && hiddenFormValue(item.path))
				) {
					const written = attributesAt(item.path);
					const bound = boundAt(item.path);
					const formValueOnly = element === 'select' && hiddenFormValue(item.path);
					if (
						element === 'script' ||
						element === 'link' ||
						NATIVE_UNSHOWN_ELEMENTS.has(element) ||
						formValueOnly
					)
						consumed.push(item.path);
					if (formValueOnly) {
						const byId = nodeById();
						for (
							let at: string | null | undefined = parent;
							at;
							at = byId.get(at)?.parent
						) {
							const around = byId.get(at);
							if (around?.kind === 'element' && around.element === 'form') {
								refuse(
									`a hidden <select> in the <form> ${around.id}, whose value a native build does not submit yet`,
									span,
								);
								break;
							}
						}
					} else if (element === 'script') {
						const type = written.type?.trim().toLowerCase();
						if (
							bound.includes('type') ||
							type === undefined ||
							!NATIVE_DATA_SCRIPT_TYPES.has(type)
						)
							refuseAs(
								'script',
								`a <script>${type ? ` of type ${type}` : ''} runs code in the browser, and a native app has no browser to run it`,
								span,
							);
					} else if (element === 'link') {
						const rel = written.rel?.trim().toLowerCase().split(/\s+/) ?? [];
						const read =
							!bound.includes('rel') &&
							!bound.includes('href') &&
							rel.includes('stylesheet') &&
							written.href !== undefined &&
							options.linkStylesheet?.(written.href) === true;
						if (!read && (bound.includes('rel') || rel.includes('stylesheet')))
							refuseAs(
								'stylesheet',
								`<link rel="stylesheet"${written.href ? ` href="${written.href}"` : ''}> loads styles while the page runs`,
								span,
							);
					} else if (!NATIVE_UNSHOWN_ELEMENTS.has(element))
						refuseAs(
							'element',
							`the <${element}> element has no native view yet`,
							span,
						);
					if (consumed.includes(item.path)) continue;
				}
				if (element === 'iframe') {
					// A phone shows a page another server answers; the app's own pages are not served to it.
					const src = attributesAt(item.path).src?.trim();
					const at = src !== undefined && URL.canParse(src) ? new URL(src) : undefined;
					if (boundAt(item.path).some((name) => name === 'src' || name === 'srcdoc'))
						refuse('an <iframe> whose `src` follows state', span);
					else if (attributesAt(item.path).srcdoc !== undefined)
						refuse(
							'an <iframe> with `srcdoc`, which a native web view does not show yet',
							span,
						);
					else if (!at || (at.protocol !== 'https:' && at.protocol !== 'http:'))
						refuse(
							`an <iframe> whose \`src\` is ${src === undefined ? 'missing' : `"${src}"`}: a phone shows a fixed http(s) URL on another server, and the app's own pages are not served to it`,
							span,
						);
					else features.add('web');
					consumed.push(item.path);
				}
				const id = scope.prefix + item.id;
				nodeSpans.set(id, span);
				const spreadSlot = chunk.slots.find(
					(slot) =>
						slot.kind === 'spread-attributes' &&
						comparePaths(slot.coordinate.path, item.path) === 0,
				);
				const spread = spreadSlot !== undefined;
				// In a scoped module the spread's slot writes the module's scope class before the class the caller passed.
				const leadingClass =
					spreadSlot?.kind === 'spread-attributes' ? spreadSlot.leadingClass : undefined;
				const restAttributes: Record<string, string> = leadingClass
					? { class: leadingClass }
					: {};
				const restBindings: { attribute: string; value: NativeExpr }[] = [];
				if (spread) {
					for (const [name, value] of scope.rest ?? []) {
						if (name === 'class' && leadingClass) {
							if ('literal' in value) {
								if (typeof value.literal === 'string' && value.literal !== '')
									restAttributes['class'] = `${leadingClass} ${value.literal}`;
							} else {
								delete restAttributes['class'];
								restBindings.push({
									attribute: 'class',
									value: {
										if: value,
										whenTrue: { template: [`${leadingClass} `, value] },
										whenFalse: { literal: leadingClass },
									},
								});
							}
							continue;
						}
						if ('literal' in value) {
							if (value.literal === null || value.literal === false) continue;
							restAttributes[name] =
								value.literal === true ? '' : String(value.literal);
						} else restBindings.push({ attribute: name, value });
					}
				}
				const staticAttributes = Object.fromEntries(
					(chunk.attributes ?? [])
						.filter(
							(attribute) => comparePaths(attribute.coordinate.path, item.path) === 0,
						)
						.map((attribute) => [attribute.name, attribute.value]),
				);
				const attributes: Record<string, string> = {
					...restAttributes,
					...staticAttributes,
					...(scope.module.overlayHosts.has(item.id) ? { [OVERLAY_ATTRIBUTE]: '' } : {}),
				};
				if (
					element === 'dialog' &&
					('open' in attributes ||
						(scope.module.readsByHost.get(item.id) ?? []).some(
							(read) =>
								read.target.kind === 'attribute' && read.target.name === 'open',
						))
				)
					refuse(
						'<dialog open>, which the web shows in the page flow as a non-modal dialog; open it with `showModal()`',
					);
				const handleAttrs = handleAttributes(chunk, item.path);
				const inputType = element === 'input' ? (attributes['type'] ?? '') : undefined;
				const selectedOption = chunk.slots.find(
					(slot) =>
						slot.kind === 'attribute' &&
						slot.selectedOption &&
						comparePaths(slot.coordinate.path, item.path) === 0,
				);
				const chosen =
					selectedOption?.kind === 'attribute' && selectedOption.nativeExpression
						? exprOf(selectedOption.nativeExpression, 'the `selected` property', scope)
						: null;
				// An option inside a <select value> is chosen when the select's value names it, as the server marks it.
				const own: ElementBindings = [
					...bindingsOf(
						item.id,
						scope,
						new Set(handleAttrs.map((attribute) => attribute.name)),
						inputType === undefined ||
							inputType === '' ||
							TEXT_TYPES.has(inputType) ||
							inputType === 'number',
					),
					...(chosen ? [{ property: 'selected' as const, value: chosen }] : []),
				];
				const bindings = [
					...restBindings.filter(
						(binding) =>
							!(binding.attribute in staticAttributes) &&
							!own.some(
								(other) =>
									'attribute' in other && other.attribute === binding.attribute,
							),
					),
					...own,
				];
				if (
					bindings.some(
						(binding) =>
							'attribute' in binding && binding.attribute === OVERLAY_HINT_ATTRIBUTE,
					)
				)
					refuse(
						`\`${OVERLAY_HINT_ATTRIBUTE}\` that follows state; the overlay stack reads it once, when the surface shows, so write it bare`,
					);
				for (const attribute of handleAttrs) {
					if (attribute.name === 'id') continue;
					handleReferences.push({
						node: id,
						attribute: attribute.name,
						keys: attribute.handles.map((handle) => handleKey(handle, scope)),
					});
				}
				for (const binding of scope.module.handleBindingsByHost.get(item.id) ?? []) {
					const handle = binding.nativeHandle;
					let key: string | undefined;
					if (handle?.kind === 'member' && handle.object.kind === 'read') {
						const object = scope.objects.get(handle.object.name);
						const instance =
							object?.kind === 'instance' ? object.instance : object?.instance;
						const field = instance?.fields.get(handle.property);
						if (field?.kind === 'handle') key = field.key;
					} else if (handle?.kind === 'read') {
						const bindingId = scope.module.elementBindings.get(
							`${scope.component}#${handle.name}`,
						);
						if (bindingId) key = `${scope.handlePrefix ?? scope.prefix}${bindingId}`;
					}
					if (key) boundHandles.set(key, [...(boundHandles.get(key) ?? []), id]);
				}
				elementSources.set(id, {
					element: element ?? '*',
					...(item.span ? { span: item.span } : {}),
				});
				const defaultStyle = element
					? defaultStyleOf(element, attributes, bindings)
					: undefined;
				let drawing: NativeDrawing | undefined;
				if (element === 'svg') {
					consumed.push(item.path);
					const inside = items.filter((other) => isPrefix(item.path, other.path));
					const relative = (path: ReadonlyArray<number>) => path.slice(item.path.length);
					const drawn: DrawingElement[] = [];
					const texts: { path: ReadonlyArray<number>; text: string }[] = [];
					for (const other of inside) {
						if (drawnLive.some((path) => isPrefix(path, other.path))) continue;
						// A <path> written in the <svg> whose `d` follows state is drawn while the app runs, as a component's is.
						if (
							other.kind === 'host' &&
							other.path.length === item.path.length + 1 &&
							scope.module.tagOf.get(other.id) === 'path' &&
							boundAt(other.path).includes('d')
						) {
							drawnLive.push(other.path);
							continue;
						}
						if (other.kind === 'host' && drawnLive.length > 0)
							refuseAs(
								'svg',
								'a shape after a component or `{children}` inside an <svg>, which a native drawing would paint under them',
								scope.module.hostSpans.get(other.id) ?? span,
							);
						if (other.kind === 'host') {
							const tag = scope.module.tagOf.get(other.id) ?? '*';
							drawn.push({
								id: other.id,
								tag,
								path: relative(other.path),
								attributes: attributesAt(other.path),
								bound: boundAt(other.path),
							});
							for (const event of scope.module.eventsByHost.get(other.id) ?? []) {
								if (scope.module === rootModule) loweredEvents.add(event.id);
								refuseAs(
									'svg',
									`the ${event.eventName} handler on <${tag}> inside an <svg>: its shapes are drawn, not views`,
									event.handlerSpan,
								);
							}
						} else if (other.kind === 'part' && 'text' in other.part)
							texts.push({ path: relative(other.path), text: other.part.text });
						else if (
							(other.kind === 'child' || other.kind === 'children') &&
							other.path.length === item.path.length + 1
						)
							drawnLive.push(other.path);
						else
							refuseAs(
								'svg',
								`${other.kind === 'part' ? 'a value' : other.kind === 'child' ? 'a component' : `an @${other.kind === 'repeat' ? 'for' : other.kind === 'boundary' ? 'try' : 'if'}`} inside an <svg>, which is drawn once when the app is built`,
								span,
							);
					}
					const result = compileDrawing(attributes, drawn, texts, item.id);
					for (const refusal of result.refusals)
						refuseAs(
							'svg',
							refusal.message,
							scope.module.hostSpans.get(refusal.element) ?? span,
						);
					drawing = result.drawing;
					if (result.title !== undefined && !('aria-label' in attributes))
						attributes['aria-label'] = result.title;
					const viewBox = bindings.findIndex(
						(binding) => 'attribute' in binding && binding.attribute === 'viewBox',
					);
					if (viewBox >= 0)
						bindings[viewBox] = {
							attribute: 'viewBox',
							value: geometryOf('viewBox', bindings[viewBox]!.value, scope.module),
						};
				}
				let shape: NativeShape | undefined;
				if (drawnIn && element) {
					const bound = bindings.flatMap((binding) =>
						'attribute' in binding ? [binding.attribute] : [],
					);
					const result = compileLiveShape(
						drawnIn.attributes ?? {},
						{ id: item.id, tag: element, path: [0], attributes, bound },
						drawnIn.id,
					);
					for (const refusal of result.refusals) refuseAs('svg', refusal.message, span);
					shape = result.shape;
					for (const event of scope.module.eventsByHost.get(item.id) ?? [])
						refuseAs(
							'svg',
							`the ${event.eventName} handler on <${element}> inside an <svg>: its shapes are drawn, not views`,
							event.handlerSpan,
						);
					const d = bindings.findIndex(
						(binding) => 'attribute' in binding && binding.attribute === 'd',
					);
					if (d >= 0)
						bindings[d] = {
							attribute: 'd',
							value: geometryOf('path', bindings[d]!.value, scope.module),
						};
					delete attributes.d;
				}
				// An <input> phones draw: a text or number field, a checkbox or radio button, a hidden, range, submit or file input.
				const drawnType =
					element === 'input' ? attributes['type']?.toLowerCase() : undefined;
				if (
					drawnType !== undefined &&
					drawnType !== '' &&
					!TEXT_TYPES.has(drawnType) &&
					!['number', 'checkbox', 'radio', 'hidden', 'submit', 'range', 'file'].includes(
						drawnType,
					)
				)
					refuse(
						`the <input type="${drawnType}"> ${id}, which no native host draws or checks yet`,
						span,
					);
				// A submit input is the button its `value` labels, as the web draws it.
				const submitInput = element === 'input' && attributes['type'] === 'submit';
				if (submitInput) {
					if (
						bindings.some(
							(binding) => 'attribute' in binding && binding.attribute === 'value',
						)
					)
						refuse(
							`the <input type="submit"> ${id} binds its \`value\`, its label, which a native build reads only as written`,
							span,
						);
					else if (!('value' in attributes))
						refuse(
							`the <input type="submit"> ${id} has no \`value\`: the web labels it with the browser's own word for Submit, in the browser's language`,
							span,
						);
				}
				const { value: label, ...unlabelled } = attributes;
				const live = liveRegionOf(element ?? '*', attributes, bindings);
				const parts = styleParts.get(id);
				if (parts && place.row !== undefined && caseOf.has(id))
					refuse(
						'a `style` inside a @for row that is a template or empty text by a condition; Dragon lays each row out from one template',
					);
				const styleCase = place.row === undefined ? caseOf.get(id) : undefined;
				const styleWhen = styleCase && { case: `case:${id}`, value: styleCase.value };
				if (styleCase && styleWhen)
					styleCases.push({ id: styleWhen.case, value: styleCase.test });
				const style =
					parts && !(place.row !== undefined && caseOf.has(id))
						? parts.map((part) => {
								if (typeof part === 'string') return part;
								const slot = `slot:${id}#${slots.length}`;
								slots.push({
									id: slot,
									value: part.hole,
									...(part.integer ? { integer: true as const } : {}),
									...(styleWhen ? { when: styleWhen } : {}),
									...(place.row !== undefined ? { row: place.row } : {}),
								});
								return { slot };
							})
						: undefined;
				if (style && 'style' in attributes)
					refuse('a `style` that is both fixed and follows state on one element');
				nodes.push({
					kind: 'element',
					id,
					element: submitInput ? 'button' : (element ?? '*'),
					parent,
					...(Object.keys(submitInput ? unlabelled : attributes).length > 0
						? { attributes: submitInput ? unlabelled : attributes }
						: {}),
					...(bindings.length > 0 ? { bindings } : {}),
					...(style ? { style } : {}),
					...(styleWhen ? { styleWhen } : {}),
					...(defaultStyle ? { defaultStyle } : {}),
					...(drawing ? { drawing } : {}),
					...(shape ? { shape } : {}),
					...live,
					...place,
				});
				if (submitInput && label !== undefined) {
					textRuns.set(id, 1);
					nodes.push({
						kind: 'text',
						id: `${id}:text0`,
						parent: id,
						parts: [{ text: label }],
						...place,
					});
				}
				for (const event of scope.module.eventsByHost.get(item.id) ?? []) {
					if (scope.module === rootModule) loweredEvents.add(event.id);
					// A GET form's address is the web's: a phone has none to follow it to.
					if (NOT_ON_PHONES.has(event.eventName) || event.inPlaceSubmit === 'navigate') continue;
					if (
						KEYBOARD_ONLY.has(event.eventName) &&
						!keptForScripts(event.eventName) &&
						(!TEXT_ENTRY.has(element ?? '') ||
							TICKED_TYPES.has(inputType ?? '') ||
							inputType === 'range')
					) {
						keyboardOnly(
							`the ${event.eventName} handler on <${element}> ${id}`,
							event.handlerSpan,
						);
						continue;
					}
					if (MOUSE_ONLY.has(event.eventName)) {
						mouseOnly(
							`the ${event.eventName} handler on <${element}> ${id}`,
							event.handlerSpan,
						);
						continue;
					}
					if (DROP_ONLY.has(event.eventName)) {
						dropOnly(
							`the ${event.eventName} handler on <${element}> ${id}`,
							event.handlerSpan,
						);
						continue;
					}
					const semantic = SEMANTIC_EVENTS[event.eventName];
					if (!semantic) {
						refuse(
							`the ${event.eventName} event has no native meaning yet`,
							event.handlerSpan,
						);
						continue;
					}
					if (semantic === 'close' && element !== 'dialog') {
						refuse(
							`a close handler on <${element}>; the web raises close only on a <dialog>`,
							event.handlerSpan,
						);
						continue;
					}
					if (
						semantic === 'paste' &&
						(!TEXT_ENTRY.has(element ?? '') || TICKED_TYPES.has(inputType ?? ''))
					) {
						const editable =
							'contenteditable' in attributes ||
							bindings.some(
								(binding) =>
									'attribute' in binding &&
									binding.attribute === 'contenteditable',
							);
						// A phone's browser offers Paste only where text can be edited; elsewhere a paste is Cmd+V from a hardware keyboard.
						if (!editable)
							keyboardOnly(
								`the paste handler on <${element}> ${id}`,
								event.handlerSpan,
							);
						else
							refuse(
								`a paste handler on an editable <${element}>; a native build runs one only on a text field`,
								event.handlerSpan,
							);
						continue;
					}
					if (semantic === 'contextmenu')
						androidOnly(
							`the ${event.eventName} handler on <${element}> ${id}`,
							event.handlerSpan,
						);
					if (semantic === 'submit' && element !== 'form') {
						refuse(
							`a submit handler on <${element}>; a native build runs one only on a <form>`,
							event.handlerSpan,
						);
						continue;
					}
					const handler = {
						id: `handler:${scope.prefix}${event.id}`,
						ops: [] as NativeOp[],
					};
					events.push({ host: id, event: semantic, handler: handler.id });
					handlers.push(handler);
					pendingHandlers.push({ handler, event, scope, host: id });
				}
				for (const { behavior, at } of scope.module.behaviorsByHost.get(item.id) ?? []) {
					if (scope.module === rootModule) loweredBehaviors.add(at);
					for (const lowered of attachEvents(behavior, `${scope.prefix}behavior:${at}`)) {
						const handler = { id: `handler:${lowered.id}`, ops: [] as NativeOp[] };
						events.push({ host: id, event: SEMANTIC_EVENTS[lowered.eventName]!, handler: handler.id });
						handlers.push(handler);
						pendingHandlers.push({ handler, event: lowered, scope, host: id });
					}
				}
				// A caller's callback the part spreads here runs after the part's own handler, as the web merges the two.
				for (const carried of spread ? (scope.forwarded ?? []) : []) {
					const event = forwardedEvent(carried, item.id);
					if (NOT_ON_PHONES.has(event.eventName)) continue;
					if (
						KEYBOARD_ONLY.has(event.eventName) &&
						!keptForScripts(event.eventName) &&
						(!TEXT_ENTRY.has(element ?? '') || TICKED_TYPES.has(inputType ?? ''))
					) {
						keyboardOnly(
							`the ${event.eventName} handler on <${element}> ${id}`,
							event.handlerSpan,
						);
						continue;
					}
					const semantic = SEMANTIC_EVENTS[event.eventName];
					if (!semantic || (semantic === 'submit' && element !== 'form')) {
						refuse(
							`the \`${carried.prop.name}\` callback spread onto <${element}> ${id}, which has no native meaning there yet`,
							event.handlerSpan,
						);
						continue;
					}
					const own = events.find(
						(entry) => entry.host === id && entry.event === semantic,
					);
					const handler = own
						? handlers.find((entry) => entry.id === own.handler)!
						: { id: `handler:${event.id}@${id}`, ops: [] as NativeOp[] };
					if (!own) {
						events.push({ host: id, event: semantic, handler: handler.id });
						handlers.push(handler);
					}
					pendingHandlers.push({
						handler,
						event,
						scope: carried.scope,
						host: id,
						after: true,
					});
				}
				continue;
			}
			if (item.kind === 'children') {
				close();
				const children = scope.props.get('children');
				if (children?.kind !== 'children') continue;
				if (parent === null) {
					refuse('`{children}` at the top of a component');
					continue;
				}
				// Children projected into more than one @if arm are a copy in each, as the web renders them in whichever arm shows.
				const projection = `${children.scope.prefix}\0${children.chunk.id}`;
				const copy = projections.get(projection) ?? 0;
				projections.set(projection, copy + 1);
				lowerChunk(children.chunk, parent, place, {
					...children.scope,
					...(copy > 0
						? {
								prefix: `${children.scope.prefix}copy-${copy}/`,
								handlePrefix: children.scope.handlePrefix ?? children.scope.prefix,
							}
						: {}),
					shared: scope.shared,
				});
				continue;
			}
			if (item.kind === 'child') {
				close();
				const edge = scope.module.edgesById.get(item.edge);
				if (!edge) {
					refuse(`the component call ${item.edge}`);
					continue;
				}
				if (isPlatformSheet(edge)) {
					lowerSheet(edge, item.projection, parent, place, scope);
					continue;
				}
				const deviceElement = DEVICE_ELEMENTS.find(
					(candidate) =>
						edge.importSource === candidate.module &&
						edge.importedName === candidate.export &&
						edge.importedMemberPath?.length === 1 &&
						edge.importedMemberPath[0] === candidate.member,
				);
				if (deviceElement) {
					const el = edge.props.find((prop) => prop.name === 'el');
					const named = el && 'nativeExpression' in el ? el.nativeExpression : undefined;
					const object =
						named?.kind === 'read' ? scope.deviceObjects.get(named.name) : undefined;
					if (
						!object ||
						object.device !== deviceElement.device ||
						edge.props.some(
							(prop) =>
								prop.name !== 'el' &&
								(prop.name !== 'class' || prop.kind === 'callback' || prop.kind === 'spread'),
						)
					) {
						refuse(
							`<${edge.childComponentName}> needs el={…} naming a ${deviceElement.device} the component made, and takes no other props but class`,
						);
						continue;
					}
					// The part's own box takes `class`, as on the web: styles size and paint the box the platform's view fills.
					const deviceClass = edge.props.find((prop) => prop.name === 'class');
					const classValue = deviceClass ? linkAttribute(deviceClass, edge, scope) : undefined;
					if (deviceClass && !classValue) continue;
					nodes.push({
						kind: 'element',
						id: scope.prefix + edge.id,
						element: deviceElement.element,
						object: object.id,
						parent,
						...(classValue && 'literal' in classValue
							? typeof classValue.literal === 'string'
								? { attributes: { class: classValue.literal } }
								: {}
							: classValue
								? { bindings: [{ attribute: 'class', value: classValue }] }
								: {}),
						...place,
					});
					continue;
				}
				if (isRouterLink(scope, edge.childComponentName)) {
					const href = edge.props.find((prop) => prop.name === 'href');
					const params = edge.props.find((prop) => prop.name === 'params');
					const replace = edge.props.find((prop) => prop.name === 'replace');
					const projection = item.projection
						? scope.module.chunks.get(item.projection)
						: undefined;
					const paramValues = params ? linkParams(params, scope) : {};
					if (!paramValues) {
						refuse('a <Link> whose params are not strings this build can compute');
						continue;
					}
					if (
						replace &&
						(replace.kind !== 'serializable' || typeof replace.value !== 'boolean')
					) {
						refuse('a <Link> whose `replace` is not fixed at build time');
						continue;
					}
					if (item.projection && !projection) {
						refuse('children passed to a <Link> that have no markup');
						continue;
					}
					const hrefValue = href ? linkAttribute(href, edge, scope) : null;
					if (!hrefValue) {
						if (!href) refuse('a <Link> with no href');
						continue;
					}
					const id = scope.prefix + edge.id;
					const attributes: Record<string, string> = {};
					const bindings: { attribute: string; value: NativeExpr }[] = [];
					let ownAttributes = true;
					for (const prop of edge.props) {
						if (['href', 'params', 'replace', 'children'].includes(prop.name)) continue;
						if (prop.kind === 'callback' || prop.kind === 'spread') {
							refuse(
								`the \`${prop.name}\` prop of a <Link>`,
								prop.sourceSpan ?? edge.sourceSpan,
							);
							ownAttributes = false;
							continue;
						}
						const value = linkAttribute(prop, edge, scope);
						if (!value) {
							ownAttributes = false;
							continue;
						}
						if (!('literal' in value)) bindings.push({ attribute: prop.name, value });
						else if (value.literal !== null && value.literal !== false)
							attributes[prop.name] =
								value.literal === true ? '' : String(value.literal);
					}
					if (!ownAttributes) continue;
					const fixedLiteral =
						'literal' in hrefValue && typeof hrefValue.literal === 'string'
							? hrefValue.literal
							: undefined;
					const fixed = fixedLiteral === undefined ? undefined : splitHref(fixedLiteral);
					const fixedHref = fixed?.path;
					// A route pattern names its route; any other href is a path the router matches as it matches a URL.
					const matched =
						fixedHref === undefined
							? undefined
							: options.routes?.some((known) => known.pattern === fixedHref)
								? undefined
								: options.resolvePath?.(fixedHref);
					const route =
						fixedHref === undefined
							? params
								? (refuse(
										'a <Link> with params whose href is not a route pattern fixed at build time',
										href?.sourceSpan ?? edge.sourceSpan,
									),
									null)
								: pathRoute(hrefValue, href?.sourceSpan ?? edge.sourceSpan)
							: matched
								? linkRoute(matched.pattern, matched.params, edge.sourceSpan)
								: options.notFound &&
									  inApp(fixedHref) &&
									  !options.routes?.some((known) => known.pattern === fixedHref)
									? linkRoute(options.notFound, {}, edge.sourceSpan)
									: linkRoute(fixedHref, paramValues, edge.sourceSpan);
					if (!route) continue;
					// The anchor's attributes as the router renders them, so styles see a link (`:any-link`) as the web does.
					if (fixedHref === undefined)
						bindings.push({ attribute: 'href', value: hrefValue });
					else attributes['href'] = fixedLiteral!;
					nodes.push({
						kind: 'element',
						id,
						element: 'a',
						parent,
						attributes,
						...(bindings.length > 0 ? { bindings } : {}),
						...place,
					});
					if (projection) lowerChunk(projection, id, place, scope);
					if (route === NO_ROUTE) continue;
					const handler = `handler:${id}`;
					events.push({ host: id, event: 'activate', handler });
					handlers.push({
						id: handler,
						ops: [
							{
								op: 'navigate',
								...route,
								...(fixed?.search ? { search: fixed.search } : {}),
								...(replace?.kind === 'serializable' && replace.value === true
									? { replace: true as const }
									: {}),
							},
						],
					});
					continue;
				}
				const target = componentAt(scope.module, edge.childComponentName);
				const template = target?.module.chunks.get(`template:${target.component}`);
				if (!target || !template) {
					refuse(`<${edge.childComponentName}>, a component from another module`);
					continue;
				}
				const projected = item.projection
					? scope.module.chunks.get(item.projection)
					: undefined;
				// Children a component never renders are dropped, as on the web, so they count as handled.
				if (item.projection && scope.module === rootModule) lowered.add(item.projection);
				if (item.projection && !projected) {
					refuse(`children passed to <${edge.childComponentName}> that have no markup`);
					continue;
				}
				const props = new Map<string, Prop>(
					projected ? [['children', { kind: 'children', chunk: projected, scope }]] : [],
				);
				const declared = new Set(
					target.module.propNames.get(target.component)?.values() ?? [],
				);
				const rest: [string, NativeExpr][] = [];
				const forwarded: Forwarded[] = [];
				const ownRest = scope.module.componentFacts.get(scope.component)?.native?.restProp;
				for (const prop of edge.props) {
					let value: Prop | undefined;
					let fromGraph: NativeExpr | null = null;
					if (
						prop.kind === 'spread' &&
						ownRest !== undefined &&
						prop.source === ownRest
					) {
						// `{...rest}` passed on to a part: the props this instance was given and does not declare.
						for (const [name, expr] of scope.rest ?? [])
							if (declared.has(name)) props.set(name, { kind: 'value', expr });
							else rest.push([name, expr]);
						for (const carried of scope.forwarded ?? [])
							if (!declared.has(carried.prop.name)) forwarded.push(carried);
							else
								props.set(carried.prop.name, {
									kind: 'callback',
									statements: carried.prop.nativeStatements,
									parameters:
										carried.prop.nativeParameters ??
										carried.prop.parameters ??
										[],
									scope: carried.scope,
									...(carried.prop.sourceSpan
										? { span: carried.prop.sourceSpan }
										: {}),
								});
						continue;
					}
					if (prop.kind === 'callback') {
						value = {
							kind: 'callback',
							statements: prop.nativeStatements,
							parameters: prop.nativeParameters ?? prop.parameters ?? [],
							scope,
							...(prop.sourceSpan ? { span: prop.sourceSpan } : {}),
						};
					} else if (prop.kind === 'serializable' && isNativeValue(prop.value)) {
						const expr = expressionOfValue(prop.value);
						if (!expr) {
							refuse(
								`the \`${prop.name}\` prop of <${edge.childComponentName}> is not JSON`,
								prop.sourceSpan ?? edge.sourceSpan,
							);
							continue;
						}
						value = { kind: 'value', expr };
					} else if (prop.kind === 'opaque' && prop.rowRead && !prop.rowRead.index) {
						const repeatId = `${scope.prefix}${prop.rowRead.repeatId}`;
						if (![...scope.items.values()].includes(repeatId)) {
							refuse(
								`the \`${prop.name}\` prop of <${edge.childComponentName}> reads a row this build does not render`,
							);
							continue;
						}
						value = {
							kind: 'value',
							expr: prop.rowRead.path.reduce<NativeExpr>(
								(object, property) => ({ member: object, property }),
								{ item: repeatId },
							),
						};
					} else if (
						prop.kind === 'graph-reference' &&
						scope.cells.byBinding.has(prop.graphNodeId) &&
						prop.path.length === 0
					) {
						value = {
							kind: 'value',
							expr: { cell: scope.cells.byBinding.get(prop.graphNodeId)! },
						};
					} else if (
						prop.kind === 'graph-reference' &&
						prop.graphBindingKind === 'prop' &&
						prop.path.length === 1
					) {
						// A prop this part was given, passed on; one it was not given stays unset, so the child's default applies.
						const given = propOf(prop.path[0]!, scope);
						if (!given) {
							if (!isPropName(prop.path[0]!, scope))
								refuse(
									`the \`${prop.name}\` prop of <${edge.childComponentName}>`,
									prop.sourceSpan ?? edge.sourceSpan,
								);
							continue;
						}
						if (given.kind === 'children') {
							refuse(
								`the \`${prop.name}\` prop of <${edge.childComponentName}>, which passes on children`,
								prop.sourceSpan ?? edge.sourceSpan,
							);
							continue;
						}
						value = given;
					} else if (
						prop.kind === 'graph-reference' &&
						(fromGraph = graphValue(prop, scope))
					) {
						value = { kind: 'value', expr: fromGraph };
					} else if (
						(prop.kind === 'opaque' || prop.kind === 'graph-reference') &&
						prop.nativeExpression
					) {
						// A value the page renders the child with: lowered where it is written, else a call into the script.
						const expr = renderValue(
							prop.nativeExpression,
							() => readScript(scope.module, prop.sourceSpan),
							`the \`${prop.name}\` prop of <${edge.childComponentName}>`,
							{
								...scope,
								...((prop.sourceSpan ?? edge.sourceSpan)
									? { span: prop.sourceSpan ?? edge.sourceSpan }
									: {}),
								...(prop.kind === 'graph-reference' ? { live: true } : {}),
							},
						);
						if (!expr) continue;
						value = { kind: 'value', expr };
					} else {
						refuse(
							`the \`${prop.name}\` prop of <${edge.childComponentName}>`,
							prop.sourceSpan ?? edge.sourceSpan,
						);
						continue;
					}
					if (declared.has(prop.name)) props.set(prop.name, value);
					else if (value.kind === 'value') rest.push([prop.name, value.expr]);
					else if (
						value.kind === 'callback' &&
						prop.kind === 'callback' &&
						isEventAttribute(prop.name)
					)
						forwarded.push({ prop, edge: `${scope.prefix}${edge.id}`, scope });
					else
						refuse(
							`the \`${prop.name}\` callback of <${edge.childComponentName}>, which it only spreads onto an element`,
						);
				}
				const childPrefix = `${scope.prefix}${edge.id}/`;
				if (place.arm && !place.row) armedPrefixes.set(childPrefix, place.arm);
				const childObjects = instanceObjects(target.module, target.component, childPrefix);
				const first = nodes.length;
				const cellsBefore = cells.length;
				const childScope = enterComponent(
					target.module,
					target.component,
					childPrefix,
					props,
					scope.shared,
					target.module === rootModule,
					place.row,
				);
				lowerChunk(template, parent, place, {
					...childScope,
					...(rest.length > 0 ? { rest } : {}),
					...(forwarded.length > 0 ? { forwarded } : {}),
					deviceObjects: childObjects.byName,
					...(scope.catches ? { catches: scope.catches } : {}),
				});
				childObjects.own(first);
				// The web builds a part in a row again when a value the row passes it changes; its state then starts over.
				const passed = [
					...[...props.values()].flatMap((prop) =>
						prop.kind === 'value' ? [prop.expr] : [],
					),
					...rest.map(([, expr]) => expr),
				].filter(readsItem);
				if (place.row && passed.length > 0)
					for (let index = cellsBefore; index < cells.length; index++) {
						const cell = cells[index]!;
						if (cell.row)
							cells[index] = {
								...cell,
								rebuiltBy: [...(cell.rebuiltBy ?? []), ...passed],
							};
					}
				continue;
			}
			if (item.kind === 'repeat') {
				close();
				const repeat = scope.module.repeatsById.get(item.id);
				const rowChunk = scope.module.chunks.get(item.row);
				const list = repeat?.collectionExpression
					? renderValue(
							repeat.collectionExpression,
							() =>
								listScript(
									scope.module,
									repeat.rowHostNodeId,
									repeat.collectionSpan,
								),
							'the @for list',
							{
								...scope,
								live: repeat.collectionGraphNodeId !== undefined,
							},
						)
					: repeat?.collectionGraphNodeId !== undefined &&
						  scope.cells.byBinding.has(repeat.collectionGraphNodeId) &&
						  (repeat.collectionPath?.length ?? 0) === 0
						? { cell: scope.cells.byBinding.get(repeat.collectionGraphNodeId)! }
						: null;
				if (!repeat || !rowChunk || !list) {
					if (!repeat?.collectionExpression)
						refuse(
							'a @for over something other than a state list keyed by a path of its item',
						);
					continue;
				}
				const repeatId = scope.prefix + item.id;
				const itemValues = itemValuesOf(list);
				nodes.push({
					kind: 'repeat',
					id: repeatId,
					parent,
					list,
					key: repeat.indexKey ? [] : repeat.keyPath,
					...(repeat.indexKey ? { byIndex: true as const } : {}),
					...(repeat.keyParts ? { keyParts: repeat.keyParts } : {}),
					...(itemValues ? { itemValues } : {}),
					...place,
				});
				const itemAt = (path: ReadonlyArray<string>) =>
					path.reduce<NativeExpr>((object, property) => ({ member: object, property }), {
						item: repeatId,
					});
				// No expression reads a row's key when it is the row's index: such rows, and rows inside them, have none here.
				const outerKey = place.row ? rowKeys.get(place.row) : [];
				if (!repeat.indexKey && outerKey)
					rowKeys.set(repeatId, [
						...(place.row ? [...outerKey, '@'] : []),
						repeat.keyParts
							? {
									template: repeat.keyParts.map((part) =>
										typeof part === 'string' ? part : itemAt(part),
									),
								}
							: itemAt(repeat.keyPath),
					]);
				lowerChunk(
					rowChunk,
					parent,
					{ row: repeatId },
					{
						...scope,
						items: new Map([...scope.items, [repeat.itemName, repeatId]]),
						...(repeat.indexName
							? {
									indexes: new Map([
										...(scope.indexes ?? []),
										[repeat.indexName, repeatId],
									]),
								}
							: {}),
					},
				);
				if (item.empty) {
					const emptyChunk = scope.module.chunks.get(item.empty);
					if (!emptyChunk) {
						refuse(`the @empty block of ${item.id} has no markup`);
						continue;
					}
					// `@empty` is a branch whose one arm shows while the list has no rows.
					const branchId = `${repeatId}:empty`;
					nodes.push({
						kind: 'branch',
						id: branchId,
						parent,
						test: {
							binary: '===',
							left: { member: list, property: 'length' },
							right: { literal: 0 },
						},
						arms: 1,
						...place,
					});
					lowerChunk(emptyChunk, parent, { arm: { branch: branchId, index: 0 } }, scope);
				}
				continue;
			}
			if (item.kind === 'boundary') {
				close();
				const boundary = scope.module.boundaries.get(item.id);

				const branchId = scope.prefix + item.id;
				const at = nodes.length;
				const tasks = new Set<string>();
				const catchCell = `${branchId}:catch`;
				// Made the first time a handler needs it; a lowering that is rolled back takes it away again.
				const catches: HandlerCatch = {
					cell: () => {
						if (!cellIndex.has(catchCell))
							addCell({
								id: catchCell,
								name: boundary?.errorName ?? 'error',
								initial: null,
							});
						return catchCell;
					},
					used: () => cellIndex.has(catchCell),
				};
				(['try', 'pending', 'catch'] as const).forEach((arm, index) => {
					const armId = item.arms[arm];
					// No @pending shows nothing while the value is on its way.
					if (armId === undefined) return;
					const deferredBefore = pendingHandlers.length;
					const chunk = scope.module.chunks.get(armId);
					if (!chunk) return refuse(`the @${arm} arm of ${item.id} has no markup`);
					lowerChunk(
						chunk,
						parent,
						{
							...(place.row ? { row: place.row } : {}),
							arm: { branch: branchId, index },
						},
						{
							...scope,
							...(arm === 'try' ? { catches } : {}),
							boundary: {
								id: item.id,
								tasks,
								arm,
								catches,
								...(boundary?.errorName ? { errorName: boundary.errorName } : {}),
							},
						},
					);
					// The @catch arm reads whether a handler in the @try arm writes its error, so those handlers lower now.
					if (arm === 'try')
						for (const { handler, event, scope: at, host } of pendingHandlers.splice(
							deferredBefore,
						))
							handler.ops = handlerOps(event, at, handler.id, {
								target: host,
								currentTarget: host,
							});
				});
				const caught = catches.used();
				if (tasks.size > 1) {
					refuse(`a @try that waits on ${tasks.size} async values; one is supported`);
					continue;
				}
				const [task] = tasks;
				// A refresh of a script's async value that fails keeps the value and opens @catch after it, as the web does.
				const refreshes =
					task !== undefined &&
					cellIndex.has(task) &&
					cells[cellIndex.get(task)!]?.async !== undefined;
				const state = (value: string): NativeExpr =>
					task === undefined
						? { literal: value === 'value' }
						: {
								binary: '===',
								left: { member: { cell: task }, property: 'state' },
								right: { literal: value },
							};
				nodes.splice(at, 0, {
					kind: 'branch',
					id: branchId,
					parent,
					tests: [state('value'), state('pending'), null],
					arms: 3,
					...place,
				});
				// A script's async value runs while a @try that reads it is shown.
				if (refreshes) {
					const index = cellIndex.get(task)!;
					const cell = cells[index]!;
					cells[index] = {
						...cell,
						async: {
							...cell.async!,
							boundaries: [...cell.async!.boundaries, branchId],
						},
					};
				}
				// A handler that rejects keeps the shown content and opens @catch after it, as the web's spec says (a failed
				// value on the first load still shows only @catch).
				if ((caught || refreshes) && item.arms.catch !== undefined) {
					const caughtId = `${branchId}:caught`;
					const handlerFailed: NativeExpr = {
						binary: '!==',
						left: { cell: catchCell },
						right: { literal: null },
					};
					const failedRefresh: NativeExpr | undefined = refreshes
						? {
								logical: '&&',
								left: state('value'),
								right: {
									binary: '!==',
									left: { member: { cell: task }, property: 'error' },
									right: { literal: null },
								},
							}
						: undefined;
					const shownAfter: NativeExpr = !caught
						? failedRefresh!
						: failedRefresh
							? { logical: '||', left: handlerFailed, right: failedRefresh }
							: handlerFailed;
					nodes.push({
						kind: 'branch',
						id: caughtId,
						parent,
						test:
							task === undefined || !caught
								? shownAfter
								: {
										logical: '&&',
										left: shownAfter,
										right: { unary: '!', value: state('error') },
									},
						arms: 1,
						...place,
					});
					lowerChunk(
						scope.module.chunks.get(item.arms.catch)!,
						parent,
						{
							...(place.row ? { row: place.row } : {}),
							arm: { branch: caughtId, index: 0 },
						},
						{
							...scope,
							prefix: `${scope.prefix}${caughtId}/`,
							boundary: {
								id: item.id,
								tasks: new Set(refreshes ? [task] : []),
								arm: 'catch',
								catches,
								...(boundary?.errorName ? { errorName: boundary.errorName } : {}),
							},
						},
					);
				}
				continue;
			}
			if (item.kind === 'branch') {
				close();
				const site = scope.module.branchSites.get(item.id);
				if (!site) {
					refuse(`the branch ${item.id}`);
					continue;
				}
				const plain = site.kind === 'if' && site.armIndexSource === undefined;
				const testScope: Scope = {
					...scope,
					live: site.testComputedGraphNodeId !== undefined,
				};
				const test = plain
					? testOf(site.testExpression, 'the @if test', testScope)
					: undefined;
				const recorded = site.armTestExpressions?.map((expression) =>
					expression === null
						? null
						: testOf(expression, `the @${site.kind} test`, testScope),
				);
				// A chain with no @else still has an empty last arm; showing it when nothing matches shows nothing.
				const tests =
					plain || !recorded
						? undefined
						: recorded.length === item.arms.length - 1 && !recorded.includes(null)
							? [...recorded, null]
							: recorded;
				if (plain ? !test : !tests || tests.length !== item.arms.length) {
					if (!plain && !tests)
						refuse(`a @${site.kind} whose arm tests the compiler did not record`);
					if (tests && tests.length !== item.arms.length)
						refuse(`a @${site.kind} with an empty arm`);
					continue;
				}
				const branchId = scope.prefix + item.id;
				nodes.push({
					kind: 'branch',
					id: branchId,
					parent,
					...(test ? { test } : { tests: tests! as (NativeExpr | null)[] }),
					arms: item.arms.length,
					...place,
				});
				item.arms.forEach((armId, index) => {
					const armChunk = scope.module.chunks.get(armId);
					if (armChunk)
						lowerChunk(
							armChunk,
							parent,
							{
								...(place.row ? { row: place.row } : {}),
								arm: { branch: branchId, index },
							},
							scope,
						);
					else refuse(`arm ${armId} has no markup`);
				});
				continue;
			}
			const adjacent =
				open !== null &&
				open.parent === parent &&
				open.last.length === item.path.length &&
				item.path[item.path.length - 1] === open.last[open.last.length - 1]! + 1;
			if (!adjacent) close();
			if (open === null) open = { parent, parts: [], last: item.path };
			open.parts.push(item.part);
			open.last = item.path;
		}
		close();
	};
	/** `<native.sheet>`: a sheet node whose content is the markup between its tags, in the caller's scope. */
	function lowerSheet(
		edge: SemanticComponentEdge,
		projection: string | undefined,
		parent: string | null,
		place: NativePlace,
		scope: Scope,
	) {
		const what = `<${PLATFORM_PIECES_NAMESPACE}.sheet>`;
		if (place.row) {
			refuse(`a ${what} inside a @for row`, edge.sourceSpan);
			return;
		}
		const props = new Map(edge.props.map((prop) => [prop.name, prop]));
		const NOT_FIXED = Symbol('not fixed');
		const fixed = (name: string): unknown => {
			const prop = props.get(name);
			if (!prop) return undefined;
			if (prop.kind === 'serializable') return prop.value;
			if (prop.kind === 'opaque' && prop.buildTimeValue) return prop.buildTimeValue.value;
			refuse(
				`the \`${name}\` prop of ${what}, which must be fixed at build time`,
				prop.sourceSpan,
			);
			return NOT_FIXED;
		};
		const flag = (name: string): boolean | null => {
			const value = fixed(name) ?? true;
			if (typeof value === 'boolean') return value;
			if (value !== NOT_FIXED)
				refuse(
					`the \`${name}\` prop of ${what}, which must be true or false`,
					props.get(name)?.sourceSpan,
				);
			return null;
		};
		for (const prop of edge.props)
			if (
				!['open', 'onChange', 'snapPoints', 'dismissible', 'modal', 'children'].includes(
					prop.name,
				)
			)
				refuse(
					`the \`${prop.name}\` prop of ${what}, which it does not take`,
					prop.sourceSpan,
				);
		const openProp = props.get('open');
		const open: NativeExpr | null =
			openProp === undefined
				? { literal: false }
				: openProp.kind === 'graph-reference'
					? scope.cells.byBinding.has(openProp.graphNodeId) && openProp.path.length === 0
						? { cell: scope.cells.byBinding.get(openProp.graphNodeId)! }
						: refuse(
								`the \`open\` prop of ${what} reads something other than this component's state`,
								openProp.sourceSpan,
							)
					: openProp.kind === 'serializable' && typeof openProp.value === 'boolean'
						? { literal: openProp.value }
						: refuse(
								`the \`open\` prop of ${what}, which must be state or true or false`,
								openProp.sourceSpan,
							);
		const points = fixed('snapPoints') ?? [1];
		const portableHeights =
			Array.isArray(points) &&
			points.length >= 1 &&
			points.length <= 2 &&
			points.every((point) => typeof point === 'number' && point > 0 && point <= 1) &&
			(points.length === 1 || Math.max(...(points as number[])) === 1) &&
			new Set(points).size === points.length;
		if (points !== NOT_FIXED && !portableHeights)
			refuse(
				`\`snapPoints\` of ${what}: one fraction of the screen's height, or two with the larger 1 (Android's sheet has one height between collapsed and full)`,
				props.get('snapPoints')?.sourceSpan,
			);
		const snapPoints = portableHeights ? [...(points as number[])].sort((a, b) => a - b) : null;
		const dismissible = flag('dismissible');
		const modal = flag('modal');
		if (modal === false)
			refuse(
				`a ${what} with \`modal={false}\`: Android's non-modal sheet sits in the page's own layout, which hosts do not build yet`,
				props.get('modal')?.sourceSpan,
			);
		const onChange = props.get('onChange');
		if (dismissible === true && !onChange)
			refuse(
				`a dismissible ${what} without \`onChange\`: the platform closes it, and the page's state must hear it`,
				edge.sourceSpan,
			);
		if (onChange && onChange.kind !== 'callback')
			refuse(
				`the \`onChange\` prop of ${what}, which must be a function written where it is passed`,
				onChange.sourceSpan,
			);
		const projected = projection ? scope.module.chunks.get(projection) : undefined;
		if (projection && !projected)
			refuse(`children passed to ${what} that have no markup`, edge.sourceSpan);
		const id = `sheet:${scope.prefix}${edge.id}`;
		if (open && snapPoints && dismissible !== null && modal !== null)
			nodes.push({
				kind: 'sheet',
				id,
				parent,
				open,
				snapPoints,
				dismissible,
				modal,
				...place,
			});
		if (projected) lowerChunk(projected, id, place, scope);
		if (onChange?.kind === 'callback' && dismissible === true) {
			if (!onChange.nativeStatements) {
				refuse(
					`the \`onChange\` of ${what} is defined elsewhere (a named or factory function)`,
					onChange.sourceSpan,
				);
				return;
			}
			const [parameter] = onChange.nativeParameters ?? onChange.parameters ?? [];
			const handler = `handler:${id}`;
			events.push({ host: id, event: 'dismiss', handler });
			continuations = { base: handler, next: 0 };
			snapshots = { handler, count: 0 };
			handlers.push({
				id: handler,
				ops: lowerStatements(
					onChange.nativeStatements,
					parameter === undefined
						? scope
						: {
								...scope,
								args: new Map([...scope.args, [parameter, { literal: false }]]),
							},
					`the \`onChange\` of ${what}`,
					onChange.sourceSpan,
					0,
				).ops,
			});
		}
	}

	/**
	 * A handler's ops: data where it lowers, else one `script` op running its own JavaScript. With `scriptHandlers: 'all'`,
	 * JavaScript wherever a script can run it.
	 */
	function handlerOps(
		event: SemanticEvent,
		scope: Scope,
		handler: string,
		pressed?: NonNullable<Scope['pressed']>,
	): NativeOp[] {
		if (event.eventName === ATTACH_EVENT || event.eventName === DETACH_EVENT)
			return behaviorOps(event, scope, handler, pressed);
		if (scriptMode === 'never' || !event.handlerSpan || !scriptFacts(scope.module))
			return dataHandlerOps(event, scope, handler, pressed);
		// A submit or change handler stays data where it can, with the app helpers it calls running as JavaScript.
		const helped = () => {
			handlerCallsScript = true;
			try {
				return dataHandlerOps(event, scope, handler, pressed);
			} finally {
				handlerCallsScript = false;
			}
		};
		// Off a text field only a script raises keydown, and nothing it does is cancelled, so JavaScript may run it.
		const hostElement = pressed && nodeById().get(pressed.currentTarget);
		const raisedKeydown =
			event.eventName === 'keydown' &&
			hostElement?.kind === 'element' &&
			!TEXT_ENTRY.has(hostElement.element);
		// A file input's change reads the chosen files, which only its JavaScript holds.
		const filesChosen =
			event.eventName === 'change' &&
			pressed !== undefined &&
			isFileInput(pressed.currentTarget);
		if (
			DATA_ONLY_EVENTS.has(event.eventName) &&
			!raisedKeydown &&
			!filesChosen &&
			!(event.eventName === 'change' && pressed && isSelect(pressed.currentTarget))
		)
			return helped();
		const submitting = event.eventName === 'submit';
		// The web sends a form whose submit handler does not cancel it at once; only the analyzer's sync policy says it always does.
		const form =
			submitting && pressed && preventsAlways(event.syncPolicy)
				? pressed.currentTarget
				: undefined;
		if (submitting && form === undefined) {
			const data = attempt(helped);
			if (data.failed)
				refuseScript(
					'the submit handler runs as JavaScript only when it calls `event.preventDefault()` first, outside any branch, as the web then never sends the form',
					event.handlerSpan,
				);
			return data.value;
		}
		const ran = (op: NativeOp): NativeOp[] => {
			if (form === undefined) return [op];
			scriptSubmits.add(form);
			return [PREVENT, op];
		};
		const lowered = () =>
			submitting ? helped() : dataHandlerOps(event, scope, handler, pressed);
		if (scriptMode === 'all' || filesChosen) {
			// The engine has no fields and no press count, sees an unset cell as null, and keeps its own module sets: such a
			// handler stays data.
			const first = attempt(lowered);
			// A submit that data spells stays data: its timers are the host's, which an engine's cannot stand in for.
			if (
				!first.failed &&
				(submitting ||
					mentionsDataOnly(first.value) ||
					readsUndefinedFirst(first.value) ||
					mentionsSetCell(first.value))
			)
				return first.value;
			first.rollBack();
			const scripted = attempt(() => scriptOp(event, scope, form));
			if (scripted.value && !scripted.failed) return ran(scripted.value);
			scripted.rollBack();
			const data = attempt(lowered);
			if (!data.failed) return data.value;
			data.rollBack();
			return mixedHandlerOps(event, scope, handler, pressed);
		}
		const data = attempt(lowered);
		if (!data.failed) return data.value;
		data.rollBack();
		const scripted = attempt(() => scriptOp(event, scope, form));
		if (scripted.value && !scripted.failed) return ran(scripted.value);
		scripted.rollBack();
		// A handler whose JavaScript cannot reach what it reads (a family's shared state) stays data, and only the
		// helpers it calls for their effects that data cannot spell run as JavaScript, their elements as proxies.
		const mixed = attempt(() => mixedHandlerOps(event, scope, handler, pressed));
		if (!mixed.failed) return mixed.value;
		mixed.rollBack();
		// When the script cannot run it either, what stops the script names what a phone lacks: those refusals stay.
		const again = scriptOp(event, scope, form);
		// A refused script still cancels its submit, so the form is not refused a second time for that.
		return again ? ran(again) : form === undefined ? [] : [PREVENT];
	}
	/** Each `attach` behavior that runs as the page's script, by its event id: its cleanup runs there too. */
	const scriptedAttach = new Map<string, Extract<NativeOp, { op: 'script' }>>();
	/** The cleanup handlers of `attach` behaviors that ran as data and returned no cleanup: they are dropped. */
	const unwrittenCleanups = new Set<string>();
	/**
	 * An `attach` behavior's ops, or its cleanup's. `attach` stays data where it lowers, else runs as the page's script with
	 * its element as the argument, as the web calls it; its cleanup then runs the function that run returned, from the
	 * script, in the event that removes the element.
	 */
	function behaviorOps(
		event: SemanticEvent,
		scope: Scope,
		handler: string,
		pressed?: NonNullable<Scope['pressed']>,
	): NativeOp[] {
		if (event.eventName === DETACH_EVENT) {
			const attached = scriptedAttach.get(event.id.slice(0, -'/cleanup'.length));
			if (attached) return [{ ...attached, type: DETACH_EVENT }];
			if (cleanupsUnwritten.has(event.id)) {
				unwrittenCleanups.add(handler);
				return [];
			}
			return dataHandlerOps(event, scope, handler, pressed);
		}
		if (scriptMode === 'never' || !event.handlerSpan || !scriptFacts(scope.module) || !pressed)
			return dataHandlerOps(event, scope, handler, pressed);
		const data = attempt(() => dataHandlerOps(event, scope, handler, pressed));
		if (!data.failed) return data.value;
		data.rollBack();
		const element = { [NATIVE_SCRIPT_ATTACHED_ELEMENT]: { elements: { literal: pressed.currentTarget } } };
		const scripted = attempt(() => scriptOp(event, scope));
		if (scripted.value && !scripted.failed && scripted.value.op === 'script') {
			// A dispatch entry names no list row, so the cleanups of a row's elements would share one key.
			if (nodeById().get(pressed.currentTarget)?.row !== undefined) {
				scripted.rollBack();
				refuse(
					`the attach behavior needs JavaScript, which a phone runs for an attach only outside a list row so far`,
					event.handlerSpan,
				);
				return [];
			}
			const op = { ...scripted.value, bindings: { ...scripted.value.bindings, ...element } };
			scriptedAttach.set(event.id, op);
			return [op];
		}
		scripted.rollBack();
		// When the script cannot run it either, what stops the script names what a phone lacks: those refusals stay.
		scriptOp(event, scope);
		return [];
	}
	/** While a handler is lowered as data with its helpers allowed to run as JavaScript. */
	let scriptCalls = false;
	/** A click handler's JavaScript reads where its tap landed. */
	let tapPoints = false;
	/** A pointerdown handler's JavaScript reads `preventDefault`, which keeps a tap's mouse events back on the web. */
	let pointerdownPrevented = false;
	function mixedHandlerOps(
		event: SemanticEvent,
		scope: Scope,
		handler: string,
		pressed?: NonNullable<Scope['pressed']>,
	): NativeOp[] {
		scriptCalls = true;
		try {
			return dataHandlerOps(event, scope, handler, pressed);
		} finally {
			scriptCalls = false;
		}
	}

	/** Runs `run`, then says whether it refused, and can undo what it added (refusals, cells, dialog ops, features). */
	function attempt<T>(run: () => T): {
		readonly value: T;
		readonly failed: boolean;
		readonly rollBack: () => void;
		readonly refusals: () => CompilerDiagnostic[];
	} {
		const marks = {
			diagnostics: diagnostics.length,
			cells: cells.length,
			dialogOps: dialogOps.length,
			features: new Set(features),
			snapshots: snapshots.count,
			continuations: continuations.next,
			functions: new Set(scriptFunctions.keys()),
		};
		const value = run();
		const added = diagnostics.slice(marks.diagnostics);
		return {
			value,
			failed: added.some((diagnostic) => diagnostic.severity === 'error'),
			refusals: () => added.filter((diagnostic) => diagnostic.severity === 'error'),
			rollBack: () => {
				diagnostics.splice(
					marks.diagnostics,
					diagnostics.length - marks.diagnostics,
					...added.filter((diagnostic) => diagnostic.severity !== 'error'),
				);
				for (const dropped of cells.splice(marks.cells)) cellIndex.delete(dropped.id);
				dialogOps.length = marks.dialogOps;
				features.clear();
				for (const feature of marks.features) features.add(feature);
				snapshots.count = marks.snapshots;
				continuations.next = marks.continuations;
				for (const key of scriptFunctions.keys())
					if (!marks.functions.has(key)) scriptFunctions.delete(key);
			},
		};
	}

	/** Runs `run`; when it gives nothing, the script functions it registered are dropped, so no unused script ships. */
	function keepingFunctions<T>(run: () => T | null): T | null {
		const before = new Set(scriptFunctions.keys());
		const value = run();
		if (value === null)
			for (const key of scriptFunctions.keys())
				if (!before.has(key)) scriptFunctions.delete(key);
		return value;
	}

	/**
	 * A call, made for its effects, to a module function data cannot spell: the function runs as JavaScript in its module,
	 * each argument passed as a value, or as proxies when it is an element or an array of elements.
	 */
	function scriptCallOf(
		{ module, fn }: ModuleFunction,
		args: ReadonlyArray<SemanticExpression>,
		scope: Scope,
		what: string,
	): NativeOp | null {
		const facts = scriptFacts(module);
		if (!facts)
			return (
				refuseScript(`${what} calls \`${fn.name}\`, whose module has no script facts`), null
			);
		const names = args.map((_, index) => `__a${index}`);
		const bindings: Record<string, NativeScriptBinding> = {};
		for (const [index, argument] of args.entries()) {
			const value = exprOf(argument, `${what}'s call to \`${fn.name}\``, scope);
			if (!value) return null;
			bindings[names[index]!] = mentionsElement(value) ? { elements: value } : { value };
		}
		const key = `${module.graph.filename}\0call:${fn.name}/${args.length}`;
		let id = scriptFunctions.get(key)?.id;
		if (!id) {
			id = `fn:${scriptFunctions.size}`;
			scriptFunctions.set(key, {
				id,
				module,
				fact: {
					code: `return function () { return ${fn.name}(${names.map((name) => `__s.${name}`).join(', ')}); };`,
					names: [],
					module: [fn.name],
					imports: [],
					globals: [],
					framework: [],
					navigates: [],
					devices: [],
					unsupported: [],
					span: { filename: module.graph.filename, start: 0, end: 0 },
				},
			});
		}
		const caught = scope.catches ? scope.catches.cell() : undefined;
		return {
			op: 'script',
			fn: id,
			type: 'call',
			bindings,
			...(caught ? { catch: caught } : {}),
		};
	}

	/** `numberbox.commit(event.target)` as one script op: the method runs as JavaScript, given its arguments' values. */
	function scriptMethodCallOf(
		method: { readonly instance: SharedInstance; readonly span: SourceSpan; readonly name: string },
		args: ReadonlyArray<SemanticExpression>,
		scope: Scope,
		what: string,
	): NativeOp | null {
		const binding = methodBinding(method.instance, method.span, `\`${method.name}\``);
		if (!binding) return null;
		const names = args.map((_, index) => `__a${index}`);
		const bindings: Record<string, NativeScriptBinding> = { __m: binding };
		for (const [index, argument] of args.entries()) {
			const value = exprOf(argument, `${what}'s call to \`${method.name}\``, scope);
			if (!value) return null;
			bindings[names[index]!] = mentionsElement(value) ? { elements: value } : { value };
		}
		const key = `${method.instance.module.graph.filename}\0method/${args.length}`;
		let id = scriptFunctions.get(key)?.id;
		if (!id) {
			id = `fn:${scriptFunctions.size}`;
			scriptFunctions.set(key, {
				id,
				module: method.instance.module,
				fact: {
					code: `return function () { return __s.__m(${names.map((name) => `__s.${name}`).join(', ')}); };`,
					names: [],
					module: [],
					imports: [],
					globals: [],
					framework: [],
					unsupported: [],
					navigates: [],
					devices: [],
					span: { filename: method.instance.module.graph.filename, start: 0, end: 0 },
				},
			});
		}
		const caught = scope.catches ? scope.catches.cell() : undefined;
		return { op: 'script', fn: id, type: 'call', bindings, ...(caught ? { catch: caught } : {}) };
	}

	/** A shared object's method as a script reaches it: its function and the factory's members it reads. */
	function methodBinding(
		instance: SharedInstance,
		span: SourceSpan,
		what: string,
	): NativeScriptBinding | null {
		// An app-wide definition's state may be listed in the module that uses it; its methods are in the module that defines them.
		const definer =
			span.filename === instance.module.graph.filename
				? instance.module
				: moduleOfFile(span.filename);
		if (!definer && missingModules.size > 0) return null;
		const fact = definer && scriptFacts(definer)?.method(span);
		if (!fact)
			return refuseScript(
				`${what} has no source the build read, so it cannot run as JavaScript`,
				span,
			);
		const fn = scriptFunctionId(fact, definer, what);
		const bindings = scriptBindings(fact, instance.scope, what);
		if (fn === null || bindings === null) return null;
		// `calendar.onChange?.(iso)`: a callback the root filled a slot with runs as JavaScript where it was written, reached
		// on the factory's state objects the method reads.
		const slots: Record<string, NativeScriptBinding> = {};
		for (const [slotName, slot] of instance.slots) {
			if (slot.kind !== 'callback') continue;
			const label = `\`${slotName}\``;
			const callback = slot.span && scriptFacts(slot.scope.module)?.handler(slot.span);
			if (!callback)
				return refuseScript(
					`${what} reaches ${label}, whose function the build did not read, so it cannot run as JavaScript`,
					span,
				);
			const callbackFn = scriptFunctionId(callback, slot.scope.module, label);
			const callbackBindings = scriptBindings(callback, slot.scope, label);
			if (callbackFn === null || callbackBindings === null) return null;
			slots[slotName] = { method: callbackFn, bindings: callbackBindings };
		}
		if (Object.keys(slots).length > 0)
			for (const [name, binding] of Object.entries(bindings)) {
				if (!('fields' in binding) || instance.scope.objects.get(name)?.kind !== 'fields')
					continue;
				bindings[name] = {
					object: {
						...Object.fromEntries(
							Object.entries(binding.fields).map(([field, cell]) => [
								field,
								{ cell },
							]),
						),
						...slots,
					},
				};
			}
		return { method: fn, bindings };
	}

	/** Script ops whose handler may call `event.preventDefault()`: it reads it, or hands the whole event on. */
	const mayPreventDefault = new WeakSet<NativeOp>();
	function scriptOp(event: SemanticEvent, scope: Scope, form?: string): NativeOp | null {
		const op = keepingFunctions(() => scriptOpOf(event, scope, form));
		const fact = event.handlerSpan && scriptFacts(scope.module)?.handler(event.handlerSpan);
		if (
			op &&
			fact &&
			(fact.event ?? []).some(
				(read) => read.path.length === 0 || read.path[0] === 'preventDefault',
			)
		)
			mayPreventDefault.add(op);
		return op;
	}

	function scriptOpOf(event: SemanticEvent, scope: Scope, form?: string): NativeOp | null {
		const fact = event.handlerSpan && scriptFacts(scope.module)?.handler(event.handlerSpan);
		const what = `the ${event.eventName} handler`;
		if (!fact)
			return refuseScript(
				`${what} has no source the build read, so it cannot run as JavaScript`,
				event.handlerSpan,
			);
		let readsMissing = false;
		const semantic = SEMANTIC_EVENTS[event.eventName];
		const mouse = MOUSE_EVENTS.has(semantic ?? '');
		const touch = POINTER_EVENTS.has(semantic ?? '') || mouse;
		const eventMembers =
			semantic === 'dismiss'
				? [...NATIVE_SCRIPT_EVENT_MEMBERS, ...NATIVE_SCRIPT_DISMISS_EVENT_MEMBERS]
				: NATIVE_SCRIPT_EVENT_MEMBERS;
		const press = semantic === 'contextmenu';
		// An `attach` behavior's parameter is its element, which the script holds as a proxy, not an event.
		for (const read of event.eventName === ATTACH_EVENT ? [] : (fact.event ?? [])) {
			if (semantic === 'pointerdown' && read.path[0] === 'preventDefault')
				pointerdownPrevented = true;
			if (
				touch &&
				NATIVE_SCRIPT_POINTER_FIELDS.includes(read.path[0] ?? '') &&
				!(mouse && POINTER_ONLY_FIELDS.has(read.path[0] ?? ''))
			)
				continue;
			if (
				semantic === 'activate' &&
				read.path.length === 1 &&
				NATIVE_SCRIPT_CLICK_FIELDS.includes(read.path[0]!)
			) {
				if (read.path[0] === 'clientX' || read.path[0] === 'clientY') tapPoints = true;
				continue;
			}
			if (press && NATIVE_SCRIPT_CONTEXTMENU_FIELDS.includes(read.path[0] ?? '')) continue;
			// A long press's script event carries no element, so `event.target` there is refused, not read as the generic member.
			if (press && (read.path[0] === 'target' || read.path[0] === 'currentTarget')) {
				readsMissing = true;
				refuseScript(
					`${what} reads \`event.${read.path.join('.')}\`, an element, which JavaScript on a phone cannot hold yet`,
					read.span,
				);
				continue;
			}
			if (touch && NATIVE_SCRIPT_POINTER_ELEMENT_FIELDS.includes(read.path[0] ?? ''))
				continue;
			if (
				touch &&
				!mouse &&
				read.path.length === 1 &&
				NATIVE_SCRIPT_POINTER_ENGINE_FIELDS.includes(read.path[0]!)
			)
				continue;
			const known = eventMembers.some(
				(members) =>
					members.every(
						(member, index) => index >= read.path.length || read.path[index] === member,
					) &&
					(read.path.length <= members.length || members.length === 2),
			);
			if (known && (read.path[0] !== 'clipboardData' || semantic === 'paste')) continue;
			readsMissing = true;
			const doing =
				semantic === 'input'
					? 'a text edit'
					: touch
						? 'a touch'
						: event.eventName === 'submit'
							? 'a submit'
							: press
								? 'a long press'
								: 'a tap';
			refuseScript(
				`${what} reads \`event.${read.path.join('.')}\`, which ${doing} on a phone does not have`,
				read.span,
			);
		}
		const forms = form !== undefined;
		const fn = scriptFunctionId(fact, scope.module, what, false, forms);
		const own = scriptBindings(fact, scope, what, false, forms);
		if (fn === null || own === null || readsMissing) return null;
		const bindings = forms
			? { ...own, [NATIVE_SCRIPT_SUBMITTED_FORM]: { value: { formData: form } } }
			: own;
		const caught =
			(event.handlerCatchBoundaryId !== undefined ||
				event.dispatchCatchBoundaryId !== undefined) &&
			scope.catches
				? scope.catches.cell()
				: undefined;
		return {
			op: 'script',
			fn,
			type: event.eventName,
			bindings,
			...(caught ? { catch: caught } : {}),
		};
	}

	function dataHandlerOps(
		event: SemanticEvent,
		scope: Scope,
		handler: string,
		pressed?: NonNullable<Scope['pressed']>,
	): NativeOp[] {
		const what = `the ${event.eventName} handler`;
		const [parameter, ...more] = event.handlerParameters;
		if (more.length > 0) {
			refuse(`${what} reads its event`, event.handlerSpan);
			return [];
		}
		// `onClick={reset}`: a named function is inlined with its statements, so a handler without any is `reset` itself.
		const [bareReset, ...otherResets] = event.handlerCatchResets ?? [];
		if (!event.handlerStatements && bareReset && otherResets.length === 0 && !parameter)
			return resetOps(bareReset.boundaryId, scope, what, event.handlerSpan);
		if (!event.handlerStatements) {
			refuse(`${what} is defined elsewhere (a named or factory function)`, event.handlerSpan);
			return [];
		}
		const running: Scope = {
			...scope,
			live: true,
			...(event.handlerSpan ? { span: event.handlerSpan } : {}),
			...(event.handlerCatchResets?.length
				? {
						resets: new Map(
							event.handlerCatchResets.map((reset) => [reset.name, reset.boundaryId]),
						),
					}
				: {}),
		};
		const submitting =
			event.eventName === 'submit' && pressed ? { submitting: pressed.currentTarget } : {};
		const semantic = SEMANTIC_EVENTS[event.eventName];
		const carried: CarriedEvent | undefined =
			semantic === 'dismiss' || semantic === 'contextmenu'
				? semantic
				: MOUSE_EVENTS.has(semantic ?? '')
					? 'mouse'
					: POINTER_EVENTS.has(semantic ?? '')
						? 'pointer'
						: undefined;
		const typing =
			semantic === 'keydown' || semantic === 'keyup' || semantic === 'paste'
				? { typing: semantic }
				: {};
		const clicking =
			semantic === 'activate' && event.eventName === 'click'
				? { clicking: true as const }
				: semantic === 'animationstart' ||
					  semantic === 'animationiteration' ||
					  semantic === 'animationend' ||
					  semantic === 'animationcancel'
					? { animating: true as const }
					: {};
		const inner: Scope =
			event.eventName === ATTACH_EVENT && parameter !== undefined && pressed
				? bindName(running, parameter, elementValue(pressed.currentTarget))
				: parameter === undefined
				? { ...running, ...submitting, ...typing }
				: carried
					? { ...running, carried: { name: parameter, kind: carried } }
					: (event.eventName === 'input' &&
								!(pressed && isTicked(pressed.currentTarget))) ||
						  (event.eventName === 'change' &&
								pressed !== undefined &&
								isSelect(pressed.currentTarget)) ||
						  // A range's change carries its value as its input does.
						  (event.eventName === 'change' &&
								pressed !== undefined &&
								isRange(pressed.currentTarget))
						? { ...running, event: parameter }
						: {
								...running,
								opaque: parameter,
								...(pressed ? { pressed } : {}),
								...submitting,
								...typing,
								...clicking,
							};
		snapshots = { handler, count: 0 };
		continuations = { base: handler, next: 0 };
		typedField =
			'event' in inner && inner.event !== undefined ? pressed?.currentTarget : undefined;
		try {
			return lowerStatements(event.handlerStatements, inner, what, event.handlerSpan, 0, {
				next: [],
			}).ops;
		} finally {
			typedField = undefined;
		}
	}

	/** The one device call a statement awaits, and the statement's value with that await replaced by `as`. */
	function splitAwait(
		expression: SemanticExpression,
		as: string,
	): {
		readonly call: DeviceCallSite | null;
		readonly rest: SemanticExpression;
		readonly count: number;
	} {
		let call: DeviceCallSite | null = null;
		let count = 0;
		const walk = (node: SemanticExpression): SemanticExpression => {
			if (node.kind === 'await') {
				count++;
				call = methodCallSite(node.value);
				return { kind: 'read', name: as };
			}
			const copy: Record<string, unknown> = {};
			for (const [key, value] of Object.entries(node))
				copy[key] = Array.isArray(value)
					? value.map((item) =>
							Array.isArray(item)
								? item.map((inner) =>
										inner && typeof inner === 'object' && 'kind' in inner
											? walk(inner as SemanticExpression)
											: inner,
									)
								: item && typeof item === 'object' && 'kind' in item
									? walk(item as SemanticExpression)
									: item &&
										  typeof item === 'object' &&
										  'value' in item &&
										  typeof (item as { value: unknown }).value === 'object'
										? {
												...item,
												value: walk(
													(item as { value: SemanticExpression }).value,
												),
											}
										: item,
						)
					: value && typeof value === 'object' && 'kind' in value
						? walk(value as SemanticExpression)
						: value;
			return copy as SemanticExpression;
		};
		const rest = walk(expression);
		return { call, rest, count };
	}

	/** A device call by its callee: an import's (`haptics.tap`) or a device object's (`cam.takePhoto`). */
	function deviceCallOf(
		value: DeviceCallSite,
		scope: Scope,
		what: string,
		span: SourceSpan | undefined,
	): { readonly call: NativeDeviceCall; readonly object?: string } | null {
		const [local, method, ...more] = value.calleePath;
		const object =
			local !== undefined && !scope.locals.has(local)
				? scope.deviceObjects.get(local)
				: undefined;
		const device =
			object && method !== undefined && more.length === 0
				? `${object.device}.${method}`
				: deviceName(value.calleePath, scope);
		if (device === undefined) {
			refuse(`${what} uses a call to \`${value.callee}\`, which needs a script engine`, span);
			return null;
		}
		if (!isDeviceCall(device) || 'object' in DEVICE_CALLS[device] !== (object !== undefined)) {
			refuse(
				`${what} calls \`${device}\`, which ${DEVICE_MODULE} has no native call for yet`,
				span,
			);
			return null;
		}
		features.add(DEVICE_CALLS[device].feature);
		return { call: device, ...(object ? { object: object.id } : {}) };
	}

	/** The handler being lowered, which owns the cells its `const`s are kept in when what they read changes. */
	let snapshots = { handler: '', count: 0 };
	/** The handler being lowered's awaited device calls, each continuation named `<base>:after:<n>`. */
	let continuations = { base: '', next: 0 };
	/** How many `if` branches deep the statements being lowered are: an awaited call's continuation cannot leave one yet. */
	let branchDepth = 0;

	/**
	 * Lowers `run` with each name bound to its value. When the ops it gives may change what a value reads before reading
	 * it, lowers again with that value kept, as it was here, in a cell of its own that is written first.
	 */
	function lowerBound(
		bindings: ReadonlyArray<readonly [string, NativeExpr]>,
		run: (values: ReadonlyArray<NativeExpr>) => Lowered,
	): Lowered {
		const marks = {
			diagnostics: diagnostics.length,
			dialogOps: dialogOps.length,
			cells: cells.length,
			count: snapshots.count,
		};
		const first = run(bindings.map(([, value]) => value));
		const kept = bindings.map(
			([, value]) => callsScript(value) || mayChangeBeforeRead(first.ops, readsOf(value)),
		);
		if (!kept.includes(true)) return first;
		diagnostics.length = marks.diagnostics;
		dialogOps.length = marks.dialogOps;
		for (const dropped of cells.splice(marks.cells)) cellIndex.delete(dropped.id);
		snapshots.count = marks.count;
		const ops: NativeOp[] = [];
		const values = bindings.map(([name, value], index): NativeExpr => {
			if (!kept[index]) return value;
			const cell = `${snapshots.handler}/kept:${snapshots.count++}`;
			addCell({ id: cell, name, initial: null });
			ops.push({ op: 'assign', cell, value });
			return { cell };
		});
		const second = run(values);
		return { ...second, ops: [...ops, ...second.ops] };
	}

	/** The cells a value reads; a form's entries read whatever its fields' bindings read. */
	const readsOf = (value: NativeExpr): Set<string> => {
		const read = cellsOf(value);
		if (mentionsKey(value, 'formData') || entryLists.has(JSON.stringify(value)))
			for (const node of nodes)
				if (node.kind === 'element')
					for (const binding of node.bindings ?? []) cellsOf(binding.value, read);
		return read;
	};

	/** Whether running `ops` may change a cell of `read` before a later op reads it; one assignment reads before it writes. */
	const mayChangeBeforeRead = (
		ops: ReadonlyArray<NativeOp>,
		read: ReadonlySet<string>,
	): boolean =>
		!(ops.length === 1 && ops[0]!.op === 'assign') &&
		[...writesOf(ops)].some((cell) => read.has(cell));

	/** Cells an op list may write, inside `if` ops and awaited calls' continuations too. */
	const writesOf = (ops: ReadonlyArray<NativeOp>, into = new Set<string>()): Set<string> => {
		for (const op of ops) {
			if (op.op === 'assign') into.add(op.cell);
			else if (op.op === 'if') {
				writesOf(op.whenTrue, into);
				writesOf(op.whenFalse, into);
			} else if (op.op === 'call' && op.after) writesOf(op.after.ops, into);
			else if (op.op === 'script') scriptWrites(op.bindings, into);
		}
		return into;
	};
	/** Cells a script may write through its bindings, inside shared objects and their methods too. */
	const scriptWrites = (
		bindings: Readonly<Record<string, NativeScriptBinding>>,
		into: Set<string>,
	): void => {
		for (const binding of Object.values(bindings)) {
			if ('cell' in binding) into.add(binding.cell);
			else if ('fields' in binding)
				for (const cell of Object.values(binding.fields)) into.add(cell);
			else if ('device' in binding) continue;
			else if ('object' in binding) scriptWrites(binding.object, into);
			else if ('shared' in binding) scriptWrites(binding.shared, into);
			else if ('method' in binding) scriptWrites(binding.bindings, into);
		}
	};

	/**
	 * `focus()` or `scrollIntoView()` on an element value: an element known when the app is built is its node, any other
	 * value is evaluated when the op runs (null does nothing, so `?.` costs nothing).
	 */
	const commandOn = (
		target: NativeExpr,
		command: NativeCommand,
		preventScroll: boolean,
		optional: boolean,
		what: string,
		span: SourceSpan | undefined,
	): NativeOp[] => {
		const element = elementOf(target);
		if ('literal' in target && target.literal === null) {
			if (optional) return [];
			refuse(`${what} calls \`${command}()\` on null`, span);
			return [];
		}
		if (element === undefined && 'literal' in target) {
			refuse(`${what} calls \`${command}()\` on a value that is not an element`, span);
			return [];
		}
		return [
			{
				op: 'command',
				node: element ?? target,
				command,
				...(preventScroll ? { preventScroll: true as const } : {}),
			},
		];
	};
	/** A module function a `const` calls whose body has effects: its value is its `return`, run as ops into a cell. */
	const calledForValue = (
		value: SemanticExpression,
		scope: Scope,
	): ModuleFunction | undefined => {
		if (value.kind !== 'apply' || isBound(value.callee, scope) || cellOf(value.callee, scope))
			return undefined;
		const found = functionAt(scope.module, value.callee);
		return found?.fn.effects && holdsEffect(found.fn.native.statements) ? found : undefined;
	};
	/** Runs a called function's body as ops, its `return` value written to a cell of its own first set to null. */
	function runForValue(
		found: ModuleFunction,
		call: Extract<SemanticExpression, { kind: 'apply' }>,
		scope: Scope,
		what: string,
		span: SourceSpan | undefined,
		depth: number,
	): { readonly ops: NativeOp[]; readonly cell: string } | null {
		const key = `${found.module.graph.filename}#${found.fn.name}`;
		if (depth > 8 || inlining.has(key)) {
			refuse(`${what} calls \`${found.fn.name}\` inside itself or too deeply`, span);
			return null;
		}
		const { parameters } = found.fn.native;
		const args = call.arguments
			.slice(0, parameters.length)
			.map((argument) => exprOf(argument, `${what}'s call to \`${found.fn.name}\``, scope));
		if (args.some((argument) => argument === null)) return null;
		const cell = `${snapshots.handler}/returned:${snapshots.count++}`;
		addCell({ id: cell, name: found.fn.name, initial: null });
		inlining.add(key);
		try {
			const body = lowerBound(
				parameters.map((name, index) => [name, args[index] ?? { literal: null }] as const),
				(values) => {
					const inner = helperScope(found.module, scope);
					return lowerStatements(
						returningInto(found.fn.effects ?? []),
						{
							...inner,
							live: true,
							cells: { ...inner.cells, byName: new Map([[RETURNED, cell]]) },
							args: new Map(parameters.map((name, index) => [name, values[index]!])),
						},
						what,
						span,
						depth + 1,
					);
				},
			);
			return { ops: [{ op: 'assign', cell, value: { literal: null } }, ...body.ops], cell };
		} finally {
			inlining.delete(key);
		}
	}

	/**
	 * Statements as ops. An `if` is an `if` op; a `return` moves the statements after its `if` into the other branch, so
	 * nothing after it runs. `returns` says whether the list always returns, `awaited` that an `await` took the rest of the
	 * handler into `after` ops. `k` is where an `await` may stand: absent inside an `if`, a loop or a called function.
	 */
	function lowerStatements(
		statements: ReadonlyArray<SemanticHandlerStatement>,
		scope: Scope,
		what: string,
		span: SourceSpan | undefined,
		depth: number,
		k?: Continuation,
	): Lowered {
		const ops: NativeOp[] = [];
		for (let index = 0; index < statements.length; index++) {
			const statement = statements[index]!;
			// A statement that awaits a device call: the call, then the rest of the handler as its continuation.
			// Any other await (a timer the build can see) is lowered below, as an `after`.
			const device =
				statement.kind === 'await'
					? splitAwait({ kind: 'await', value: statement.value }, '')
					: statement.kind === 'assign'
						? splitAwait(statement.value, `$${continuations.next}`)
						: null;
			if (device && device.count > 0 && device.call && isDeviceCallSite(device.call, scope)) {
				if (device.count > 1 || !device.call || branchDepth > 0) {
					refuse(
						`${what} awaits ${device.count > 1 ? 'more than once in one statement' : branchDepth > 0 ? 'inside an `if`' : 'something other than a call'}`,
						span,
					);
					return { ops, returns: true };
				}
				const target = deviceCallOf(device.call, scope, what, span);
				if (!target) return { ops, returns: true };
				const as = `$${continuations.next}`;
				const id = `${continuations.base}:after:${continuations.next++}`;
				const inner: Scope = { ...scope, locals: new Set([...scope.locals, as]) };
				const remaining: SemanticHandlerStatement[] = [
					...(statement.kind === 'await'
						? []
						: [{ ...statement, value: device.rest } as SemanticHandlerStatement]),
					...statements.slice(index + 1),
				];
				const args = device.call.arguments.map((argument) => exprOf(argument, what, scope));
				if (!args.every((argument) => argument !== null)) return { ops, returns: true };
				ops.push({
					op: 'call',
					...target,
					arguments: args as NativeExpr[],
					after: {
						id,
						as,
						ops: lowerStatements(remaining, inner, what, span, depth).ops,
						...(scope.catches ? { catch: scope.catches.cell() } : {}),
					},
				});
				// What follows the await runs in the continuation, once the call answers.
				return { ops, returns: true };
			}
			if (statement.kind === 'return') return { ops, returns: true };
			if (statement.kind === 'await' && statement.value.kind === 'apply') {
				const imported = scope.module.imports.get(statement.value.callee);
				if (
					imported?.source === '@markless/router' &&
					imported.importedName === 'navigate'
				) {
					ops.push(...navigateOps(statement.value.arguments, what, span));
					continue;
				}
			}
			const awaited = awaitOf(statement);
			if (awaited === null) {
				refuse(
					`${what} awaits inside an expression; a native build awaits only the whole value of a statement`,
					span,
				);
				return { ops, returns: true };
			}
			if (awaited) {
				if (!k) {
					refuse(
						`${what} awaits inside an \`if\`, a loop or a called function; a native build awaits only at the top of a handler or of its \`try\``,
						span,
					);
					return { ops, returns: true };
				}
				const promised = exprOf(awaited.value, what, scope);
				if (!promised) return { ops, returns: true };
				const name = `\0await${awaitCount++}`;
				const rest = [...awaited.rewrite(name), ...statements.slice(index + 1)];
				const settle = settleOfValue(promised);
				if (!settle) {
					// An awaited value that is not a promise continues at once, before the page updates, as on the web.
					const after = lowerStatements(
						rest,
						bindName(scope, name, promised),
						what,
						span,
						depth,
						k,
					);
					ops.push(...after.ops);
					return after;
				}
				ops.push(
					...lowerSettle(
						settle,
						[
							{
								statements: rest,
								scope,
								...(k.rejected ? { rejected: k.rejected } : {}),
							},
							...k.next,
						],
						name,
						k.rejected,
						what,
						span,
						depth,
						(inner) => inner,
					),
				);
				return { ops, returns: true, awaited: true };
			}
			if (statement.kind === 'try') {
				const after: Frame[] = [
					...(statement.finalizer.length > 0
						? [
								{
									statements: statement.finalizer,
									scope,
									...(k?.rejected ? { rejected: k.rejected } : {}),
								},
							]
						: []),
					{
						statements: statements.slice(index + 1),
						scope,
						...(k?.rejected ? { rejected: k.rejected } : {}),
					},
					...(k?.next ?? []),
				];
				const rejected: Rejected | undefined = statement.handler
					? {
							...(statement.catchName ? { name: statement.catchName } : {}),
							frames: [
								{
									statements: statement.handler,
									scope,
									...(k?.rejected ? { rejected: k.rejected } : {}),
								},
								...after,
							],
						}
					: undefined;
				const body = lowerStatements(
					statement.body,
					scope,
					what,
					span,
					depth,
					k && { next: after, ...(rejected ? { rejected } : {}) },
				);
				ops.push(...body.ops);
				if (body.awaited) return { ops, returns: true, awaited: true };
				if (body.returns) {
					if (statement.finalizer.length > 0)
						refuse(`${what} returns from a \`try\` that has a \`finally\``, span);
					return { ops, returns: true };
				}
				// Nothing in the body awaited, so nothing in it can fail as data: the `catch` never runs.
				const finalizer = lowerStatements(statement.finalizer, scope, what, span, depth, k);
				ops.push(...finalizer.ops);
				if (finalizer.awaited || finalizer.returns) return { ...finalizer, ops };
				continue;
			}
			if (statement.kind === 'const') {
				const called = calledForValue(statement.value, scope);
				if (called) {
					const lowered = runForValue(
						called,
						statement.value as Extract<SemanticExpression, { kind: 'apply' }>,
						scope,
						what,
						span,
						depth,
					);
					if (!lowered) return { ops, returns: true };
					ops.push(...lowered.ops);
					const after = lowerStatements(
						statements.slice(index + 1),
						bindName(scope, statement.name, { cell: lowered.cell }),
						what,
						span,
						depth,
						k,
					);
					ops.push(...after.ops);
					return { ...after, ops };
				}
				const value = exprOf(statement.value, what, scope);
				if (!value) return { ops, returns: true };
				const rest = statements.slice(index + 1);
				const after = lowerBound([[statement.name, value]], ([bound]) =>
					lowerStatements(
						rest,
						bindName(scope, statement.name, bound!),
						what,
						span,
						depth,
						k,
					),
				);
				ops.push(...after.ops);
				return { ...after, ops };
			}
			if (statement.kind === 'if') {
				const test = exprOf(statement.test, `${what}'s \`if\` test`, scope);
				if (!test) return { ops, returns: true };
				// A test about elements or a tap's modifier keys is answered when the app is built: only its branch is lowered.
				const known =
					mentionsElement(test) || lateLowering
						? foldConstant(test, () => undefined)
						: undefined;
				if (known) {
					const taken = [
						...(known.value ? statement.whenTrue : statement.whenFalse),
						...statements.slice(index + 1),
					];
					const rest = lowerStatements(taken, scope, what, span, depth, k);
					ops.push(...rest.ops);
					return { ...rest, ops };
				}
				branchDepth++;
				const then = lowerStatements(statement.whenTrue, scope, what, span, depth);
				const otherwise = lowerStatements(statement.whenFalse, scope, what, span, depth);
				branchDepth--;
				// A branch that returns takes nothing after the `if`; the other branch runs the rest.
				const rest =
					then.returns !== otherwise.returns
						? lowerStatements(statements.slice(index + 1), scope, what, span, depth, k)
						: undefined;
				ops.push({
					op: 'if',
					test,
					whenTrue: rest && !then.returns ? [...then.ops, ...rest.ops] : then.ops,
					whenFalse:
						rest && !otherwise.returns
							? [...otherwise.ops, ...rest.ops]
							: otherwise.ops,
				});
				if (then.returns && otherwise.returns) return { ops, returns: true };
				if (rest)
					return {
						ops,
						returns: rest.returns,
						...(rest.awaited ? { awaited: true } : {}),
					};
				continue;
			}
			ops.push(...statementOps(statement, scope, what, span, depth));
		}
		return { ops, returns: false };
	}

	/** The synthetic names an `await` binds its settled value to. */
	let awaitCount = 0;
	/** Captured locals that hold a form's entries, by the expression that reads them, so `.get()` still reads them. */
	const entryLists = new Set<string>();

	/** `scope` with every value that can change while the app runs read from a local captured here instead. */
	const capturedScope = (
		scope: Scope,
		capture: Map<string, readonly [string, NativeExpr]>,
	): Scope => {
		const local = (value: NativeExpr): NativeExpr => {
			const message = messageOfError(value);
			if (message) return errorValue(local(message));
			if (!readsLive(value)) return value;
			const key = JSON.stringify(value);
			let entry = capture.get(key);
			if (!entry)
				capture.set(
					key,
					(entry = [`${snapshots.handler}/await:${snapshots.count++}`, value]),
				);
			const read: NativeExpr = { local: entry[0] };
			if (mentionsKey(value, 'formData') || entryLists.has(key))
				entryLists.add(JSON.stringify(read));
			return read;
		};
		return {
			...scope,
			args: new Map([...scope.args].map(([name, value]) => [name, local(value)] as const)),
		};
	};

	/** An awaited promise's settling as ops: its timers as `after`, then the statements after the `await` or the `catch`. */
	function lowerSettle(
		settle: Settle,
		frames: ReadonlyArray<Frame>,
		name: string,
		rejected: Rejected | undefined,
		what: string,
		span: SourceSpan | undefined,
		depth: number,
		rebind: (scope: Scope) => Scope,
	): NativeOp[] {
		if ('after' in settle) {
			// What the timer's own callback captured is captured once, for the statements after the `await` too.
			const capture = new Map<string, readonly [string, NativeExpr]>(
				settle.capture.map((entry) => [JSON.stringify(entry[1]), entry]),
			);
			const ops = lowerSettle(
				settle.settles,
				frames,
				name,
				rejected,
				what,
				span,
				depth,
				(scope) => capturedScope(rebind(scope), capture),
			);
			return [{ op: 'after', ms: settle.after, capture: [...capture.values()], ops }];
		}
		if ('if' in settle)
			return [
				{
					op: 'if',
					test: settle.if,
					whenTrue: lowerSettle(
						settle.whenTrue,
						frames,
						name,
						rejected,
						what,
						span,
						depth,
						rebind,
					),
					whenFalse: lowerSettle(
						settle.whenFalse,
						frames,
						name,
						rejected,
						what,
						span,
						depth,
						rebind,
					),
				},
			];
		const rebound = (list: ReadonlyArray<Frame>): Frame[] =>
			list.map((frame) => ({
				...frame,
				scope: rebind(frame.scope),
				...(frame.rejected
					? { rejected: { ...frame.rejected, frames: rebound(frame.rejected.frames) } }
					: {}),
			}));
		if ('resolve' in settle) {
			const [first, ...more] = rebound(frames);
			return lowerChain(
				[{ ...first!, scope: bindName(first!.scope, name, settle.resolve) }, ...more],
				what,
				span,
				depth,
			);
		}
		if (!rejected) {
			refuse(
				`${what} awaits a promise that can fail outside a \`try\` with a \`catch\`; on the web the failure shows in the nearest @catch, which a native build has no lowering for yet`,
				span,
			);
			return [];
		}
		const [first, ...more] = rebound(rejected.frames);
		return lowerChain(
			[
				{
					...first!,
					scope: rejected.name
						? bindName(first!.scope, rejected.name, settle.reject)
						: first!.scope,
				},
				...more,
			],
			what,
			span,
			depth,
		);
	}

	/** Frames lowered one after another until one returns or awaits, which takes the rest with it. */
	function lowerChain(
		frames: ReadonlyArray<Frame>,
		what: string,
		span: SourceSpan | undefined,
		depth: number,
	): NativeOp[] {
		const [first, ...more] = frames;
		if (!first) return [];
		const lowered = lowerStatements(first.statements, first.scope, what, span, depth, {
			next: more,
			...(first.rejected ? { rejected: first.rejected } : {}),
		});
		if (lowered.awaited || lowered.returns) return lowered.ops;
		return [...lowered.ops, ...lowerChain(more, what, span, depth)];
	}

	/**
	 * A promise executor run where the promise is made: `setTimeout(callback, ms)` becomes a timer whose callback is run
	 * the same way (what it reads that can change is captured when the timer is set), `resolve`/`reject` settle it.
	 */
	function settleOf(
		statements: ReadonlyArray<SemanticFunctionStatement>,
		scope: Scope,
		names: { readonly resolve?: string; readonly reject?: string },
		what: string,
	): Settle | null {
		const [first, ...rest] = statements;
		const nothingAfter = () =>
			rest.every((statement) => statement.kind === 'return') ||
			refuse(`${what} runs code after it settles its promise or sets its timer`) !== null;
		if (!first || first.kind === 'return')
			return refuse(`${what} makes a promise that never settles`);
		switch (first.kind) {
			case 'let': {
				const value = exprOf(first.value, what, scope);
				return value && settleOf(rest, bindName(scope, first.name, value), names, what);
			}
			case 'if': {
				const test = exprOf(first.test, `${what}'s \`if\` test`, scope);
				if (!test) return null;
				const known = buildTime(test);
				if (known)
					return settleOf(
						[...(known.value ? first.whenTrue : first.whenFalse), ...rest],
						scope,
						names,
						what,
					);
				const whenTrue = settleOf([...first.whenTrue, ...rest], scope, names, what);
				const whenFalse = settleOf([...first.whenFalse, ...rest], scope, names, what);
				return whenTrue && whenFalse && { if: test, whenTrue, whenFalse };
			}
			case 'call': {
				if (first.callee === names.resolve || first.callee === names.reject) {
					const [value] = first.arguments;
					const settled = value ? exprOf(value, what, scope) : { literal: null };
					if (!settled || !nothingAfter()) return null;
					return first.callee === names.resolve
						? { resolve: settled }
						: { reject: settled };
				}
				if (first.callee === 'setTimeout') {
					const [callback, ms, ...more] = first.arguments;
					const handedOn =
						callback?.kind === 'read' &&
						(callback.name === names.resolve || callback.name === names.reject)
							? callback.name
							: undefined;
					if (handedOn !== undefined && more.length === 0) {
						const delay = ms ? exprOf(ms, what, scope) : { literal: 0 };
						if (!delay || !nothingAfter()) return null;
						const settles: Settle =
							handedOn === names.resolve
								? { resolve: { literal: null } }
								: { reject: { literal: null } };
						return { after: delay, capture: [], settles };
					}
					if (
						callback?.kind !== 'function' ||
						callback.parameters.length > 0 ||
						more.length > 0
					)
						return refuse(
							`${what} calls \`setTimeout\` with something other than a callback and a delay`,
						);
					const delay = ms ? exprOf(ms, what, scope) : { literal: 0 };
					if (!delay || !nothingAfter()) return null;
					const capture = new Map<string, readonly [string, NativeExpr]>();
					const settles = settleOf(
						callback.body,
						capturedScope(scope, capture),
						names,
						what,
					);
					return settles && { after: delay, capture: [...capture.values()], settles };
				}
				return refuse(
					`${what} calls \`${first.callee}\` inside a promise, which needs a script engine`,
				);
			}
			default:
				return refuse(
					`${what} uses a ${first.kind} statement inside a promise, which needs a script engine`,
				);
		}
	}

	/** `reset()` of the `@catch` the handler is in: its async values that failed run again, its handler error clears. */
	function resetOps(
		boundaryId: string,
		scope: Scope,
		what: string,
		span: SourceSpan | undefined,
	): NativeOp[] {
		const boundary = scope.boundary;
		if (boundary?.id !== boundaryId || boundary.arm !== 'catch') {
			refuse(
				`${what} calls the \`reset\` of a @catch it is not in (handed to a component), which phones cannot do yet`,
				span,
			);
			return [];
		}
		const tasks = [...boundary.tasks];
		if (tasks.some((task) => !cells[cellIndex.get(task) ?? -1]?.async)) {
			refuse(
				`${what} calls \`reset\` of a @try that waits on a device call, which phones cannot run again yet`,
				span,
			);
			return [];
		}
		return [
			{
				op: 'reset',
				cells: tasks,
				...(boundary.catches.used() ? { catch: boundary.catches.cell() } : {}),
			},
		];
	}

	function statementOps(
		statement: Exclude<
			SemanticHandlerStatement,
			{ kind: 'if' } | { kind: 'return' } | { kind: 'const' }
		>,
		scope: Scope,
		what: string,
		span: SourceSpan | undefined,
		depth: number,
	): NativeOp[] {
		// `haptics.tap()` or `cam.flip()` as a statement: a device call.
		if (statement.kind === 'invoke' && statement.path && statement.path.length > 0) {
			const site: DeviceCallSite = {
				callee: [statement.name, ...statement.path].join('.'),
				calleePath: [statement.name, ...statement.path],
				arguments: statement.arguments ?? [],
			};
			if (isDeviceCallSite(site, scope)) {
				const target = deviceCallOf(site, scope, what, span);
				if (!target) return [];
				const args = site.arguments.map((argument) => exprOf(argument, what, scope));
				return args.every((argument) => argument !== null)
					? [{ op: 'call', ...target, arguments: args as NativeExpr[] }]
					: [];
			}
		}
		// `cam.facing = 'front'`: a write to a setting of a device object.
		if (
			statement.kind === 'assign' &&
			statement.path?.length === 1 &&
			!scope.locals.has(statement.target) &&
			scope.deviceObjects.has(statement.target)
		) {
			const object = scope.deviceObjects.get(statement.target)!;
			const fieldName = statement.path[0]!;
			const field = `${object.device}.${fieldName}`;
			if (!isDeviceValue(field) || !('writable' in DEVICE_VALUES[field])) {
				refuse(
					`${what} writes \`${statement.target}.${fieldName}\`, which is not a setting of a device object`,
					span,
				);
				return [];
			}
			const cell = objectFieldCell(statement.target, object, fieldName, what);
			const value = exprOf(statement.value, what, scope);
			return cell && value
				? [
						{ op: 'assign', cell, value },
						{
							op: 'call',
							call: field as NativeDeviceCall,
							object: object.id,
							arguments: [{ cell }],
						},
					]
				: [];
		}
		if (statement.kind === 'unsupported') {
			refuse(`${what} uses ${statement.construct}, which needs a script engine`, span);
			return [];
		}
		if (statement.kind === 'await' || statement.kind === 'try') return [];
		if (statement.kind === 'method-call') {
			const command = statement.method;
			if (CAPTURE_METHODS.has(command) && (statement.arguments ?? []).length === 1) {
				const node = exprOf(statement.object, what, scope);
				return node
					? captureOn(
							node,
							statement.arguments![0]!,
							command,
							statement.optional === true,
							what,
							scope,
						)
					: [];
			}
			if (
				(command !== 'focus' && command !== 'scrollIntoView' && command !== 'select') ||
				(statement.arguments ?? []).length > 0
			) {
				refuse(
					`${what} calls \`.${command}()\` on a value, which needs a script engine`,
					span,
				);
				return [];
			}
			const node = exprOf(statement.object, what, scope);
			return node
				? commandOn(node, command, false, statement.optional === true, what, span)
				: [];
		}
		if (
			statement.kind === 'invoke' &&
			!statement.path?.length &&
			!(statement.arguments ?? []).length &&
			!scope.locals.has(statement.name) &&
			scope.resets?.has(statement.name)
		)
			return resetOps(scope.resets.get(statement.name)!, scope, what, span);
		if (statement.kind === 'invoke') {
			const callee = [statement.name, ...(statement.path ?? [])].join('.');
			// A click's stopPropagation(): the press reaches no handler of the elements around this one, as in a browser.
			if (
				scope.clicking &&
				statement.name === scope.opaque &&
				!scope.args.has(statement.name) &&
				statement.path?.length === 1 &&
				statement.path[0] === 'stopPropagation' &&
				(statement.arguments ?? []).length === 0
			)
				return [{ op: 'stopPropagation' }];
			if (
				scope.submitting &&
				statement.name === scope.opaque &&
				!scope.args.has(statement.name) &&
				statement.path?.length === 1 &&
				statement.path[0] === 'preventDefault' &&
				(statement.arguments ?? []).length === 0
			)
				return [PREVENT];
			if (
				scope.typing &&
				statement.name === scope.opaque &&
				!scope.args.has(statement.name) &&
				statement.path?.length === 1 &&
				statement.path[0] === 'preventDefault' &&
				(statement.arguments ?? []).length === 0
			)
				return scope.typing === 'keyup' ? [] : [{ op: 'preventDefault' }];
			// A host shows no menu of its own for a long press, so there is nothing for it to prevent.
			if (
				scope.carried?.kind === 'contextmenu' &&
				statement.name === scope.carried.name &&
				statement.path?.length === 1 &&
				statement.path[0] === 'preventDefault' &&
				(statement.arguments ?? []).length === 0
			)
				return [];
			if (
				scope.pressed &&
				statement.name === scope.opaque &&
				!scope.args.has(statement.name) &&
				statement.path?.length === 1 &&
				statement.path[0] === 'preventDefault' &&
				(statement.arguments ?? []).length === 0 &&
				clickHasNoDefault(scope.pressed.currentTarget)
			)
				return [];
			const notCallable = () => {
				refuse(`${what} uses a call to \`${callee}\`, which needs a script engine`, span);
				return [];
			};
			if (depth > 8) return notCallable();
			const imported = statement.path ? undefined : scope.module.imports.get(statement.name);
			if (imported?.source === '@markless/router' && imported.importedName === 'navigate')
				return navigateOps(statement.arguments ?? [], what, span);
			const set =
				statement.path?.length === 1 && (statement.arguments ?? []).length === 1
					? setCell(scope.module, statement.name, scope)
					: undefined;
			if (set && (statement.path![0] === 'add' || statement.path![0] === 'delete')) {
				const member = exprOf(
					statement.arguments![0],
					`${what}'s call to \`${callee}\``,
					scope,
				);
				if (!member) return [];
				const members: NativeExpr = { cell: set };
				return [
					{
						op: 'assign',
						cell: set,
						value:
							statement.path![0] === 'add'
								? {
										if: {
											method: 'includes',
											target: members,
											arguments: [member],
										},
										whenTrue: members,
										whenFalse: {
											method: 'concat',
											target: members,
											arguments: [
												{ array: [{ spread: false, value: member }] },
											],
										},
									}
								: {
										method: 'filter',
										target: members,
										arguments: [
											{
												lambda: ['kept'],
												body: {
													binary: '!==',
													left: { local: 'kept' },
													right: member,
												},
											},
										],
									},
					},
				];
			}
			const command = statement.path?.at(-1);
			const receiver = statement.path?.slice(0, -1) ?? [];
			const receiverField =
				receiver.length === 1
					? (() => {
							const object = scope.objects.get(statement.name);
							return (
								object?.kind === 'instance' ? object.instance : object?.instance
							)?.fields.get(receiver[0]!);
						})()
					: undefined;
			const onAnElement =
				receiverField?.kind === 'handle' ||
				(scope.carried?.name === statement.name && receiver.length > 0) ||
				(receiver.length === 0 &&
					(scope.args.has(statement.name) || !scope.objects.has(statement.name)));
			if (
				command &&
				CAPTURE_METHODS.has(command) &&
				(statement.arguments ?? []).length === 1 &&
				onAnElement
			) {
				const holder = receiver.reduce<SemanticExpression>(
					(object, property) => ({ kind: 'member', object, property }),
					{ kind: 'read', name: statement.name },
				);
				const node = exprOf(holder, `${what}'s call to \`${callee}\``, scope);
				return node
					? captureOn(
							node,
							statement.arguments![0]!,
							command,
							statement.optional === true,
							what,
							scope,
						)
					: [];
			}
			const onElement =
				(command === 'focus' || command === 'scrollIntoView' || command === 'select') &&
				(receiverField?.kind === 'handle' ||
					(receiver.length === 0 &&
						(scope.args.has(statement.name) || !scope.objects.has(statement.name))));
			if (onElement) {
				const holder = receiver.reduce<SemanticExpression>(
					(object, property) => ({ kind: 'member', object, property }),
					{ kind: 'read', name: statement.name },
				);
				const mark = diagnostics.length;
				const target = exprOf(holder, `${what}'s call to \`${callee}\``, scope);
				const element = elementOf(target);
				// `focus({ preventScroll })` is the one option a native host keeps; any other option is refused by name.
				const [options, ...extra] = statement.arguments ?? [];
				const preventScroll =
					command === 'focus' &&
					options?.kind === 'object' &&
					extra.length === 0 &&
					options.entries.every(
						([key, value]) =>
							key === 'preventScroll' &&
							value.kind === 'literal' &&
							typeof value.value === 'boolean',
					)
						? options.entries.some(
								([, value]) => value.kind === 'literal' && value.value === true,
							)
						: undefined;
				if (element !== undefined && options && preventScroll === undefined) {
					refuse(
						`${what} calls \`${callee}()\` with options other than \`{ preventScroll }\`, which no native host takes yet`,
						span,
					);
					return [];
				}
				if (element !== undefined)
					return [
						{
							op: 'command',
							node: element,
							command: command as NativeCommand,
							...(preventScroll ? { preventScroll: true as const } : {}),
						},
					];
				if (target && 'literal' in target && target.literal === null && statement.optional)
					return [];
				if (diagnostics.length > mark) return [];
				if (target && !options)
					return commandOn(
						target,
						command as NativeCommand,
						false,
						statement.optional === true,
						what,
						span,
					);
				return notCallable();
			}
			let body:
				| {
						statements: ReadonlyArray<SemanticHandlerStatement> | undefined;
						parameters: ReadonlyArray<string>;
						scope: Scope;
				  }
				| undefined;
			let absent = false;
			const path = statement.path ?? [];
			const handle =
				path.length === 1
					? scope.module.elementBindings.get(`${scope.component}#${statement.name}`)
					: undefined;
			if (
				handle &&
				(path[0] === 'showModal' || path[0] === 'close') &&
				(statement.arguments ?? []).length === 0
			) {
				// The node is the element the handle is bound to, known once the whole tree is lowered.
				const op = {
					op: 'dialog' as const,
					node: `${scope.prefix}${handle}`,
					method: path[0] as 'showModal' | 'close',
				};
				dialogOps.push(op);
				return [op];
			}
			let calling: string | undefined;
			let method: { readonly instance: SharedInstance; readonly span: SourceSpan; readonly name: string } | undefined;
			if (path.length === 0) {
				const prop = propOf(statement.name, scope);
				const found =
					prop || isBound(statement.name, scope)
						? undefined
						: functionAt(scope.module, statement.name);
				if (prop?.kind === 'callback') body = prop;
				else if (!prop && isPropName(statement.name, scope)) absent = true;
				else if (found?.fn.effects) {
					calling = `${found.module.graph.filename}#${found.fn.name}`;
					if (inlining.has(calling)) {
						refuse(`${what} calls \`${callee}\` inside itself`, span);
						return [];
					}
					body = {
						statements: found.fn.effects,
						parameters: found.fn.native.parameters,
						scope: helperScope(found.module, scope),
					};
				}
			} else if (path.length === 1) {
				const object = scope.objects.get(statement.name);
				const instance = object?.kind === 'instance' ? object.instance : object?.instance;
				const field = instance?.fields.get(path[0]!);
				if (field?.kind === 'method') {
					body = {
						statements: field.statements,
						parameters: field.parameters,
						scope: instance!.scope,
					};
					if (field.span) method = { instance: instance!, span: field.span, name: `${statement.name}.${path[0]}` };
				}
				else if (field?.kind === 'slot') {
					const slot = instance!.slots.get(path[0]!);
					if (slot?.kind === 'callback') body = slot;
					else absent = true;
				}
			}
			if (absent) {
				if (statement.optional) return [];
				refuse(`${what} calls \`${callee}\`, which this instance was not given`, span);
				return [];
			}
			if (!body?.statements) return notCallable();
			const helperOps = (
				body: {
					statements: ReadonlyArray<SemanticHandlerStatement> | undefined;
					parameters: ReadonlyArray<string>;
					scope: Scope;
				},
				calling: string | undefined,
			): NativeOp[] => {
				// Arguments past the parameters are never read, so passing the event a callback ignores costs nothing.
				const args = (statement.arguments ?? [])
					.slice(0, body.parameters.length)
					.map((argument) => exprOf(argument, `${what}'s call to \`${callee}\``, scope));
				if (args.some((argument) => argument === null)) return [];
				const { statements, parameters, scope: inner } = body;
				if (calling) inlining.add(calling);
				try {
					return lowerBound(
						parameters.map(
							(name, index) => [name, args[index] ?? { literal: null }] as const,
						),
						(values) => {
							const bound = new Map(inner.args);
							parameters.forEach((name, index) => bound.set(name, values[index]!));
							return lowerStatements(
								statements ?? [],
								{
									...inner,
									live: true,
									args: bound,
									locals: new Set(
										[...inner.locals].filter((name) => !bound.has(name)),
									),
								},
								what,
								span,
								depth + 1,
							);
						},
					).ops;
				} finally {
					if (calling) inlining.delete(calling);
				}
			};
			// A helper called for its effects that data cannot spell runs as JavaScript, its element arguments as proxies.
			if (calling && scriptCalls && path.length === 0) {
				const fn = functionAt(scope.module, statement.name)!;
				const data = attempt(() => helperOps(body!, calling!));
				if (!data.failed) return data.value;
				data.rollBack();
				const scripted = attempt(() =>
					scriptCallOf(fn, statement.arguments ?? [], scope, what),
				);
				if (scripted.value && !scripted.failed) return [scripted.value];
				scripted.rollBack();
			}
			if (method && scriptCalls) {
				const data = attempt(() => helperOps(body!, calling));
				if (!data.failed) return data.value;
				data.rollBack();
				const scripted = attempt(() => scriptMethodCallOf(method, statement.arguments ?? [], scope, what));
				if (scripted.value && !scripted.failed) return [scripted.value];
				scripted.rollBack();
			}
			return helperOps(body, calling);
		}
		if (statement.path && statement.path.length > 0) {
			const object = scope.objects.get(statement.target);
			const field = statement.path.length === 1 ? statement.path[0]! : undefined;
			const cell =
				field === undefined
					? undefined
					: object?.kind === 'fields'
						? object.cells.get(field)
						: object?.kind === 'instance'
							? (() => {
									const found = object.instance.fields.get(field);
									return found?.kind === 'cell' ? found.cell : undefined;
								})()
							: undefined;
			// `field.value = text` on a text field's element: its text, as the web's property write sets it.
			if (
				!cell &&
				field === 'value' &&
				(scope.args.has(statement.target) || !scope.objects.has(statement.target))
			) {
				const mark = diagnostics.length;
				const target = exprOf({ kind: 'read', name: statement.target }, what, scope);
				const element = elementOf(target);
				const node = element !== undefined ? nodeById().get(element) : undefined;
				if (
					node?.kind === 'element' &&
					TEXT_ENTRY.has(node.element) &&
					!isTicked(element!) &&
					node.attributes?.['type'] !== 'hidden'
				) {
					if (node.row) {
						refuse(
							`${what} writes the text of a field in a @for row, which a native build cannot name yet`,
							span,
						);
						return [];
					}
					const value = exprOf(statement.value, what, scope);
					return value ? [{ op: 'fieldText', node: element!, value }] : [];
				}
				if (target && 'literal' in target && target.literal === null) return [];
				diagnostics.length = mark;
			}
			if (!cell) {
				refuse(
					`${what} assigns \`${statement.target}.${statement.path.join('.')}\`, which is not a field of state`,
					span,
				);
				return [];
			}
			const value = exprOf(statement.value, what, scope);
			return value ? [{ op: 'assign', cell, value }] : [];
		}
		const cell = cellOf(statement.target, scope);
		if (!cell) {
			refuse(
				`${what} assigns \`${statement.target}\`, which is not state of this component`,
				span,
			);
			return [];
		}
		const value = exprOf(statement.value, what, scope);
		return value ? [{ op: 'assign', cell, value }] : [];
	}

	/** `navigate('/orders/42', { replace: true })`: a path fixed at build time, resolved against the app's routes. */
	function navigateOps(
		args: ReadonlyArray<SemanticExpression>,
		what: string,
		span: SourceSpan | undefined,
	): NativeOp[] {
		const [href, settings] = args;
		const path =
			href?.kind === 'literal' && typeof href.value === 'string' ? href.value : undefined;
		const replace =
			settings === undefined
				? false
				: settings.kind === 'object' &&
					  settings.entries.every(
							([name, value]) =>
								name === 'replace' &&
								value.kind === 'literal' &&
								typeof value.value === 'boolean',
					  )
					? settings.entries.some(
							([, value]) => value.kind === 'literal' && value.value === true,
						)
					: undefined;
		if (path === undefined || replace === undefined || args.length > 2) {
			refuse(
				`${what} calls navigate() with a path or options this build cannot fix at build time`,
				span,
			);
			return [];
		}
		const { path: pathname, search } = splitHref(path);
		const matched =
			options.resolvePath?.(pathname) ??
			(options.notFound && inApp(pathname)
				? { pattern: options.notFound, params: {} }
				: undefined);
		if (!matched) {
			refuse(`${what} navigates to ${path}, which is not a route of this app`, span);
			return [];
		}
		const route = linkRoute(matched.pattern, matched.params, span);
		return route && route !== NO_ROUTE
			? [
					{
						op: 'navigate',
						...route,
						...(search ? { search } : {}),
						...(replace ? { replace: true as const } : {}),
					},
				]
			: [];
	}

	const rootObjects = instanceObjects(rootModule, root.componentName, '');
	const TOP: Scope = {
		...enterComponent(
			rootModule,
			root.componentName,
			'',
			new Map<string, Prop>(
				options.route
					? [
							['params', { kind: 'value', expr: { route: 'params' } }],
							['url', { kind: 'value', expr: { route: 'url' } }],
						]
					: [],
			),
			new Map(),
			true,
		),
		deviceObjects: rootObjects.byName,
	};
	lowerChunk(rootChunk, null, {}, TOP);
	// As `document.title` reads the document's first <title>, the first one in the page is the screen's; none shows in the page.
	const titles = nodes.filter((node) => node.kind === 'element' && node.element === 'title');
	let title: NativeTextPart[] | undefined;
	for (const [index, element] of titles.entries()) {
		const inside = nodes.filter((node) => node.parent === element.id);
		const span = nodeSpans.get(element.id);
		if (index === 0) {
			if (element.arm || element.row)
				refuseAs('title', 'a <title> inside an @if arm or a @for row', span);
			if (inside.some((node) => node.kind !== 'text'))
				refuseAs('title', 'a <title> holding something other than text', span);
			title = inside.flatMap((node) => (node.kind === 'text' ? node.parts : []));
		}
		if (events.some((event) => event.host === element.id))
			refuseAs('title', 'a <title> with an event handler', span);
		const removed = new Set([element.id, ...inside.map((node) => node.id)]);
		nodes.splice(0, nodes.length, ...nodes.filter((node) => !removed.has(node.id)));
	}
	// An element flows in its parent's text only when all it holds flows too and it needs no view of its own.
	const handled = new Set([...boundHandles.values()].flat());
	for (let index = nodes.length - 1; index >= 0; index--) {
		const node = nodes[index]!;
		if (node.kind !== 'element' || !node.defaultStyle?.flow) continue;
		const own = (name: string) =>
			(node.attributes && name in node.attributes) ||
			node.bindings?.some((binding) => 'attribute' in binding && binding.attribute === name);
		const flows =
			!node.live &&
			!events.some((event) => event.host === node.id) &&
			!handled.has(node.id) &&
			!own('hidden') &&
			nodes.every(
				(child) =>
					child.parent !== node.id ||
					child.kind === 'text' ||
					(child.kind === 'element' && child.defaultStyle?.flow !== undefined),
			);
		if (flows) continue;
		const { flow: _flow, ...rest } = node.defaultStyle;
		const { defaultStyle: _style, ...plain } = node;
		nodes[index] = Object.keys(rest).length > 0 ? { ...plain, defaultStyle: rest } : plain;
	}
	rootObjects.own(0);
	// A backstop for markup nothing lowered: a refused @for or arm already says why its markup was not.
	if (
		!diagnostics.some((diagnostic) => diagnostic.severity === 'error') &&
		graph.markup.chunks.some((chunk) => chunk.kind !== 'template' && !lowered.has(chunk.id))
	)
		refuse('markup outside the root template, its @if arms and its @for rows');
	for (const event of graph.events)
		if (!loweredEvents.has(event.id))
			refuse(`the ${event.eventName} handler on an element this build does not show`);
	for (const [at, behavior] of graph.behaviors.entries())
		if (!loweredBehaviors.has(at))
			refuse(`the attach behavior \`${behavior.source}\` on an element this build does not show`);

	const rowOfNode = new Map(nodes.map((node) => [node.id, node.row]));
	// Parts an @if arm or a @for row shows join and leave while the app runs, which moves the places of the parts after them.
	for (const read of rosterReads) {
		const bound = boundHandles.get(read.key) ?? [];
		const byId = nodeById();
		if (bound.some((id) => byId.get(id)?.arm || byId.get(id)?.row))
			refuse(
				`${read.what} reads where a part stands among parts an @if arm or a @for row shows, which only the running app knows`,
			);
		else if (bound.indexOf(read.host) !== read.index)
			refuse(
				`${read.what} reads where a part stands among its family's parts before the part is bound`,
			);
	}
	for (const reference of handleReferences) {
		// An element in one @if arm names only the copies that can be shown beside it.
		const ids = reference.keys
			.flatMap((key) => (key === undefined ? [] : (boundHandles.get(key) ?? [])))
			.filter((id) => !excludes(id, reference.node));
		if (ids.length === 0) continue;
		const index = nodes.findIndex(
			(node) => node.id === reference.node && node.kind === 'element',
		);
		const node = nodes[index] as Extract<NativeNode, { kind: 'element' }>;
		// An element in a row names the same row's copy (`<id>@<key>`), as each web row mints its own ids.
		const parts: (string | NativeExpr)[] = [];
		for (const [position, id] of ids.entries()) {
			const row = rowOfNode.get(id);
			if (row && row !== node.row) {
				refuse(
					`the \`${reference.attribute}\` attribute of ${node.id} names an element inside a @for row it is not in`,
				);
				continue;
			}
			const rowKey = row && rowKeys.get(row);
			if (row && !rowKey) {
				refuse(
					`the \`${reference.attribute}\` attribute of ${node.id} names an element in a row of a @for keyed by its index`,
				);
				continue;
			}
			parts.push(`${position > 0 ? ' ' : ''}${id}${row ? '@' : ''}`);
			if (rowKey) parts.push(...rowKey);
		}
		const value: NativeExpr = parts.every((part) => typeof part === 'string')
			? { literal: parts.join('') }
			: { template: parts };
		nodes[index] = {
			...node,
			bindings: [...(node.bindings ?? []), { attribute: reference.attribute, value }],
		};
	}

	// A <label> with no `for` names the first labelable element inside it, as the web resolves the control it activates.
	{
		const byId = nodeById();
		const inside = (id: string, ancestor: string) => {
			for (let at = byId.get(id)?.parent; at; at = byId.get(at)?.parent)
				if (at === ancestor) return true;
			return false;
		};
		for (const [index, label] of nodes.entries()) {
			if (
				label.kind !== 'element' ||
				label.element !== 'label' ||
				label.attributes?.['for'] !== undefined ||
				label.bindings?.some(
					(binding) => 'attribute' in binding && binding.attribute === 'for',
				)
			)
				continue;
			const control = nodes.find(
				(node) =>
					node.kind === 'element' &&
					LABELABLE_ELEMENTS.has(node.element) &&
					!(node.element === 'input' && node.attributes?.['type'] === 'hidden') &&
					inside(node.id, label.id),
			);
			if (control === undefined || control.row !== label.row) continue;
			const rowKey = control.row && rowKeys.get(control.row);
			if (control.row && !rowKey) continue;
			const value: NativeExpr = rowKey
				? { template: [`${control.id}@`, ...rowKey] }
				: { literal: control.id };
			nodes[index] = {
				...label,
				bindings: [...(label.bindings ?? []), { attribute: 'for', value }],
			};
		}
	}

	// A tap lands on the innermost element that handles it, so a handler that reads `event.target` runs once per element a
	// part names inside its host (rows, triggers): the containment it asks about is the same for every element within one.
	lateLowering = true;
	for (const read of rosterCounts) settleRosterCount(read);
	// A handle read while rendering takes the element it is bound to, as the web's handle holds it by the time anything reads it.
	for (const { expr, key, plural, what } of deferredHandles) {
		const value = handleValue(key, plural, what);
		if (value !== null) Object.assign(expr, value);
	}
	// A state's first value is an element by its node id, as a handler reads one.
	for (const [index, cell] of cells.entries()) {
		if (!cell.seed || !mentionsElement(cell.seed)) continue;
		const converted = elementsAsIds(cell.seed);
		if ('misuse' in converted) refuse(`the first value of ${cell.name} reads ${converted.misuse}, which a native host has no meaning for yet`);
		else cells[index] = { ...cell, seed: converted.value as NativeExpr };
	}
	const extended = new Set(
		pendingHandlers.flatMap((pending) => (pending.after ? [pending.handler] : [])),
	);
	for (const { handler, event, scope, host, after } of pendingHandlers) {
		pressedTargetRead = false;
		tapRun = SEMANTIC_EVENTS[event.eventName] === 'activate';
		const ops = handlerOps(event, scope, handler.id, { target: host, currentTarget: host });
		handler.ops = after ? [...handler.ops, ...ops] : ops;
		if (after || !pressedTargetRead || SEMANTIC_EVENTS[event.eventName] !== 'activate')
			continue;
		if (extended.has(handler)) {
			refuse(
				`the handler on ${host} reads where a press landed, and a caller's callback spread onto ${host} runs after it`,
				event.handlerSpan,
			);
			continue;
		}
		const named = new Set([...boundHandles.values()].flat());
		// What a tap on each element runs; a tap on an element with no handler of its own reaches the nearest one around it.
		const runs = new Map<string, { readonly id: string; readonly spelled: string }>([
			[host, { id: handler.id, spelled: JSON.stringify(handler.ops) }],
		]);
		const reached = (node: string) => {
			const byId = nodeById();
			for (let at = byId.get(node)?.parent; at; at = byId.get(at)?.parent)
				if (runs.has(at)) return runs.get(at);
			return undefined;
		};
		for (const node of nodes) {
			if (
				node.kind !== 'element' ||
				node.id === host ||
				!named.has(node.id) ||
				!isWithin(node.id, host)
			)
				continue;
			// An element with a click handler of its own runs it first; the press then reaches this copy, as it bubbles.
			const ownPress = events.some(
				(other) => other.host === node.id && other.event === 'activate',
			);
			const pressed = { target: node.id, currentTarget: host };
			const marks = { diagnostics: diagnostics.length, cells: cells.length };
			const rollBack = () => {
				diagnostics.length = marks.diagnostics;
				for (const dropped of cells.splice(marks.cells)) cellIndex.delete(dropped.id);
			};
			// Lowered as the run it would reach, kept values and all: the same ops mean it needs no handler of its own.
			pressedRow = node.row;
			const around = ownPress ? undefined : reached(node.id);
			if (around) {
				const same =
					JSON.stringify(handlerOps(event, scope, around.id, pressed)) === around.spelled;
				rollBack();
				if (same) {
					pressedRow = undefined;
					continue;
				}
			}
			const id = `${handler.id}@${node.id}`;
			const ops = handlerOps(event, scope, id, pressed);
			pressedRow = undefined;
			// The same refusal once per tapped element says nothing new.
			const seen = new Set(
				diagnostics.slice(0, marks.diagnostics).map((diagnostic) => diagnostic.message),
			);
			diagnostics.splice(
				marks.diagnostics,
				diagnostics.length - marks.diagnostics,
				...diagnostics
					.slice(marks.diagnostics)
					.filter((diagnostic) => !seen.has(diagnostic.message)),
			);
			handlers.push({ id, ops });
			if (ownPress) continue;
			runs.set(node.id, { id, spelled: JSON.stringify(ops) });
			events.push({ host: node.id, event: 'activate', handler: id });
		}
		// The host's own run does nothing once the elements in it have theirs: it is not a control then.
		if (handler.ops.length === 0 && runs.size > 1) {
			events.splice(
				events.findIndex((entry) => entry.handler === handler.id),
				1,
			);
			handlers.splice(handlers.indexOf(handler), 1);
		}
	}
	tapRun = false;
	textareaDefaults();
	wireTicks();
	wireFieldsets();
	wireLinks();
	checkSelects();
	wireDetails();
	let lengthLimited = false;
	let numbered = false;
	let emailChecked = false;
	const forms = wireForms();
	// The runtime keeps a field's text from its edits, so a field whose text a handler reads reports each edit.
	for (const field of readFields)
		if (!events.some((event) => event.host === field && event.event === 'input')) {
			const handler = { id: `handler:${field}/edit`, ops: [] as NativeOp[] };
			events.push({ host: field, event: 'input', handler: handler.id });
			handlers.push(handler);
		}
	for (const handler of handlers) {
		if (mentionsElement(handler.ops)) {
			const converted = elementsAsIds(handler.ops);
			if ('misuse' in converted)
				refuse(
					`${handler.id} reads ${converted.misuse}, which a native host has no meaning for yet`,
				);
			else handler.ops = converted.value as NativeOp[];
		}
		if (mentionsBuildValue(handler.ops))
			refuse(
				`${handler.id} keeps a promise or an error whole, which a native host has no use for yet`,
			);
	}
	lateLowering = false;

	for (const op of dialogOps) {
		const bound = boundHandles.get(op.node) ?? [];
		const element = bound.length === 1 ? nodes.find((node) => node.id === bound[0]) : undefined;
		if (
			element?.kind !== 'element' ||
			element.element !== 'dialog' ||
			element.arm ||
			element.row
		) {
			refuse(
				`\`.${op.method}()\` on a handle that is not bound to exactly one <dialog> outside @if and @for`,
			);
			continue;
		}
		op.node = element.id;
	}

	// Dragon lays out one style assignment per combination of these: every cell a class reads, and every cell an attribute
	// Dragon receives per state reads (`[ui-open]`, `[hidden]`) whose values are all known: true/false, or strings.
	// A cell no handler writes keeps its first value, so it adds no assignment.
	const written = writesOf(handlers.flatMap((handler) => handler.ops));
	for (const cell of cells) if (cell.follows) written.add(cell.id);
	const assigned = new Map<string, NativeExpr[]>();
	// JavaScript can write any value, so a cell a script op may write has no domain known at build time.
	const scriptWritten = new Set<string>();
	const collectAssigned = (ops: ReadonlyArray<NativeOp>) => {
		for (const op of ops) {
			if (op.op === 'assign')
				assigned.set(op.cell, [...(assigned.get(op.cell) ?? []), op.value]);
			else if (op.op === 'if') {
				collectAssigned(op.whenTrue);
				collectAssigned(op.whenFalse);
			} else if (op.op === 'call' && op.after) collectAssigned(op.after.ops);
			else if (op.op === 'script') writesOf([op], scriptWritten);
		}
	};
	collectAssigned(handlers.flatMap((handler) => handler.ops));
	const changesOnlyByHandlers = (cell: NativeViewPayload['cells'][number]) =>
		!cell.storage && !cell.device && !cell.task && !cell.object && !cell.row && !cell.follows;
	/** A string cell's values when every one is known at build time: its first value, then each literal or unwritten cell assigned to it. */
	const stringDomain = (id: string): string[] | undefined => {
		const cell = cells[cellIndex.get(id) ?? -1];
		if (
			!cell ||
			typeof cell.initial !== 'string' ||
			!changesOnlyByHandlers(cell) ||
			scriptWritten.has(id)
		)
			return undefined;
		const values = [cell.initial];
		for (const value of assigned.get(id) ?? []) {
			const known =
				'literal' in value
					? value.literal
					: 'cell' in value &&
						  !written.has(value.cell) &&
						  changesOnlyByHandlers(cells[cellIndex.get(value.cell) ?? -1] ?? cell)
						? initialOf(value.cell)
						: undefined;
			if (typeof known !== 'string') return undefined;
			if (!values.includes(known)) values.push(known);
		}
		return values;
	};
	const styledDomains = new Map<string, string[]>();
	const styledCells = new Set<string>();
	// Cells whose value when the page opens the build cannot know (kept, device, async, clock), written by this page or not.
	const unknownAtBuild = new Set(
		cells.flatMap((cell) =>
			cell.storage || cell.device || cell.async || cell.task || cell.clock ? [cell.id] : [],
		),
	);
	// A row's state has a value per row, which one style assignment per combination of states cannot follow.
	const rowCells = new Set(cells.flatMap((cell) => (cell.row ? [cell.id] : [])));
	for (const node of nodes)
		if (node.kind === 'element')
			for (const binding of node.bindings ?? []) {
				if (!('attribute' in binding)) continue;
				if (binding.attribute === 'class') cellsOf(binding.value, styledCells);
				else if (
					NATIVE_PRESENCE_STYLE_ATTRIBUTES.has(binding.attribute) &&
					!node.row &&
					[...cellsOf(binding.value)].some(
						(cell) =>
							written.has(cell)
								? typeof initialOf(cell) !== 'boolean' && !stringDomain(cell)
								: unknownAtBuild.has(cell),
					)
				)
					// Present or absent by a test over written state no domain lists: Dragon lays the element out both ways, chosen as the test holds.
					styleCases.push({ id: nativeAttributeStyleCaseId(node.id, binding.attribute), value: binding.value });
				else if (isNativeStyleStateAttribute(binding.attribute))
					for (const cell of cellsOf(binding.value))
						if (written.has(cell) && typeof initialOf(cell) === 'boolean')
							styledCells.add(cell);
						else if (written.has(cell)) {
							const domain = stringDomain(cell);
							if (domain) {
								styledCells.add(cell);
								styledDomains.set(cell, domain);
							}
						}
			}
	// A cell a text reads, when every value it can hold is known: Dragon lays the text out at each value, so a longer string
	// is not drawn in the frame of the first one.
	for (const node of nodes)
		if (node.kind === 'text' && !node.row)
			for (const part of node.parts) {
				if ('text' in part) continue;
				for (const cell of 'cell' in part ? [part.cell] : cellsOf(part.expr))
					if (written.has(cell) && typeof initialOf(cell) === 'boolean')
						styledCells.add(cell);
					else if (written.has(cell) && stringDomain(cell)) styledCells.add(cell);
			}
	for (const id of styledCells)
		if (!styledDomains.has(id) && typeof initialOf(id) === 'string') {
			const domain = stringDomain(id);
			if (domain) styledDomains.set(id, domain);
		}

	if (pointerdownPrevented && events.some((event) => MOUSE_EVENTS.has(event.event)))
		refuse(
			'a pointerdown handler may call `preventDefault()`, which keeps back the mouse events this page listens for; a native build does not follow that yet',
		);

	// An async value another one reads runs wherever that one runs.
	for (let changed = true; changed; ) {
		changed = false;
		for (const reader of cells) {
			for (const binding of Object.values(reader.async?.bindings ?? {})) {
				if (!('cell' in binding)) continue;
				const index = cellIndex.get(binding.cell);
				const upstream = index === undefined ? undefined : cells[index];
				if (!upstream?.async) continue;
				const missing = reader.async!.boundaries.filter(
					(id) => !upstream.async!.boundaries.includes(id),
				);
				if (missing.length === 0) continue;
				cells[index!] = {
					...upstream,
					async: { ...upstream.async, boundaries: [...upstream.async.boundaries, ...missing] },
				};
				changed = true;
			}
		}
	}
	// An `attach` that ran as data with no cleanup has none to run: its cleanup event goes, as it never was.
	const kept = <T,>(list: T[], keep: (item: T) => boolean) => list.splice(0, list.length, ...list.filter(keep));
	kept(events, (event) => !unwrittenCleanups.has(event.handler));
	kept(handlers, (handler) => !unwrittenCleanups.has(handler.id));
	const script = buildScript();
	const readers = nativeReaders({ nodes, slots, styleCases, ...(title ? { title } : {}) });
	return done({
		version: NATIVE_VIEW_VERSION,
		component: root.componentName,
		...(options.route
			? { route: { pattern: options.route.pattern, params: options.route.params } }
			: {}),
		cells: cells.map((cell) => {
			// JSON writes Infinity and NaN as null: the cell carries where they were beside its first value.
			const { json, nonFinite } = nativeNonFiniteSplit(cell.initial);
			return {
				...cell,
				...(nonFinite.length > 0 ? { initial: json as NativeValue, nonFinite } : {}),
				...(armOfCell(cell) ? { arm: armOfCell(cell)! } : {}),
				...(styledCells.has(cell.id) && !rowCells.has(cell.id)
					? {
							styled: true as const,
							...(styledDomains.has(cell.id)
								? { domain: styledDomains.get(cell.id)! }
								: {}),
						}
					: {}),
				...(undefinedFirst.has(cell.id) && !cell.row && cell.initial === null
					? { unset: true as const }
					: {}),
				...(appCells.has(cell.id) ? { app: true as const } : {}),
			};
		}),
		nodes,
		events,
		handlers,
		...(title ? { title } : {}),
		...(slots.length > 0 ? { slots } : {}),
		...(styleCases.length > 0 ? { styleCases } : {}),
		...(objects.length > 0 ? { objects } : {}),
		...(forms.length > 0 ? { forms, valueMissing: NATIVE_VALUE_MISSING_BY_LOCALE } : {}),
		...(lengthLimited ? { tooLong: NATIVE_TOO_LONG_BY_LOCALE } : {}),
		...(numbered ? { numberMessages: NATIVE_NUMBER_MESSAGES_BY_LOCALE } : {}),
		...(emailChecked ? { typeMismatch: NATIVE_EMAIL_MISMATCH_BY_LOCALE } : {}),
		...(readers ? { readers } : {}),
		...(script ? { script } : {}),
		...(tapPoints ? { tapPoints: true as const } : {}),
		...(documentEvents ? { documentEvents: true as const } : {}),
	});

	/**
	 * A checkbox or radio button is pressed as on the web: the press ticks it, then its click handlers run, then (when the
	 * tick changed it) its input and change handlers. A radio button already checked only runs its click handlers.
	 */
	/**
	 * A `<details>` shows its first `<summary>` child, and its other children only while open: a cell holds whether it is
	 * open (its `open` attribute first), a press on the summary flips it after the summary's own click handler, and the
	 * summary reads it as expanded or collapsed. What a native build cannot keep per element yet is refused by name.
	 */
	function wireDetails() {
		for (const [index, node] of nodes.entries()) {
			if (node.kind !== 'element' || node.element !== 'details') continue;
			const span = nodeSpans.get(node.id);
			const where = `the <details> ${node.id}`;
			if (node.row) {
				refuse(
					`${where} sits inside a @for row, which keeps no open state per row yet`,
					span,
				);
				continue;
			}
			const bound = (name: string, of: typeof node) =>
				of.attributes?.[name] !== undefined ||
				(of.bindings ?? []).some(
					(binding) => 'attribute' in binding && binding.attribute === name,
				);
			if (
				node.bindings?.some(
					(binding) => 'attribute' in binding && binding.attribute === 'open',
				)
			) {
				refuse(
					`${where} binds \`open\`; a native build opens it from a press on its <summary>`,
					span,
				);
				continue;
			}
			if (bound('name', node)) {
				refuse(
					`${where} has \`name\`, an exclusive group a native build does not keep yet`,
					span,
				);
				continue;
			}
			const children = nodes.filter((child) => child.parent === node.id);
			const summaryAt = children.findIndex(
				(child) => child.kind === 'element' && child.element === 'summary',
			);
			if (summaryAt < 0) {
				refuse(
					`${where} has no <summary>, so the browser writes its label, which a native build does not yet`,
					span,
				);
				continue;
			}
			const summary = children[summaryAt] as Extract<NativeNode, { kind: 'element' }>;
			const cell = `details:${node.id}`;
			const open: NativeExpr = { cell };
			let ok = true;
			for (const child of children) {
				if (child === summary) continue;
				if (child.kind === 'element') {
					if (bound('hidden', child)) {
						refuse(
							`the <${child.element}> ${child.id} in ${where} has \`hidden\` of its own, which a native build does not combine with the details' yet`,
							nodeSpans.get(child.id),
						);
						ok = false;
					}
					continue;
				}
				if (
					child.kind === 'text' &&
					child.parts.every((part) => 'text' in part && part.text.trim() === '')
				)
					continue;
				refuse(
					`${child.kind === 'text' ? 'text' : `a ${child.kind}`} directly inside ${where}, outside an element a native build can hide while it is closed`,
					span,
				);
				ok = false;
			}
			const handler = events.find(
				(entry) => entry.host === summary.id && entry.event === 'activate',
			);
			const ops = handler
				? handlers.find((entry) => entry.id === handler.handler)?.ops
				: undefined;
			if (ops?.some((op) => mayPreventDefault.has(op))) {
				refuse(
					`the click handler on the <summary> ${summary.id} may call \`event.preventDefault()\` in JavaScript, which a phone cannot report before the toggle yet`,
					nodeSpans.get(summary.id),
				);
				ok = false;
			}
			if (!ok) continue;
			cells.push({
				id: cell,
				name: 'open',
				initial: node.attributes?.['open'] !== undefined,
			});
			const toggle: NativeOp = { op: 'assign', cell, value: { unary: '!', value: open } };
			if (ops) ops.push(toggle);
			else {
				const id = `toggle:${node.id}`;
				handlers.push({ id, ops: [toggle] });
				events.push({ host: summary.id, event: 'activate', handler: id });
			}
			const { attributes: written, ...rest } = node;
			const { open: _open, ...attributes } = written ?? {};
			nodes[index] = {
				...rest,
				...(Object.keys(attributes).length > 0 ? { attributes } : {}),
				bindings: [...(node.bindings ?? []), { attribute: 'open', value: open }],
			};
			for (const [at, child] of nodes.entries()) {
				if (child.kind !== 'element' || child.parent !== node.id) continue;
				nodes[at] = {
					...child,
					bindings: [
						...(child.bindings ?? []),
						child.id === summary.id
							? {
									attribute: 'aria-expanded',
									value: {
										if: open,
										whenTrue: { literal: 'true' },
										whenFalse: { literal: 'false' },
									},
								}
							: { attribute: 'hidden', value: { unary: '!', value: open } },
					],
				};
			}
		}
	}

	/**
	 * A `<select>` is a pop-up list of its `<option>`s, one chosen. What a native build does not draw or run yet is refused
	 * by name: a list box (`multiple`, `size`), a select whose choice a binding sets, handlers on either element other
	 * than a select's `change` (run with the new value when a person picks another option), and anything but text inside
	 * an option or options inside a select.
	 */
	/**
	 * A disabled `<fieldset>` disables every form control inside it but those in its first `<legend>`, as the web does: each
	 * such control's `disabled` follows its own value or the fieldset's, which the hosts and the form data already read.
	 */
	function wireFieldsets() {
		const disabledOf = (
			node: Extract<NativeNode, { kind: 'element' }>,
		): NativeExpr | undefined => {
			if (node.attributes?.['disabled'] !== undefined) return { literal: true };
			const bound = node.bindings?.find(
				(binding) => 'attribute' in binding && binding.attribute === 'disabled',
			);
			return bound?.value;
		};
		for (const fieldset of nodes) {
			if (fieldset.kind !== 'element' || fieldset.element !== 'fieldset') continue;
			const off = disabledOf(fieldset);
			if (!off) continue;
			const legend = nodes.find(
				(node) =>
					node.kind === 'element' &&
					node.element === 'legend' &&
					node.parent === fieldset.id,
			);
			for (const [index, node] of nodes.entries()) {
				if (
					node.kind !== 'element' ||
					!CONTROL_ELEMENTS.has(node.element) ||
					node.id === fieldset.id
				)
					continue;
				if (!isWithin(node.id, fieldset.id) || (legend && isWithin(node.id, legend.id)))
					continue;
				if (node.attributes?.['disabled'] !== undefined) continue;
				const own = disabledOf(node);
				const value: NativeExpr = own ? { logical: '||', left: own, right: off } : off;
				const bindings = (node.bindings ?? []).filter(
					(binding) => !('attribute' in binding && binding.attribute === 'disabled'),
				);
				nodes[index] =
					'literal' in value && value.literal === true
						? { ...node, attributes: { ...node.attributes, disabled: '' } }
						: { ...node, bindings: [...bindings, { attribute: 'disabled', value }] };
			}
		}
	}

	/**
	 * A plain `<a href>` to one of the app's pages navigates in place, as a <Link> does on the web: a fixed path the
	 * router matches opens that route. An anchor with a press of its own, or one to another site, is left as it is.
	 */
	function wireLinks() {
		if (!options.resolvePath) return;
		for (const node of nodes) {
			if (node.kind !== 'element' || node.element !== 'a') continue;
			if (events.some((event) => event.host === node.id && event.event === 'activate'))
				continue;
			const linked = linkedRoute(node);
			// A page that did not build: its links open the not-found page, or nothing, as a <Link>'s do.
			const route =
				linked && options.unbuilt?.has(linked.route)
					? options.notFound
						? { route: options.notFound, params: {} }
						: NO_ROUTE
					: linked;
			if (!route || route === NO_ROUTE) continue;
			const handler = `handler:${node.id}/link`;
			events.push({ host: node.id, event: 'activate', handler });
			handlers.push({ id: handler, ops: [{ op: 'navigate', ...route }] });
		}
	}

	/** The app route an anchor's href opens: a fixed path the router matches, or one built while rendering that `pathRoute` places. */
	function linkedRoute(
		node: Extract<NativeNode, { kind: 'element' }>,
	): { route: string; params: Record<string, string | NativeExpr>; search?: string } | null {
		const bound = node.bindings?.find(
			(binding) => 'attribute' in binding && binding.attribute === 'href',
		);
		if (bound) {
			// An href pathRoute cannot place keeps no action, as it had: the refusal is for a <Link>, which promises navigation.
			const placed = attempt(() => pathRoute(bound.value, undefined));
			if (placed.failed || !placed.value) {
				placed.rollBack();
				return null;
			}
			return placed.value;
		}
		const href = node.attributes?.['href'];
		if (href === undefined || !href.startsWith('/') || href.startsWith('//')) return null;
		// A fragment may name a place on this page, which a phone does not scroll to; a query opens the page with it.
		if (href.includes('#')) return null;
		const { path, search } = splitHref(href);
		const matched = options.resolvePath!(path);
		return matched
			? { route: matched.pattern, params: { ...matched.params }, ...(search ? { search } : {}) }
			: null;
	}

	function checkSelects() {
		const byId = nodeById();
		for (const node of nodes) {
			if (node.kind !== 'element') continue;
			const span = nodeSpans.get(node.id);
			const where = `the <${node.element}> ${node.id}`;
			if (node.element === 'select' || node.element === 'option')
				for (const pending of pendingHandlers)
					if (
						pending.host === node.id &&
						!(
							node.element === 'select' &&
							(pending.event.eventName === 'change' ||
								SELECT_EVENTS.has(pending.event.eventName))
						)
					)
						refuse(
							`the ${pending.event.eventName} handler on ${where}, which a native build does not run yet`,
							pending.event.handlerSpan,
						);
			if (node.element === 'select') {
				if (node.row)
					refuse(
						`${where} sits inside a @for row, which a native build does not draw yet`,
						span,
					);
				for (const name of ['multiple', 'size'])
					if (
						node.attributes?.[name] !== undefined ||
						node.bindings?.some(
							(binding) => 'attribute' in binding && binding.attribute === name,
						)
					)
						refuse(
							`${where} has \`${name}\`, a list box a native build does not draw yet`,
							span,
						);
				if (
					node.bindings?.some(
						(binding) => 'attribute' in binding && binding.attribute === 'value',
					)
				) {
					// Each option already follows the bound value through its `selected`, as the server marks it: that is the whole choice.
					const options = nodes.filter(
						(other) =>
							other.kind === 'element' &&
							other.element === 'option' &&
							other.parent === node.id,
					);
					const followed =
						options.length > 0 &&
						options.every(
							(option) =>
								option.kind === 'element' &&
								option.bindings?.some(
									(binding) =>
										'property' in binding && binding.property === 'selected',
								),
						);
					if (!followed)
						refuse(
							`${where} binds \`value\`; a native build chooses an option through its \`selected\``,
							span,
						);
					else {
						const at = nodes.indexOf(node);
						const rest = node.bindings.filter(
							(binding) => !('attribute' in binding && binding.attribute === 'value'),
						);
						const { bindings: _bindings, ...plain } = node;
						nodes[at] = rest.length > 0 ? { ...plain, bindings: rest } : plain;
					}
				}
				continue;
			}
			const parent = node.parent === null ? undefined : byId.get(node.parent);
			const inSelect = parent?.kind === 'element' && parent.element === 'select';
			if (node.element === 'option' && !inSelect)
				refuse(
					`${where} is not inside a <select>, which a native build does not show yet`,
					span,
				);
			else if (node.element !== 'option' && inSelect)
				refuse(
					`${where} sits inside a <select>, which a native build shows only <option>s of`,
					span,
				);
			else if (parent?.kind === 'element' && parent.element === 'option')
				refuse(
					`${where} sits inside an <option>, which a native build shows only text of`,
					span,
				);
		}
	}

	/** Whether the element `id` is an `<input type="range">`. */
	function isRange(id: string): boolean {
		const node = nodes.find((candidate) => candidate.id === id);
		return (
			node?.kind === 'element' &&
			node.element === 'input' &&
			node.attributes?.['type'] === 'range'
		);
	}

	/**
	 * A `<textarea>`'s text is its default value, as the web parses it: the field shows it, and follows it, until a person
	 * edits it. It becomes the field's `value` attribute, which the runtimes read as an `<input>`'s.
	 */
	function textareaDefaults() {
		for (const area of nodes) {
			if (area.kind !== 'element' || area.element !== 'textarea') continue;
			const inside = nodes.filter((node) => node.parent === area.id);
			if (inside.length === 0) continue;
			const [text, ...more] = inside;
			if (text?.kind !== 'text' || more.length > 0) {
				refuse(
					`the <textarea> ${area.id} holds more than one run of text, which the web reads as its text`,
				);
				continue;
			}
			nodes.splice(nodes.indexOf(text), 1);
			const at = nodes.indexOf(area);
			if (text.parts.every((part) => 'text' in part)) {
				const value = text.parts.map((part) => ('text' in part ? part.text : '')).join('');
				nodes[at] = { ...area, attributes: { ...area.attributes, value } };
				continue;
			}
			const value: NativeExpr = {
				template: text.parts.map((part) =>
					'text' in part
						? part.text
						: {
								logical: '??' as const,
								left: 'cell' in part ? { cell: part.cell } : part.expr,
								right: { literal: '' },
							},
				),
			};
			nodes[at] = {
				...area,
				bindings: [...(area.bindings ?? []), { attribute: 'value', value }],
			};
		}
	}

	function wireTicks() {
		for (const node of nodes) {
			if (
				node.kind !== 'element' ||
				(node.element !== 'input' && node.element !== 'textarea')
			)
				continue;
			const own = pendingHandlers.filter((pending) => pending.host === node.id);
			if (!isTicked(node.id)) {
				for (const pending of own) {
					if (pending.event.eventName !== 'change') continue;
					// A range's change runs when it is let go after its value moved.
					const at = events.findIndex((entry) => entry.handler === pending.handler.id);
					if (node.attributes?.['type'] === 'range' && at >= 0)
						events[at] = { ...events[at]!, event: 'commit' };
					// A file input's change runs once the picker hands back what was chosen.
					else if (node.attributes?.['type'] !== 'file')
						refuse(
							`the change handler on the <${node.element}> ${node.id}: a text field raises it when it loses focus, which a native build has no lowering for yet`,
							pending.event.handlerSpan,
						);
				}
				continue;
			}
			if (node.row) continue;
			for (const pending of own) {
				events.splice(
					events.findIndex((entry) => entry.handler === pending.handler.id),
					1,
				);
				handlers.splice(handlers.indexOf(pending.handler), 1);
			}
			const opsOf = (name: string) =>
				own
					.filter((pending) => pending.event.eventName === name)
					.flatMap((pending) => pending.handler.ops);
			const click = opsOf('click');
			const changed: NativeOp[] = [
				{ op: 'tick', node: node.id },
				...click,
				...opsOf('input'),
				...opsOf('change'),
			];
			const handler = {
				id: `handler:${node.id}/tick`,
				ops:
					node.attributes?.['type'] === 'radio'
						? [
								{
									op: 'if' as const,
									test: { checked: node.id },
									whenTrue: click,
									whenFalse: changed,
								},
							]
						: changed,
			};
			events.push({ host: node.id, event: 'activate', handler: handler.id });
			handlers.push(handler);
		}
	}

	/**
	 * Each form's fields and submit buttons, as the web finds them in tree order. A press on a submit button runs its own
	 * click ops and then submits; the return key in a text field submits as the web's implicit submission does.
	 */
	function wireForms(): NativeForm[] {
		const wired: NativeForm[] = [];
		const byId = nodeById();
		const attribute = (node: Extract<NativeNode, { kind: 'element' }>, name: string) =>
			node.attributes?.[name] !== undefined
				? 'static'
				: node.bindings?.some(
							(binding) => 'attribute' in binding && binding.attribute === name,
					  )
					? 'bound'
					: undefined;
		/** A GET form's action on another site, as the URL the web leaves for; undefined for this app's own or a bound one. */
		const externalAction = (
			form: Extract<NativeNode, { kind: 'element' }>,
		): string | undefined => {
			if (attribute(form, 'action') !== 'static' || attribute(form, 'method') === 'bound')
				return undefined;
			const method = form.attributes?.['method']?.trim().toLowerCase();
			if (method !== undefined && method !== 'get') return undefined;
			const action = form.attributes!['action']!.trim();
			// A scheme-relative action takes the page's scheme, which a site served over HTTPS gives it.
			if (!URL.canParse(action.startsWith('//') ? `https:${action}` : action))
				return undefined;
			const url = new URL(action.startsWith('//') ? `https:${action}` : action);
			return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
		};
		const handlerOf = (host: string, event: NativeViewPayload['events'][number]['event']) => {
			const entry = events.find(
				(candidate) => candidate.host === host && candidate.event === event,
			);
			return entry ? handlers.find((handler) => handler.id === entry.handler) : undefined;
		};
		const ensureHandler = (
			host: string,
			event: NativeViewPayload['events'][number]['event'],
			suffix: string,
		) => {
			const found = handlerOf(host, event);
			if (found) return found;
			const handler = { id: `handler:${host}/${suffix}`, ops: [] as NativeOp[] };
			events.push({ host, event, handler: handler.id });
			handlers.push(handler);
			return handler;
		};
		for (const form of nodes) {
			if (form.kind !== 'element' || form.element !== 'form') continue;
			const where = `the <form> ${form.id}`;
			if (form.row) {
				refuse(`${where} sits inside a @for row, which a native build does not submit yet`);
				continue;
			}
			const submit = handlerOf(form.id, 'submit');
			if (attribute(form, 'aria-busy') && submit)
				refuse(
					`${where} writes \`aria-busy\`, which Markless sets while its submit runs (MARKLESS_ASYNC_ARIA_BUSY_MANAGED)`,
				);
			if (attribute(form, 'novalidate') === 'bound')
				refuse(`${where} binds \`novalidate\`, which a native build reads only as written`);
			const fields: NativeForm['fields'][number][] = [];
			const submitters: string[] = [];
			const textFields: string[] = [];
			const ranges: string[] = [];
			const areas: string[] = [];
			/** Fields and submit buttons in an @if arm inside the form: they take part only while it shows them. */
			const armed = new Set<string>();
			for (const node of nodes) {
				if (node.kind !== 'element' || node.id === form.id || !isWithin(node.id, form.id))
					continue;
				const field = `the <${node.element}> ${node.id} in ${where}`;
				if (node.element === 'form') {
					refuse(`${field}, a form inside a form`);
					continue;
				}
				if (
					node.element !== 'input' &&
					node.element !== 'textarea' &&
					node.element !== 'button' &&
					node.element !== 'select'
				)
					continue;
				if (node.element === 'button' && node.attributes?.['type'] === 'button') continue;
				if (node.row !== form.row) {
					refuse(
						`${field} sits in a @for row of its form, which a native build does not submit yet`,
					);
					continue;
				}
				if (JSON.stringify(node.arm) !== JSON.stringify(form.arm)) armed.add(node.id);
				if (attribute(node, 'type') === 'bound') {
					refuse(
						`${field} binds its \`type\`, which a native build reads only as written`,
					);
					continue;
				}
				const type = node.element === 'textarea' ? undefined : node.attributes?.['type'];
				if (node.element === 'select') {
					for (const name of [...UNCHECKED_CONSTRAINTS, 'maxlength', 'required'])
						if (attribute(node, name))
							refuse(
								`${field} has \`${name}\`, which the web checks before a submit and no native host checks yet`,
							);
					fields.push({ node: node.id, kind: 'select' });
					continue;
				}
				if (node.element === 'button') {
					if (type === 'button') continue;
					if (type === 'reset') {
						refuse(
							`${field} is a reset button, which a native build has no lowering for yet`,
						);
						continue;
					}
					if (type !== undefined && type !== 'submit') continue;
					for (const name of SUBMITTER_OVERRIDES)
						if (attribute(node, name))
							refuse(
								`${field} has \`${name}\`, which says where the web sends the form; a phone app has no server to send it to`,
							);
					submitters.push(node.id);
					continue;
				}
				// A file input's files reach only a submit handler's JavaScript, its FormData, which a host sends as multipart.
				if (type === 'file') {
					if (!scriptSubmits.has(form.id))
						refuse(
							`${field} sends its chosen files with the form, which a native form sends only from a submit handler that runs as JavaScript`,
						);
					else if (attribute(node, 'required'))
						refuse(
							`${field} has \`required\`, which the web checks before a submit and no native host checks for a file yet`,
						);
					else fields.push({ node: node.id, kind: 'file' });
					continue;
				}
				const range = type === 'range';
				// A range's min, max and step only shape its value, which is always valid; they never stop a submit.
				for (const name of UNCHECKED_CONSTRAINTS)
					if (
						attribute(node, name) &&
						!(type === 'number' && NUMBER_CONSTRAINTS.has(name)) &&
						!(range && ['min', 'max', 'step'].includes(name))
					)
						refuse(
							`${field} has \`${name}\`, which the web checks before a submit and no native host checks yet`,
						);
				let kind: NativeFieldKind;
				if (type === undefined || TEXT_TYPES.has(type) || range) kind = 'text';
				else if (type === 'number') kind = 'number';
				else if (type === 'checkbox' || type === 'radio' || type === 'hidden') kind = type;
				// Any other type is refused where the element is lowered.
				else continue;
				if (kind === 'radio' && attribute(node, 'name') === 'bound')
					refuse(
						`${field} binds the \`name\` of a radio button, which a native build reads only as written`,
					);
				fields.push({ node: node.id, kind });
				if (node.element === 'textarea') {
					const wrap = attribute(node, 'wrap');
					if (
						wrap === 'bound' ||
						(wrap && node.attributes?.['wrap']?.toLowerCase() === 'hard')
					)
						refuse(
							`${field} has \`wrap\`, whose hard wrapping the web adds to the text it sends and no native host adds yet`,
						);
					if (attribute(node, 'dirname'))
						refuse(
							`${field} has \`dirname\`, which sends the text's direction with the form, and no native host sends it yet`,
						);
					// Its return key adds a line, so it blocks no implicit submission.
					areas.push(node.id);
					if (attribute(node, 'maxlength')) lengthLimited = true;
					continue;
				}
				// A range is no text field: it blocks no implicit submission and has no return key.
				if (range) ranges.push(node.id);
				if ((kind === 'text' || kind === 'number') && !range) {
					textFields.push(node.id);
					if (kind === 'text' && attribute(node, 'maxlength')) lengthLimited = true;
					if (type === 'email') emailChecked = true;
					if (kind === 'number') numbered = true;
				}
			}
			const opens = submit ? undefined : externalAction(form);
			if (!submit && !opens) {
				if (submitters.length > 0 || textFields.length === 1)
					refuse(
						`${where} has no onSubmit handler: the web sends it to its action and loads the answer (or sends a POST to an API route in place), and a phone app has no server or page to load`,
					);
				continue;
			}
			if (opens) {
				features.add(DEVICE_CALLS['browser.open'].feature);
				for (const submitter of submitters)
					if (
						attribute(
							byId.get(submitter) as Extract<NativeNode, { kind: 'element' }>,
							'name',
						)
					)
						refuse(
							`the submit button ${submitter} of ${where} has a \`name\`, which the web adds to the query a native build opens; leave it out`,
						);
			}
			if (submit) {
				if (!prevents(submit.ops))
					refuse(
						`the submit handler on ${where} does not call \`event.preventDefault()\` on every path before it awaits or returns: the web then sends the form to its action and loads a new page, which a phone app has no server or page for`,
					);
				submit.ops = withoutPrevent(submit.ops);
			}
			for (const submitter of submitters)
				ensureHandler(submitter, 'activate', 'submit').ops.push({
					op: 'submit',
					form: form.id,
					submitter,
				});
			const steady = textFields.filter((id) => !armed.has(id));
			if (textFields.length > 0 && submitters[0] !== undefined && armed.has(submitters[0]))
				refuse(
					`the first submit button of ${where} sits in an @if arm, so which button the return key presses follows what shows; a native build presses one it knows when it builds`,
				);
			else if (submitters.length === 0 && steady.length < 2 && textFields.length > 1)
				refuse(
					`${where} has text fields in an @if arm and no submit button, so whether the return key submits it follows how many show; a native build decides that when it builds`,
				);
			// The return key clicks the first submit button unless it is disabled; with none, it submits only a form with one text field.
			const implicit: NativeOp[] =
				submitters.length > 0
					? [
							{
								op: 'if',
								test: {
									binary: '===',
									left: attributeOf(submitters[0]!, 'disabled'),
									right: { literal: null },
								},
								whenTrue: [...handlerOf(submitters[0]!, 'activate')!.ops],
								whenFalse: [],
							},
						]
					: textFields.length === 1
						? [{ op: 'submit', form: form.id, submitter: null }]
						: [];
			// The runtime keeps each range's value from its moves, as each text field's text from its edits.
			for (const field of [...ranges, ...areas]) ensureHandler(field, 'input', 'edit');
			for (const field of textFields) {
				// The runtime keeps each field's text from its edits, so every text field reports them.
				ensureHandler(field, 'input', 'edit');
				if (implicit.length > 0)
					ensureHandler(field, 'enter', 'return').ops.push(...implicit);
			}
			wired.push({
				node: form.id,
				fields,
				submitters,
				...(opens ? { opens } : {}),
				...(form.attributes?.['novalidate'] !== undefined
					? { noValidate: true as const }
					: {}),
				...(submitters.some((submitter) =>
					attribute(
						byId.get(submitter) as Extract<NativeNode, { kind: 'element' }>,
						'aria-disabled',
					),
				)
					? { authoredAriaDisabled: true as const }
					: {}),
			});
		}
		return wired;
	}
}
