/**
 * Which nestings a browser takes apart while it reads a page, from "The rules for parsing tokens in HTML content"
 * (https://html.spec.whatwg.org/multipage/parsing.html#parsing-main-inbody and the table modes after it).
 */

/** An element the build cannot name. Nothing is said about what stands beyond it. */
export const UNKNOWN_ELEMENT = '';

const names = (list: string): ReadonlySet<string> => new Set(list.split(' '));

/** Start tags that close a `<p>` that is still open. */
const CLOSES_PARAGRAPH = names(
	'address article aside blockquote center dd details dialog dir div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr li listing main menu nav ol p plaintext pre search section summary table ul xmp',
);

const HEADINGS = names('h1 h2 h3 h4 h5 h6');

/** "Has an element in scope" looks no further than these; button scope adds `button`. */
const SCOPE_ENDS = names('applet caption html marquee object select table td template th');

const BUTTON_SCOPE_ENDS: ReadonlySet<string> = new Set([...SCOPE_ENDS, 'button']);

/** Where the list of active formatting elements gets a marker, so an `<a>` outside is not seen. */
const MARKERS = names('applet caption marquee object td template th');

/** The "special" elements, without `address`, `div` and `p`: a new `<li>`, `<dd>` or `<dt>` looks no further for an open one. */
const LIST_ITEM_ENDS = names(
	'applet area article aside base basefont bgsound blockquote body br button caption center col colgroup dd details dir dl dt embed fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 head header hgroup hr html iframe img input keygen li link listing main marquee menu meta nav noembed noframes noscript object ol param plaintext pre script search section select source style summary table tbody td template textarea tfoot th thead title tr track ul wbr xmp',
);

const DEFINITION_ITEMS = names('dd dt');
const LIST_ITEM = names('li');
const PARAGRAPH = names('p');
const LINK = names('a');
const BUTTON = names('button');
const FORM = names('form');
const TEMPLATE = names('template');

/** The elements a part of a table stands directly in. */
const TABLE_PARTS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
	['caption', names('table')],
	['colgroup', names('table')],
	['thead', names('table')],
	['tbody', names('table')],
	['tfoot', names('table')],
	['tr', names('tbody thead tfoot')],
	['td', names('tr')],
	['th', names('tr')],
	['col', names('colgroup')],
]);

/** These hold parts of a table only; anything else in them ends up in front of the table. */
const TABLE_FRAME = names('table thead tbody tfoot tr colgroup');

const ALLOWED_IN_TABLE_FRAME = names('script style template');

export type BrokenNesting = {
	/** Which of `outers` the browser does not keep the element in. */
	readonly outer: number;
	readonly rule:
		| 'paragraph'
		| 'heading'
		| 'list-item'
		| 'definition'
		| 'link'
		| 'button'
		| 'form'
		| 'table-part'
		| 'in-table';
};

/** The enclosing element, nearest first in `outers`, a browser would not keep `tag` in; undefined when it keeps it or that is not known. */
export function brokenNesting(
	tag: string,
	outers: ReadonlyArray<string>,
): BrokenNesting | undefined {
	const within = (
		rule: BrokenNesting['rule'],
		wanted: ReadonlySet<string>,
		ends: ReadonlySet<string>,
	): BrokenNesting | undefined => {
		const outer = outers.findIndex(
			(name) => wanted.has(name) || ends.has(name) || name === UNKNOWN_ELEMENT,
		);
		return wanted.has(outers[outer] ?? UNKNOWN_ELEMENT) ? { outer, rule } : undefined;
	};
	// Looked at before any other rule: with a form open, the browser drops the start tag wherever it stands.
	const form = tag === 'form' ? within('form', FORM, TEMPLATE) : undefined;
	if (form) return form;
	const parent = outers[0] ?? UNKNOWN_ELEMENT;
	const direct = directRule(tag, parent);
	if (direct) return { outer: 0, rule: direct };
	return (
		(tag === 'li' ? within('list-item', LIST_ITEM, LIST_ITEM_ENDS) : undefined) ??
		(DEFINITION_ITEMS.has(tag)
			? within('definition', DEFINITION_ITEMS, LIST_ITEM_ENDS)
			: undefined) ??
		(CLOSES_PARAGRAPH.has(tag)
			? within('paragraph', PARAGRAPH, BUTTON_SCOPE_ENDS)
			: undefined) ??
		(tag === 'a' ? within('link', LINK, MARKERS) : undefined) ??
		(tag === 'button' ? within('button', BUTTON, SCOPE_ENDS) : undefined)
	);
}

function directRule(tag: string, parent: string): BrokenNesting['rule'] | undefined {
	if (parent === UNKNOWN_ELEMENT) return undefined;
	const holders = TABLE_PARTS.get(tag);
	if (holders) return holders.has(parent) || parent === 'template' ? undefined : 'table-part';
	if (TABLE_FRAME.has(parent)) return ALLOWED_IN_TABLE_FRAME.has(tag) ? undefined : 'in-table';
	return HEADINGS.has(tag) && HEADINGS.has(parent) ? 'heading' : undefined;
}

/** What a browser puts between a part of a table and the element it was written in. */
export function impliedBetween(part: string, parent: string): string | undefined {
	if (part === 'tr') return parent === 'table' ? 'tbody' : undefined;
	if (part === 'col') return parent === 'table' ? 'colgroup' : undefined;
	if (part === 'td' || part === 'th')
		return parent === 'table' || TABLE_PARTS.get('tr')?.has(parent) ? 'tr' : undefined;
	return undefined;
}

/** One outer element for each way a browser can take a nesting apart, to find out what an element would break. */
export const OUTER_KINDS: ReadonlyArray<string> = [
	'p',
	'li',
	'dd',
	'h1',
	'a',
	'button',
	'form',
	'table',
	'tbody',
	'tr',
	'colgroup',
	'td',
	'div',
];

/** Elements whose content the browser does not read as elements of the page, or reads by rules of its own. */
export const OTHER_CONTENT: ReadonlySet<string> = names(
	'iframe math noembed noframes noscript script select style svg textarea title xmp',
);
