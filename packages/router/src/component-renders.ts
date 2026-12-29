import {
	createExternalDelegateStructureTokens,
	createExternalDelegateView,
} from '@markless/web/fns/external-delegate';
import { __marklessFolderHref } from './folder-href.ts';
import type { LinkProps } from './index.ts';
import {
	LINK_ATTRIBUTE,
	PREFETCH_ATTRIBUTE,
	PREFETCH_LINK_CHOICES,
	REPLACE_ATTRIBUTE,
	SCROLL_ATTRIBUTE,
	type PrefetchLinkChoice,
} from './link-attributes.ts';
import { HTML_ATTRIBUTES_SLOT } from './route-dom.ts';

// Set by the build to the folder the app is served in, '' at the site's root.
declare const __MARKLESS_PAGES_FOLDER__: string | undefined;

// How Html and Link render; attached to the components at runtime, kept out of their public types.
export const htmlRender = {
	renderSsr(
		props: {
			readonly children?: unknown;
			readonly [name: string]: unknown;
		} = {},
		renderContext?: { readonly [HTML_ATTRIBUTES_SLOT]?: Record<string, unknown> },
	) {
		const { children, ...attributes } = props;
		if (renderContext?.[HTML_ATTRIBUTES_SLOT])
			Object.assign(renderContext[HTML_ATTRIBUTES_SLOT], attributes);
		return { html: children == null ? '' : String(children), elementCount: 0 };
	},
};

type DelegateView = ReturnType<typeof createExternalDelegateView>;

export const linkRender = {
	renderCsr(props: LinkProps = {}): {
		root: HTMLAnchorElement;
		view: DelegateView;
		liveHostNodes: Map<string, HTMLAnchorElement>;
	} {
		const anchor = document.createElement('a');
		for (const [name, value] of linkAnchorAttributes(props)) {
			anchor.setAttribute(name, value);
		}
		anchor.innerHTML = linkChildrenHtml(props);
		return {
			root: anchor,
			view: linkExternalDelegateView(),
			liveHostNodes: new Map([['router:link', anchor]]),
		};
	},
	renderSsr(
		props: LinkProps = {},
		renderContext?: { readonly idPrefix?: string },
	): {
		html: string;
		elementCount: number;
		structureTokens: ReturnType<typeof createExternalDelegateStructureTokens>;
		view: DelegateView;
	} {
		const attributes = linkAnchorAttributes(props).map(([name, value]) =>
			value === '' ? name : `${name}="${escapeHtml(value)}"`,
		);

		return {
			html: `<a ${attributes.join(' ')}>${linkChildrenHtml(props)}</a>`,
			elementCount: 1,
			structureTokens: createExternalDelegateStructureTokens({
				hostNodeId: 'router:link',
				idPrefix: renderContext?.idPrefix,
				tagName: 'a',
			}),
			view: linkExternalDelegateView(),
		};
	},
};

function linkExternalDelegateView(): DelegateView {
	return createExternalDelegateView({
		eventName: 'click',
		hostNodeId: 'router:link',
		owner: 'router',
		tagName: 'a',
	});
}

function linkAnchorAttributes(props: LinkProps): Array<readonly [string, string]> {
	const attributes = new Map<string, string>();
	const input = props as Record<string, unknown>;

	for (const [name, value] of Object.entries(input)) {
		if (isLinkInternalProp(name)) continue;
		const attributeValue = linkAttributeValue(value);
		if (attributeValue !== undefined) attributes.set(name, attributeValue);
	}

	attributes.set('href', typeof props.href === 'string' ? hrefInFolder(props.href) : '#');
	attributes.set(LINK_ATTRIBUTE, '');
	if (props.replace) attributes.set(REPLACE_ATTRIBUTE, '');
	if (props.prefetch === false) attributes.set(PREFETCH_ATTRIBUTE, 'none');
	else if (PREFETCH_LINK_CHOICES.includes(props.prefetch as PrefetchLinkChoice))
		attributes.set(PREFETCH_ATTRIBUTE, props.prefetch as PrefetchLinkChoice);
	if (props.scroll === false) attributes.set(SCROLL_ATTRIBUTE, 'manual');
	return [...attributes];
}

// Written so that the build of an app served from the root leaves only `href`.
function hrefInFolder(href: string): string {
	return typeof __MARKLESS_PAGES_FOLDER__ === 'undefined' || __MARKLESS_PAGES_FOLDER__ === ''
		? href
		: __marklessFolderHref(__MARKLESS_PAGES_FOLDER__, href);
}

function isLinkInternalProp(name: string): boolean {
	return (
		name === 'children' ||
		name === 'params' ||
		name === 'prefetch' ||
		name === 'replace' ||
		name === 'scroll' ||
		name === '__marklessSsrCallbacks'
	);
}

function linkAttributeValue(value: unknown): string | undefined {
	if (value === true) return '';
	if (value === false || value == null) return undefined;
	if (typeof value === 'function' || typeof value === 'symbol') return undefined;
	return String(value);
}

function linkChildrenHtml(props: LinkProps): string {
	return props.children == null ? '' : String(props.children);
}

function escapeHtml(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}
