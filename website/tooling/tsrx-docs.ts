// Hover docs for the TSRX tokens in the site's code samples; tsrx-docs.test.ts pins each fact it can check.

export type TokenDoc = {
	/** Short label for what kind of thing the token is. */
	readonly kind: string;
	/** One or two plain sentences saying what it does. */
	readonly doc: string;
};

/** Tokens written with a leading `@`: the constructs built into TSRX. */
export const CONSTRUCT_DOCS: Readonly<Record<string, TokenDoc>> = {
	'@{': {
		kind: 'Statement container',
		doc: 'Holds instructions: setup lines, then the element to show.',
	},
	'@if': {
		kind: 'Conditional',
		doc: 'Shows its block while the test is true.',
	},
	'@else': {
		kind: 'Fallback branch',
		doc: 'Shows its block when the @if test is false.',
	},
	'@else if': {
		kind: 'Chained conditional',
		doc: 'Another test, tried when the ones before it were false.',
	},
	'@for': {
		kind: 'List',
		doc: 'Shows its block once per item. It needs a key.',
	},
	'@empty': {
		kind: 'Empty list branch',
		doc: 'Shows when the list has no items.',
	},
	'@switch': {
		kind: 'Value match',
		doc: 'Shows the one @case that matches, or @default.',
	},
	'@case': {
		kind: 'Match branch',
		doc: 'Shows when the @switch value equals this one.',
	},
	'@default': {
		kind: 'Match fallback',
		doc: 'Shows when no @case matched.',
	},
	'@try': {
		kind: 'Async block',
		doc: 'Shows its block once the slow value is ready.',
	},
	'@pending': {
		kind: 'Waiting content',
		doc: 'Shows while the answer is still loading.',
	},
	'@catch': {
		kind: 'Failure content',
		doc: 'Shows when loading fails. @catch (error) gives you the error.',
	},
};

/** Explained only where prose names it: in a code sample every brace would carry the tip. */
const PROSE_DOCS: Readonly<Record<string, TokenDoc>> = {
	'{ }': {
		kind: 'Expression container',
		doc: 'Holds one value. The page shows its result.',
	},
};

/** How prose writes a construct when it differs from the token, keyed by the prose spelling. */
const PROSE_SPELLINGS: Readonly<Record<string, string>> = { '@{ }': '@{' };

/** The construct an inline code chip in prose names, or undefined when its text is not exactly one. */
export function constructInProse(text: string): string | undefined {
	const token = PROSE_SPELLINGS[text] ?? text;
	return Object.hasOwn(CONSTRUCT_DOCS, token) || Object.hasOwn(PROSE_DOCS, token) ? token : undefined;
}

/** Framework calls and element props that are worth explaining in a sample. */
export const IDENTIFIER_DOCS: Readonly<Record<string, TokenDoc>> = {
	state: {
		kind: 'Watched value',
		doc: 'Declares a variable the page watches. You read and assign it like any other variable, and the page keeps up.',
	},
	computed: {
		kind: 'Derived value',
		doc: 'Declares a value worked out from other values by a recipe, worked out again whenever one of them changes. Give it an async recipe and read it inside @try.',
	},
	shared: {
		kind: 'Shared definition',
		doc: 'State that belongs to the whole app. Any component can import it, read it and change it, and they all see the same values.',
	},
	storage: {
		kind: 'Saved value',
		doc: 'String state saved in the browser\'s localStorage, so it survives a reload. Each change also sets a data- attribute on <html> that your CSS can read.',
	},
	element: {
		kind: 'Element handle',
		doc: 'Creates a handle that el={…} points at an element. In handlers and attach the handle is that element, or undefined while it is not on the page.',
	},
	el: {
		kind: 'Element binding',
		doc: 'Points an element() handle at this element, so handlers and attach can reach it.',
	},
	style: {
		kind: 'Scoped styles',
		doc: 'A <style> block inside a component. The build gives the file its own class and adds it to every selector, so the rules reach only the elements this file renders.',
	},
	children: {
		kind: 'Content passed in',
		doc: 'The elements written between this component\'s tags. You can place them, wrap them or pass them on, but mapping, counting or indexing them stops the build.',
	},
	Html: {
		kind: 'Document root',
		doc: 'Stands in for the <html> tag in document.tsrx. The router writes the real <html> tag with the attributes you give Html, and adds the tags the page needs to your <head>.',
	},
	Link: {
		kind: 'Route link',
		doc: 'Renders a plain <a href>. Give it a route pattern and params, and the build writes the real address and checks it against your routes. A click swaps in the next page without a full reload.',
	},
	PageProps: {
		kind: 'Page props',
		doc: 'The props the router hands a page: params from the bracketed parts of the path, url, status, and http, the request and response, while the page is being made for a request.',
	},
	attach: {
		kind: 'Element setup',
		doc: 'Runs your function with this element, for setup like an observer. A function it returns runs when the element leaves the page. On an element that was already rendered in the page, it runs once the page is idle, or sooner if a handler on the element runs first. With onVisible, it waits until the element scrolls into view.',
	},
	onVisible: {
		kind: 'Visibility handler',
		doc: 'Runs once, the first time this element scrolls into view.',
	},
	onIdle: {
		kind: 'Idle handler',
		doc: 'Runs once, after the page has loaded and the browser is idle.',
	},
};

export const HANDLER_DOC: TokenDoc = {
	kind: 'Event handler',
	doc: 'Runs when this element gets the DOM event named after on, with the browser\'s own event object.',
};

/** The doc for one already-recognised token, or undefined if there is none. */
export function docForToken(token: string): TokenDoc | undefined {
	return (
		CONSTRUCT_DOCS[token] ??
		PROSE_DOCS[token] ??
		IDENTIFIER_DOCS[token] ??
		(/^on[A-Z][A-Za-z]*$/.test(token) ? HANDLER_DOC : undefined)
	);
}

/** Every token this module can explain, longest first so `@else if` wins over `@else`. */
export function knownTokens(): readonly string[] {
	return [...Object.keys(CONSTRUCT_DOCS), ...Object.keys(IDENTIFIER_DOCS)].sort(
		(left, right) => right.length - left.length,
	);
}

export function tooltipTitle(token: string, doc: TokenDoc): string {
	return `${token} · ${doc.kind}`;
}

export function tooltipLabel(token: string, doc: TokenDoc): string {
	return `${token}: ${doc.kind}. ${doc.doc}`;
}
