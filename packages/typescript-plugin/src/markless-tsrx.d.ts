// oxlint-disable-next-line typescript/triple-slash-reference -- an import would turn this global contract into a module
/// <reference path="./element-attribute-names.generated.d.ts" />
// oxlint-disable-next-line typescript/triple-slash-reference -- same global contract as above
/// <reference path="./global-event-types.generated.d.ts" />
declare namespace Markless {
	const elementBrand: unique symbol;

	interface Element {
		readonly [elementBrand]: true;
	}

	interface ElementClass {}

	type Child = Element | string | number | null | undefined | readonly Child[];
	type AttributeValue = string | number | boolean | undefined;
	/** An HTML integer attribute: a number, or the numeric string markup writes (`tabindex="0"`). */
	type NumericAttributeValue = number | `${number}`;
	/**
	 * An IDREF position that names exactly one element by id. An element() handle
	 * is valid here: the compiler resolves the relationship and the emitter mints
	 * the id, so the author never spells one. A plain string id still works for
	 * elements markless did not render.
	 */
	type SingleIdrefValue = AttributeValue | globalThis.Element;
	/**
	 * An IDREF position HTML defines as a space-separated LIST of ids, so a static
	 * array of handles names them all in the order written - one control described
	 * by both its error and its hint. `popovertarget` and `for` take exactly one
	 * id and keep SingleIdrefValue.
	 */
	type IdrefValue = SingleIdrefValue | readonly globalThis.Element[];
	type StyleValue = string | number | undefined;
	/**
	 * Named CSS properties from csstype (camelCase and hyphenated spellings) plus
	 * open `--custom` properties. Unknown property names are errors; escape via the
	 * string form `style="..."`. Values stay primitive so arrays and nested objects
	 * remain errors. Length properties accept bare numbers because the compiler
	 * appends `px` for unitful names.
	 */
	type CssProperties = import('csstype').Properties<string | number> &
		import('csstype').PropertiesHyphen<string | number>;
	type StyleObject = CssProperties & {
		[property: `--${string}`]: StyleValue;
	};
	type Cleanup = () => void;
	/**
	 * What a behavior returns to keep its library and follow its inputs in place.
	 * `update` is called with the new values of the outer call's arguments, in order,
	 * once per change, after the page has updated and before it paints; it hands those
	 * values to the library and must not write state. `cleanup` runs when the element
	 * is removed. Without `update`, a change runs `cleanup` and the whole behavior again.
	 */
	type BehaviorInPlace = {
		readonly update?: (...inputs: never[]) => unknown;
		readonly cleanup?: Cleanup;
	};
	type NativeElementBehavior<E extends globalThis.Element> = (
		element: E,
	) => void | Cleanup | BehaviorInPlace | Promise<void | Cleanup | BehaviorInPlace>;
	type EventWithCurrentTarget<Event, E extends globalThis.Element> = Omit<
		Event,
		'currentTarget'
	> & {
		readonly currentTarget: E;
	};
	type EventHandler<Event, E extends globalThis.Element> = (
		event: EventWithCurrentTarget<Event, E>,
	) => unknown;
	type OneOrMany<T> = T | readonly T[];

	/**
	 * Why the overlay primitive dismissed the topmost enlisted element: a person
	 * pressed Escape, or pressed outside it. `@markless/web` owns the strings -
	 * `OverlayDismissReason` in `src/fns/overlay.ts` is what builds the event - and
	 * this file restates rather than imports them because it is handed to a
	 * consumer's program as a root file, so every module it names must resolve from
	 * the plugin's own declared dependencies, which the runtime is not. The two
	 * spellings change together.
	 */
	type OverlayDismissReason = 'escape' | 'outside-press' | 'superseded';

	type OverlayDismissDetail = {
		readonly reason: OverlayDismissReason;
		/** The pointerdown's target for `outside-press`; the key is absent for `escape`. */
		readonly pressTarget?: globalThis.Element;
	};

	/**
	 * Events markless dispatches itself, which no DOM lib knows. They sit here
	 * rather than in `GlobalEventHandlersEventMap` so `onDismiss` on an element
	 * typechecks without also blessing `dismiss` for every `addEventListener` in a
	 * consumer's unrelated DOM code.
	 */
	type EventMap = {
		dismiss: CustomEvent<OverlayDismissDetail>;
		visible: VisibleEvent;
		idle: IdleEvent;
	};

	/** Fires once, the first time the element scrolls into view; `target` is the element. */
	type VisibleEvent = { readonly type: 'visible'; readonly target: globalThis.Element };
	/** Fires once, after the page has loaded and gone idle; `target` is the element. */
	type IdleEvent = globalThis.Event & { readonly type: 'idle'; readonly target: globalThis.Element };

	type ElementEventMap<E extends globalThis.Element> = GlobalEventHandlersEventMap &
		EventMap &
		(E extends HTMLMediaElement ? HTMLMediaElementEventMap : {}) &
		(E extends HTMLVideoElement ? HTMLVideoElementEventMap : {});

	/**
	 * One handler, or a list of them run in the order they are written:
	 * `onClick={[open, track]}`. Each entry is its own handler - its own reads,
	 * writes and sync policy - so nothing about standing second changes what it is.
	 * A handler that calls `stopImmediatePropagation()` ends the list.
	 *
	 * A handler a consumer passes through `{...rest}` MERGES with the one the part
	 * writes rather than replacing it, the way two listeners on one element behave
	 * on the platform.
	 *
	 * KNOWN GAP, and why it stays one: the slot type is the single-handler one,
	 * so the list form the compiler implements is legal to compile but not to
	 * typecheck. Separating the JSX attribute type from the part-prop type -
	 * `IntrinsicElements` reading an `OneOrMany` twin while `PropsOf` keeps the
	 * callable spelling - was tried and does not hold: the intrinsic attribute contract
	 * pins `PropsOf<Tag>` and `JSX.IntrinsicElements[Tag]` MUTUALLY assignable, and
	 * mutual assignability makes them the same type, so the array arm cannot live
	 * in one without reaching the other and making `onClick?.(event)` uncallable.
	 * The two requirements are in direct conflict; closing this needs an owner
	 * ruling on which of them gives, not another type shape. It is not a
	 * @markless/ui change: no family edit was needed to reach the conflict.
	 */
	type NativeEventAttributes<E extends globalThis.Element> = {
		[
			Name in keyof ElementEventMap<E> as Name extends string
				? `on${Capitalize<Name>}`
				: never
		]?: EventHandler<ElementEventMap<E>[Name], E>;
	} & {
		[
			Name in keyof ElementEventMap<E> & keyof EventNameWords as `on${EventNameWords[Name]}`
		]?: EventHandler<ElementEventMap<E>[Name], E>;
	};

	/**
	 * `onDocument<Event>` and `onWindow<Event>`: a listener on the document or the
	 * window that the element owns, for as long as the element is on the page. The
	 * names are the events that reach that target (`global-event-types.generated.d.ts`);
	 * `event.target` is wherever the event happened; `currentTarget` is the document
	 * or the window, as for a listener added there. Reach the owning element through
	 * an `element()` handle.
	 */
	type GlobalEventHandler<Event, Target> = (
		event: Event & { readonly currentTarget: Target },
	) => unknown;
	type GlobalEventAttributes = {
		[Name in DocumentEventType as `onDocument${Capitalize<Name>}`]?: GlobalEventHandler<
			DocumentEventMap[Name],
			Document
		>;
	} & {
		[Name in DocumentEventType & keyof EventNameWords as `onDocument${EventNameWords[Name]}`]?: GlobalEventHandler<
			DocumentEventMap[Name],
			Document
		>;
	} & {
		[Name in WindowEventType as `onWindow${Capitalize<Name>}`]?: GlobalEventHandler<
			WindowEventMap[Name],
			Window
		>;
	} & {
		[Name in WindowEventType & keyof EventNameWords as `onWindow${EventNameWords[Name]}`]?: GlobalEventHandler<
			WindowEventMap[Name],
			Window
		>;
	};

	/**
	 * The compiler lowercases the name after `on`, so `onKeyDown` binds `keydown`
	 * exactly as `onKeydown` does. Word boundaries are not derivable from the DOM
	 * event name, so the multi-word spellings are listed.
	 */
	type EventNameWords = {
		afterprint: 'AfterPrint';
		animationcancel: 'AnimationCancel';
		animationend: 'AnimationEnd';
		animationiteration: 'AnimationIteration';
		animationstart: 'AnimationStart';
		auxclick: 'AuxClick';
		beforeinput: 'BeforeInput';
		beforematch: 'BeforeMatch';
		beforeprint: 'BeforePrint';
		beforetoggle: 'BeforeToggle';
		beforeunload: 'BeforeUnload';
		canplay: 'CanPlay';
		canplaythrough: 'CanPlayThrough';
		compositionend: 'CompositionEnd';
		compositionstart: 'CompositionStart';
		compositionupdate: 'CompositionUpdate';
		contextlost: 'ContextLost';
		contextmenu: 'ContextMenu';
		contextrestored: 'ContextRestored';
		cuechange: 'CueChange';
		dblclick: 'DblClick';
		devicemotion: 'DeviceMotion';
		deviceorientation: 'DeviceOrientation';
		deviceorientationabsolute: 'DeviceOrientationAbsolute';
		dragend: 'DragEnd';
		dragenter: 'DragEnter';
		dragleave: 'DragLeave';
		dragover: 'DragOver';
		dragstart: 'DragStart';
		durationchange: 'DurationChange';
		enterpictureinpicture: 'EnterPictureInPicture';
		focusin: 'FocusIn';
		focusout: 'FocusOut';
		formdata: 'FormData';
		fullscreenchange: 'FullscreenChange';
		fullscreenerror: 'FullscreenError';
		gamepadconnected: 'GamepadConnected';
		gamepaddisconnected: 'GamepadDisconnected';
		gotpointercapture: 'GotPointerCapture';
		hashchange: 'HashChange';
		keydown: 'KeyDown';
		keypress: 'KeyPress';
		keyup: 'KeyUp';
		languagechange: 'LanguageChange';
		leavepictureinpicture: 'LeavePictureInPicture';
		loadeddata: 'LoadedData';
		loadedmetadata: 'LoadedMetadata';
		loadstart: 'LoadStart';
		lostpointercapture: 'LostPointerCapture';
		messageerror: 'MessageError';
		mousedown: 'MouseDown';
		mouseenter: 'MouseEnter';
		mouseleave: 'MouseLeave';
		mousemove: 'MouseMove';
		mouseout: 'MouseOut';
		mouseover: 'MouseOver';
		mouseup: 'MouseUp';
		orientationchange: 'OrientationChange';
		pagehide: 'PageHide';
		pagereveal: 'PageReveal';
		pageshow: 'PageShow';
		pageswap: 'PageSwap';
		pointercancel: 'PointerCancel';
		pointerdown: 'PointerDown';
		pointerenter: 'PointerEnter';
		pointerleave: 'PointerLeave';
		pointerlockchange: 'PointerLockChange';
		pointerlockerror: 'PointerLockError';
		pointermove: 'PointerMove';
		pointerout: 'PointerOut';
		pointerover: 'PointerOver';
		pointerrawupdate: 'PointerRawUpdate';
		pointerup: 'PointerUp';
		popstate: 'PopState';
		ratechange: 'RateChange';
		readystatechange: 'ReadyStateChange';
		rejectionhandled: 'RejectionHandled';
		scrollend: 'ScrollEnd';
		securitypolicyviolation: 'SecurityPolicyViolation';
		selectionchange: 'SelectionChange';
		selectstart: 'SelectStart';
		slotchange: 'SlotChange';
		timeupdate: 'TimeUpdate';
		touchcancel: 'TouchCancel';
		touchend: 'TouchEnd';
		touchmove: 'TouchMove';
		touchstart: 'TouchStart';
		transitioncancel: 'TransitionCancel';
		transitionend: 'TransitionEnd';
		transitionrun: 'TransitionRun';
		transitionstart: 'TransitionStart';
		unhandledrejection: 'UnhandledRejection';
		visibilitychange: 'VisibilityChange';
		volumechange: 'VolumeChange';
		waitingforkey: 'WaitingForKey';
	};

	/**
	 * What an `el=` list may hold: handles of either cardinality. A singular handle
	 * reads as `Element | undefined`, an array-typed one as `Element[]`, and both
	 * are legal entries in the same list.
	 */
	type ElementHandleList = readonly (
		| globalThis.Element
		| readonly globalThis.Element[]
		| undefined
	)[];

	type Attributes<E extends globalThis.Element> = {
		/**
		 * Runs code that owns this element, such as a chart or map library: `attach={chart(points)}`.
		 * The behavior gets the element and may return nothing, a cleanup function, or
		 * `{ update, cleanup }`. With `update`, a change to `points` calls `update(points)`
		 * and keeps the library; otherwise a change cleans up and runs the behavior again.
		 * It starts once the element is on screen, or earlier with `onIdle` or an event on the element.
		 */
		attach?: OneOrMany<NativeElementBehavior<E>>;
		/**
		 * Called just before Markless changes what is rendered in this element or inside
		 * it (text, attributes, rows, which `@if` branch shows) to match new state: the
		 * state is already new, the element still shows the old one. A change to `attach`
		 * inputs alone does not call it. What it returns is handed to `onAfterUpdate` for
		 * the same change. It must not write state.
		 */
		onBeforeUpdate?: (element: E) => unknown;
		/**
		 * Called right after Markless changed what is rendered in this element or inside
		 * it (text, attributes, rows, which `@if` branch shows), before the browser
		 * paints. A change to `attach` inputs alone does not call it. `snapshot` is what
		 * `onBeforeUpdate` returned for the same change, or `undefined`. It must not
		 * write state.
		 */
		onAfterUpdate?: (element: E, snapshot: any) => void;
		/**
		 * Called when Markless is about to remove this row of a keyed `@for`; the row is
		 * still on the page. If it returns a promise the row stays, inert, until that
		 * settles; otherwise it is removed at once. It must not write state.
		 */
		onBeforeRemove?: (element: E) => unknown;
		children?: Child;
		/**
		 * Cardinality is declared at the `element<T>()` call, not here, so this
		 * position accepts every shape a declaration can produce: a singular handle,
		 * an array-typed handle bound on an element the markup renders many times,
		 * and a LIST of handles - `el={[item.fieldEl, group.fieldEls]}` - which binds
		 * each of them on this one element under its own declaration's rules.
		 *
		 * A set may be declared with a WIDER element type than the tag it binds on:
		 * `element<HTMLElement[]>()` is one ordered collection spanning `<nav>`,
		 * `<button>` and `<a>`, and the runtime holds all three.
		 *
		 * Accepted unsoundness, deliberate and named: what this position wants is
		 * "any array whose element type is a SUPERTYPE of this tag's element", and
		 * TypeScript cannot express it. Array types are covariant, so any union that
		 * admits `readonly Element[]` - which the widened declaration requires -
		 * also admits `readonly HTMLButtonElement[]`. A `HTMLButtonElement[]` handle
		 * bound on a `<div>` therefore typechecks here and hands the author a div
		 * where their type promised a button. The narrow `readonly E[]` arm is kept
		 * first so the exact-match case still infers and completes as itself.
		 */
		el?: E | readonly E[] | ElementHandleList | undefined;
		/**
		 * Render this element above the rest of the UI, escaping clipping and
		 * stacking ancestors. Elevation only: no dismissal, focus, positioning,
		 * ARIA, or animation policy. The compiler requires a literal here -
		 * `overlay`, `overlay={true}`, or `overlay={false}` - because elevation is
		 * structural and never re-runs. Use `@if` to control whether the element
		 * exists.
		 */
		overlay?: boolean;
	};

	type GlobalAttributes = {
		accesskey?: string;
		autocapitalize?: string;
		autofocus?: boolean;
		class?: string;
		contenteditable?: boolean | 'true' | 'false' | 'plaintext-only';
		dir?: 'ltr' | 'rtl' | 'auto';
		draggable?: boolean | 'true' | 'false';
		enterkeyhint?: string;
		hidden?: boolean | 'until-found';
		id?: string;
		inert?: boolean;
		inputmode?: 'none' | 'text' | 'tel' | 'url' | 'email' | 'numeric' | 'decimal' | 'search';
		is?: string;
		itemid?: string;
		itemprop?: string;
		itemref?: string;
		itemscope?: boolean;
		itemtype?: string;
		lang?: string;
		nonce?: string;
		part?: string;
		popover?: 'auto' | 'hint' | 'manual' | string;
		role?: string;
		slot?: string;
		spellcheck?: boolean | 'true' | 'false';
		style?: string | StyleObject;
		tabindex?: NumericAttributeValue;
		title?: string;
		translate?: 'yes' | 'no';
		[key: `data-${string}`]: AttributeValue;
		/**
		 * IDREF positions (`aria-labelledby`, `aria-controls`, `aria-describedby`)
		 * accept an element() handle, which is why this is IdrefValue rather than
		 * AttributeValue. A pattern index signature cannot name exceptions, so the
		 * type is looser than the compiler: the compiler's IDREF_ATTRIBUTES set is
		 * the authority on which aria attributes actually resolve a handle.
		 */
		[key: `aria-${string}`]: IdrefValue;
	};

	type FormAttributes = {
		form?: string;
		formaction?: string;
		formenctype?: string;
		formmethod?: string;
		formnovalidate?: boolean;
		formtarget?: string;
		name?: string;
	};

	type AnchorAttributes = {
		download?: string | boolean;
		href?: string;
		hreflang?: string;
		media?: string;
		ping?: string;
		referrerpolicy?: ReferrerPolicy;
		rel?: string;
		target?: string;
		type?: string;
	};

	type LinkAttributes = AnchorAttributes & {
		/**
		 * `false` keeps the router from requesting this page before the click. Omit it
		 * and a link to one of your pages is requested early when the reader hovers it,
		 * or at idle when it is in view. `'intent'` fetches it early only on hover, focus
		 * or a press; `'viewport'` fetches it while it is in view.
		 */
		prefetch?: boolean | 'intent' | 'viewport';
		/** Fills the brackets of a route pattern `href`, as in `href="/blog/[slug]" params={{ slug }}`. */
		params?: Readonly<Record<string, unknown>>;
	};

	type ImageAttributes = {
		alt?: string;
		crossorigin?: 'anonymous' | 'use-credentials' | '';
		decoding?: 'async' | 'auto' | 'sync';
		fetchpriority?: 'high' | 'low' | 'auto';
		height?: NumericAttributeValue;
		ismap?: boolean;
		loading?: 'eager' | 'lazy';
		referrerpolicy?: ReferrerPolicy;
		sizes?: string;
		src?: string;
		srcset?: string;
		usemap?: string;
		width?: NumericAttributeValue;
	};

	type InputAttributes = FormAttributes & {
		accept?: string;
		alt?: string;
		autocomplete?: string;
		capture?: boolean | 'user' | 'environment';
		checked?: boolean;
		dirname?: string;
		disabled?: boolean;
		height?: NumericAttributeValue;
		// The third checkbox state. It is an IDL property rather than a content
		// attribute, so no HTML attribute list carries it.
		indeterminate?: boolean;
		list?: string;
		max?: string | number;
		maxlength?: NumericAttributeValue;
		min?: string | number;
		minlength?: NumericAttributeValue;
		multiple?: boolean;
		pattern?: string;
		placeholder?: string;
		popovertarget?: SingleIdrefValue;
		popovertargetaction?: 'hide' | 'show' | 'toggle';
		readonly?: boolean;
		required?: boolean;
		size?: NumericAttributeValue;
		src?: string;
		step?: string | number;
		type?: string;
		value?: string | number | readonly string[];
		width?: NumericAttributeValue;
	};

	type MediaAttributes = {
		autoplay?: boolean;
		controls?: boolean;
		crossorigin?: 'anonymous' | 'use-credentials' | '';
		loop?: boolean;
		muted?: boolean;
		preload?: 'none' | 'metadata' | 'auto' | '';
		src?: string;
	};

	/** Namespace declarations and XLink/XML attributes, which the SVG attribute list leaves to the XML specs. */
	type SvgAttributes = {
		xmlns?: string;
		'xmlns:xlink'?: string;
		'xlink:href'?: string;
		'xlink:title'?: string;
		'xml:lang'?: string;
		'xml:space'?: 'default' | 'preserve';
		'stroke-linecap'?: 'butt' | 'round' | 'square' | 'inherit';
		'stroke-linejoin'?: 'arcs' | 'bevel' | 'miter' | 'miter-clip' | 'round' | 'inherit';
	};

	type TableCellAttributes = {
		colspan?: NumericAttributeValue;
		/**
		 * A space-separated list of header cell ids. It stays a plain string rather
		 * than IdrefValue because the compiler's IDREF_ATTRIBUTES set does not carry
		 * it, so an element() handle written here would never resolve.
		 */
		headers?: string;
		rowspan?: NumericAttributeValue;
	};

	type TableHeaderAttributes = TableCellAttributes & {
		abbr?: string;
		scope?: 'row' | 'col' | 'rowgroup' | 'colgroup';
	};

	type ElementAttributes<E extends globalThis.Element> = GlobalAttributes &
		Attributes<E> &
		NativeEventAttributes<E> &
		GlobalEventAttributes;

	type TagNameSpecificAttributes<Tag extends PropertyKey> = Tag extends 'a'
		? LinkAttributes
		: Tag extends 'area'
			? AnchorAttributes
			: Tag extends 'audio'
				? MediaAttributes
				: Tag extends 'base'
					? { href?: string; target?: string }
					: Tag extends 'button'
						? FormAttributes & {
								disabled?: boolean;
								popovertarget?: SingleIdrefValue;
								popovertargetaction?: 'hide' | 'show' | 'toggle';
								type?: 'button' | 'reset' | 'submit';
								value?: string;
							}
						: Tag extends 'canvas'
							? { height?: NumericAttributeValue; width?: NumericAttributeValue }
							: Tag extends 'fieldset'
								? // `disabled` is what the native "disable every control inside" cascade reads.
									{ disabled?: boolean; form?: string; name?: string }
								: Tag extends 'form'
									? {
											action?: string;
											autocomplete?: string;
											enctype?: string;
											method?: string;
											name?: string;
											novalidate?: boolean;
											target?: string;
										}
									: Tag extends 'iframe'
										? {
												allow?: string;
												allowfullscreen?: boolean;
												height?: string | number;
												loading?: 'eager' | 'lazy';
												name?: string;
												referrerpolicy?: ReferrerPolicy;
												sandbox?: string;
												src?: string;
												srcdoc?: string;
												width?: string | number;
											}
										: Tag extends 'img'
											? ImageAttributes
											: Tag extends 'input'
												? InputAttributes
												: Tag extends 'label'
													? { for?: SingleIdrefValue }
													: Tag extends 'link'
														? AnchorAttributes & {
																as?: string;
																crossorigin?:
																	| ''
																	| 'anonymous'
																	| 'use-credentials';
																disabled?: boolean;
																sizes?: string;
															}
														: Tag extends 'meta'
															? {
																	charset?: string;
																	content?: string;
																	'http-equiv'?: string;
																	media?: string;
																	name?: string;
																	property?: string;
																}
															: Tag extends 'script'
																? {
																		src?: string;
																		type?: string;
																		async?: boolean;
																		defer?: boolean;
																		crossorigin?:
																			| ''
																			| 'anonymous'
																			| 'use-credentials';
																	}
																: Tag extends 'source'
																	? {
																			media?: string;
																			sizes?: string;
																			src?: string;
																			srcset?: string;
																			type?: string;
																		}
																	: Tag extends 'select'
																		? FormAttributes & {
																				disabled?: boolean;
																				multiple?: boolean;
																				required?: boolean;
																				size?: NumericAttributeValue;
																				value?:
																					| string
																					| readonly string[];
																			}
																		: Tag extends 'td'
																			? TableCellAttributes
																			: Tag extends 'th'
																				? TableHeaderAttributes
																				: Tag extends 'textarea'
																					? FormAttributes & {
																							cols?: NumericAttributeValue;
																							disabled?: boolean;
																							placeholder?: string;
																							readonly?: boolean;
																							required?: boolean;
																							rows?: NumericAttributeValue;
																							value?: string;
																						}
																					: Tag extends 'video'
																						? MediaAttributes & {
																								height?: NumericAttributeValue;
																								playsinline?: boolean;
																								poster?: string;
																								width?: NumericAttributeValue;
																							}
																						: Tag extends keyof SVGElementTagNameMap
																							? SvgAttributes
																							: {};

	/** HTML 4 attributes the list still carries that HTML moved to another element. */
	type MovedAttributeName<Tag extends PropertyKey> = Tag extends 'td' ? 'abbr' | 'scope' : never;

	type StandardAttributeName<Tag extends PropertyKey> = Tag extends keyof HTMLElementTagNameMap
		?
				| HtmlGlobalAttributeName
				| (Tag extends keyof HtmlAttributeNameByTag
						? Exclude<HtmlAttributeNameByTag[Tag], MovedAttributeName<Tag>>
						: never)
		: Tag extends keyof SVGElementTagNameMap
			?
					| SvgGlobalAttributeName
					| (Tag extends keyof SvgAttributeNameByTag ? SvgAttributeNameByTag[Tag] : never)
			: never;

	type TypedAttributes<Tag extends PropertyKey> = Tag extends keyof HTMLElementTagNameMap
		? ElementAttributes<HTMLElementTagNameMap[Tag]> & TagNameSpecificAttributes<Tag>
		: Tag extends keyof SVGElementTagNameMap
			? ElementAttributes<SVGElementTagNameMap[Tag]> & TagNameSpecificAttributes<Tag>
			: never;

	type CamelCaseAttributeSpelling<Tag extends PropertyKey> = Tag extends keyof HTMLElementTagNameMap
		?
				| HtmlGlobalCamelCaseAttributeName
				| (Tag extends keyof HtmlCamelCaseAttributeNameByTag ? HtmlCamelCaseAttributeNameByTag[Tag] : never)
		: Tag extends keyof SVGElementTagNameMap
			?
					| SvgGlobalCamelCaseAttributeName
					| (Tag extends keyof SvgCamelCaseAttributeNameByTag ? SvgCamelCaseAttributeNameByTag[Tag] : never)
			: never;

	type PlainAttributeValue<Tag extends PropertyKey> = Tag extends keyof HTMLElementTagNameMap
		? AttributeValue
		: string | number | undefined;

	/**
	 * Every standard attribute of the tag that the typed attributes above leave out, with a plain
	 * value, and the camelCase spelling of each real attribute, typed as that attribute.
	 */
	// Event handlers and Markless's own props are left out: no standard attribute shares their names.
	type TypedAttributeValues<Tag extends PropertyKey> = GlobalAttributes & TagNameSpecificAttributes<Tag>;

	type StandardAttributes<Tag extends PropertyKey> = {
		[Name in Exclude<
			StandardAttributeName<Tag> | CamelCaseAttributeSpelling<Tag>,
			keyof GlobalAttributes | keyof TagNameSpecificAttributes<Tag>
		>]?: Name extends keyof CamelCaseAttributeName
			? CamelCaseAttributeName[Name] extends keyof TypedAttributeValues<Tag>
				? TypedAttributeValues<Tag>[CamelCaseAttributeName[Name]]
				: PlainAttributeValue<Tag>
			: PlainAttributeValue<Tag>;
	};

	/** Every attribute, event handler, `attach` and `el` the tag accepts; `@markless/core` exports it as `PropsOf`. */
	type PropsOf<Tag extends IntrinsicTagName> = TypedAttributes<Tag> & StandardAttributes<Tag>;

	type IntrinsicTagName = keyof HTMLElementTagNameMap | keyof SVGElementTagNameMap;

	/** The attributes the router's `<Html>` writes onto the page's `<html>` element. */
	type HtmlAttributes = GlobalAttributes & StandardAttributes<'html'>;

	/** What @markless/router's Html and Link read from this contract. */
	interface RouterContract {
		readonly child: Child;
		readonly htmlAttributes: HtmlAttributes;
	}
	type IntrinsicElements = {
		[Tag in IntrinsicTagName]: PropsOf<Tag>;
	};

	/**
	 * Framework components authored in plain TypeScript (the router's Html and
	 * Link) pass their children through and return `unknown`, which fails the
	 * default JSX rule that a component must return a JSX element. Accept any
	 * function as a tag; prop checking still comes from its signature.
	 */
	type ElementType = IntrinsicTagName | ((props: never) => unknown);
}

declare module '@markless/typescript-plugin/jsx-runtime' {
	export namespace JSX {
		type Element = Markless.Element;
		type ElementClass = Markless.ElementClass;
		type ElementType = Markless.ElementType;
		interface ElementChildrenAttribute {
			children: unknown;
		}
		type IntrinsicElements = Markless.IntrinsicElements;
	}
}

declare module '@markless/typescript-plugin/jsx-dev-runtime' {
	export namespace JSX {
		type Element = Markless.Element;
		type ElementClass = Markless.ElementClass;
		type ElementType = Markless.ElementType;
		interface ElementChildrenAttribute {
			children: unknown;
		}
		type IntrinsicElements = Markless.IntrinsicElements;
	}
}
