import { afterEach, expect, test, vi } from 'vitest';
import { PROTOCOL_EVENT_ACTION_KIND } from '@markless/web/fns/external-delegate';
import { createInlineResumerSource } from '../../web/src/inline/resumer.ts';
import { linkRender } from '../src/component-renders.ts';
import { LINK_ATTRIBUTE } from '../src/link-attributes.ts';

const documentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');

afterEach(() => {
	if (documentDescriptor) {
		Object.defineProperty(globalThis, 'document', documentDescriptor);
		return;
	}

	delete (globalThis as { document?: unknown }).document;
});

test('Link renders router anchors while preserving user attributes', () => {
	Object.defineProperty(globalThis, 'document', {
		configurable: true,
		value: {
			createElement(tagName: string) {
				return new FakeElement(tagName);
			},
		},
	});

	const props = {
		href: '/docs/getting-started',
		children: 'Docs <strong>now</strong>',
		class: 'nav-link',
		target: '_self',
		rel: 'author',
		'aria-current': 'page',
		'data-testid': 'docs-link',
		download: true,
		disabled: false,
		onClick: () => undefined,
		params: { slug: ['getting-started'] },
		prefetch: false,
		replace: true,
		scroll: false,
	};
	const output = linkRender.renderCsr(props);
	const root = output.root as unknown as FakeElement;

	expect(root.tagName).toBe('a');
	expect(root.getAttribute('href')).toBe('/docs/getting-started');
	expect(root.hasAttribute('data-markless-router-link')).toBe(true);
	expect(root.getAttribute('class')).toBe('nav-link');
	expect(root.getAttribute('target')).toBe('_self');
	expect(root.getAttribute('rel')).toBe('author');
	expect(root.getAttribute('aria-current')).toBe('page');
	expect(root.getAttribute('data-testid')).toBe('docs-link');
	expect(root.getAttribute('download')).toBe('');
	expect(root.hasAttribute('data-markless-router-replace')).toBe(true);
	expect(root.getAttribute('data-markless-router-scroll')).toBe('manual');
	expect(root.hasAttribute('disabled')).toBe(false);
	expect(root.hasAttribute('onClick')).toBe(false);
	expect(root.hasAttribute('params')).toBe(false);
	expect(root.hasAttribute('prefetch')).toBe(false);
	expect(root.getAttribute('data-markless-router-prefetch')).toBe('none');
	expect(root.innerHTML).toBe('Docs <strong>now</strong>');
	expect(output.view).toMatchObject({
		locators: [expect.objectContaining({ hostNodeId: 'router:link', index: 0 })],
		events: [
			{
				hostNodeId: 'router:link',
				eventName: 'click',
				symbolIds: [],
				action: {
					kind: PROTOCOL_EVENT_ACTION_KIND.externalDelegate,
					owner: 'router',
				},
			},
		],
	});

	const ssrOutput = linkRender.renderSsr(props);
	const ssr = ssrOutput.html;

	expect(ssr).toContain('href="/docs/getting-started"');
	expect(ssr).toContain('data-markless-router-link');
	expect(ssr).toContain('class="nav-link"');
	expect(ssr).toContain('aria-current="page"');
	expect(ssr).toContain('data-testid="docs-link"');
	expect(ssr).toContain('download');
	expect(ssr).toContain('data-markless-router-replace');
	expect(ssr).toContain('data-markless-router-scroll="manual"');
	expect(ssr).toContain('>Docs <strong>now</strong></a>');
	expect(ssr).not.toContain('params=');
	expect(ssr).not.toMatch(/\sprefetch=/);
	expect(ssr).toContain('data-markless-router-prefetch="none"');
	expect(ssr).not.toContain('onClick=');
	expect(ssrOutput.view).toEqual(output.view);
	expect(ssrOutput.structureTokens).toEqual([
		{ kind: 'element', hostNodeId: 'router:link', tagName: 'a' },
	]);
});

test('Link prefixes its SSR structure token for parent composition', () => {
	const output = linkRender.renderSsr({ href: '/docs', children: 'Docs' }, { idPrefix: 'c0:' });

	expect(output.structureTokens).toEqual([
		{ kind: 'element', hostNodeId: 'c0:router:link', tagName: 'a' },
	]);
});

test('a Link that renders itself adds the folder the app is served in', () => {
	const href = (written: string) => /href="([^"]*)"/.exec(linkRender.renderSsr({ href: written }).html)?.[1];
	expect(href('/teas')).toBe('/teas');
	vi.stubGlobal('__MARKLESS_PAGES_FOLDER__', '/shop');
	try {
		expect(['/teas', '/', 'https://example.com/teas', '#top'].map(href)).toEqual([
			'/shop/teas',
			'/shop/',
			'https://example.com/teas',
			'#top',
		]);
	} finally {
		vi.unstubAllGlobals();
	}
});

class FakeElement {
	readonly attributes = new Map<string, string>();
	innerHTML = '';

	constructor(readonly tagName: string) {}

	setAttribute(name: string, value: string): void {
		this.attributes.set(name, value);
	}

	getAttribute(name: string): string | null {
		return this.attributes.get(name) ?? null;
	}

	hasAttribute(name: string): boolean {
		return this.attributes.has(name);
	}
}

test('the inline resumer lets a router-prevented link click skip the wake by the router link attribute', () => {
	const source = createInlineResumerSource({
		debug: false,
		executionLog: 'never',
		graphSyncPolicy: false,
		resumeModuleUrl: '/build/resume.js',
		sharedGraphPolicy: false,
		syncPolicy: false,
	});

	expect(source).toContain(`a[href][${LINK_ATTRIBUTE}]`);
});
