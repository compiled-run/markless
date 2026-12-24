import { LINK_ATTRIBUTE, REPLACE_ATTRIBUTE, SCROLL_ATTRIBUTE } from './link-attributes.ts';
import { MARKLESS_ROUTER_RENDERED_EVENT } from './route-state.ts';
import type { FragmentHistoryState, FragmentHost } from './vite/entries/fragment-entry.ts';

export interface NavigateOptions {
	/** Replace the current history entry instead of adding one. */
	readonly replace?: boolean;
	/** `false` keeps the scroll position. */
	readonly scroll?: boolean;
}

/**
 * Navigates to `href` exactly as a click on `<Link href={href}>` would: a page of this app swaps in
 * place, anything else loads as a document. The address already shown reads its page again. The promise
 * resolves once the page the user ends up on is in place: when a later navigation replaces this one, once
 * that page is shown; when Back cancels it, at once. A navigation that loads a new document leaves this page,
 * so its promise never settles.
 * Runs in the browser only.
 */
export function navigate(href: string | URL, options: NavigateOptions = {}): Promise<void> {
	if (typeof document === 'undefined')
		throw new Error(
			'MARKLESS_ROUTER_NAVIGATE_SERVER: navigate() runs in the browser. Call it from an event handler or other browser code, not while the page renders on the server.',
		);
	const d = document;
	const w = d.defaultView ?? window;
	const url = new URL(href, d.baseURI);
	const from = addressOf(w);
	// The router takes the click the way it takes a Link's; the window's bubble listener runs after it.
	const anchor = d.createElement('a');
	anchor.href = url.href;
	anchor.hidden = true;
	anchor.setAttribute(LINK_ATTRIBUTE, '');
	if (options.replace) anchor.setAttribute(REPLACE_ATTRIBUTE, '');
	if (options.scroll === false) anchor.setAttribute(SCROLL_ATTRIBUTE, 'manual');
	let followed = false;
	const last = (event: Event) => {
		if (event.target !== anchor) return;
		followed = !event.defaultPrevented;
		event.preventDefault();
	};
	const click = new MouseEvent('click', {
		bubbles: true,
		cancelable: true,
		composed: true,
		button: 0,
	});
	w.addEventListener('click', last);
	d.body.append(anchor);
	try {
		anchor.dispatchEvent(click);
	} finally {
		anchor.remove();
		w.removeEventListener('click', last);
	}
	if (!followed)
		return new Promise((resolve) => {
			const settled = new AbortController();
			const settle = () => {
				settled.abort();
				resolve();
			};
			d.addEventListener(MARKLESS_ROUTER_RENDERED_EVENT, settle, { signal: settled.signal });
			// Back to the entry of the page still shown cancels the navigation, and no page renders.
			if ((w.history.state as FragmentHistoryState)?.__marklessFragment)
				w.addEventListener(
					'popstate',
					() => {
						const shown = (d as FragmentHost).__marklessFragmentNav?.shown;
						if (addressOf(w) === (shown ?? from)) settle();
					},
					{ signal: settled.signal },
				);
		});
	const inPage = url.hash !== '' && withoutHash(url.href) === withoutHash(w.location.href);
	if (options.replace) w.location.replace(url.href);
	else w.location.assign(url.href);
	return inPage ? Promise.resolve() : new Promise(() => {});
}

const addressOf = (w: Window) => w.location.pathname + w.location.search;

function withoutHash(href: string): string {
	const at = href.indexOf('#');
	return at === -1 ? href : href.slice(0, at);
}
