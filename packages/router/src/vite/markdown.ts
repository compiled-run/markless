import { extname, relative } from 'pathe';
import {
	createHastHandle,
	dropHandle,
	HastReader,
	materializeHastTree,
	serializeHandle,
	type HastNode,
} from 'satteri';
import { decodePath, parsePath, parseURL } from 'ufo';
import type { Plugin } from 'vite';
import { isPageModuleFile, normalizeRouteFileId } from '../route-manifest.ts';
import { routePartsFromHast, transformMdxRoute } from './mdx.ts';

/** Turns each `.md` page into a page module; every other `.md` file stays with Vite and the app's own plugins. */
export function markdownPagesPlugin(): Plugin {
	let root = '';
	return {
		name: 'markless-router:markdown-pages',
		enforce: 'pre',
		configResolved(config) {
			root = config.root;
		},
		transform: {
			order: 'pre',
			filter: { id: /\.md(?:$|\?)/ },
			async handler(code, id) {
				if (!isMarkdownPage(id, root)) return;
				return { code: await transformMarkdownPage(code, id), map: null };
			},
		},
	};
}

/** Whether `id` asks for a `.md` page as the router does: bare, or with only the router's own queries. */
export function isMarkdownPage(id: string, root: string): boolean {
	const file = decodePath(parseURL(id).pathname);
	return (
		extname(file) === '.md' &&
		isPageModuleFile(normalizeRouteFileId(relative(root, file))) &&
		[...new URLSearchParams(parsePath(id).search).keys()].every((key) =>
			key.startsWith('markless-'),
		)
	);
}

export async function transformMarkdownPage(source: string, id: string): Promise<string> {
	const nodes = markdownNodes(source);
	if (nodes.some(holdsTemplate))
		throw new Error(
			`Markless Router: remove the \`<template>\` from this page. A Markdown page cannot keep what is inside one. (${decodePath(parseURL(id).pathname)})`,
		);
	return transformMdxRoute(source, id, {
		imports: [],
		specifiers: new Map(),
		components: [],
		parts: routePartsFromHast(nodes, { id, components: [], importedComponents: new Map() }),
	});
}

function markdownNodes(source: string): readonly HastNode[] {
	const handle = createHastHandle(source, { rawHtml: true });
	try {
		const root = materializeHastTree(new HastReader(serializeHandle(handle)));
		return 'children' in root ? root.children : [];
	} finally {
		dropHandle(handle);
	}
}

// The parser keeps a <template> element but drops its content.
function holdsTemplate(node: HastNode): boolean {
	return (
		(node.type === 'element' && node.tagName === 'template') ||
		('children' in node && node.children.some(holdsTemplate))
	);
}
