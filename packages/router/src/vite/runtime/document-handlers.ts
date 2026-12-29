export function documentHandlersMessage(what: string): string {
	return `MARKLESS_ROUTER_DOCUMENT_HANDLERS_UNSUPPORTED: ${what}, but the router serves only the document's HTML and never wires it in the browser, so the handler would never run. Put the handler on an element a page renders, for example in a layout component each page wraps its content in.`;
}

export const DOCUMENT_STORAGE_ADVICE =
	'Call storage() in a component your pages show, such as a theme button that puts the value in its class, and let the CSS read it from there: `:root:has(.theme.dark) { ... }`.';
