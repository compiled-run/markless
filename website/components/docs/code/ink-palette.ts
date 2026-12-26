// An image reads prefers-color-scheme from the system, and WebKit ignores the page's theme; when they differ the site sets <html data-ink>.
import { parse } from '../../../../packages/compiler/node_modules/yuku-css/dist/index.js';
import { findAll, url } from '../../../../packages/compiler/node_modules/yuku-css/dist/ast.js';
import { INK_PALETTES, inkFile } from './ink-paths.ts';

type Span = { readonly start: number; readonly end: number };
type UrlNode = Span & { readonly value: string };
type Part = Span & { readonly type: string; readonly name?: string; readonly value?: unknown };
type Declared = Span & { readonly type: string; readonly property?: string; readonly value?: { readonly children: readonly Part[] } };
type Top = Span & { readonly type: string; readonly prelude?: Span; readonly block?: { readonly children: readonly Declared[] } };

// A shorthand repeated in the scope would reset the sizes and positions a later unscoped rule gives its layers.
const LAYERED: Readonly<Record<string, string>> = { background: 'background-image', mask: 'mask-image', '-webkit-mask': '-webkit-mask-image' };
const IMAGE_FUNCTIONS = new Set(['linear-gradient', 'radial-gradient', 'conic-gradient', 'repeating-linear-gradient', 'repeating-radial-gradient', 'repeating-conic-gradient', 'image-set', 'cross-fade', 'image', 'element']);

/** One image per comma-separated layer of a shorthand's value, `undefined` for a layer that names none. */
function layerImages(parts: readonly Part[]): (Part | undefined)[] {
	const layers: (Part | undefined)[] = [undefined];
	for (const part of parts) {
		if (part.type === 'Operator' && part.value === ',') layers.push(undefined);
		else if (part.type === 'Url' || (part.type === 'Function' && IMAGE_FUNCTIONS.has(part.name ?? ''))) layers[layers.length - 1] ??= part;
	}
	return layers;
}

const inkUrls = (node: Span): UrlNode[] =>
	(findAll(node as never, (entry) => entry.type === 'Url') as unknown as UrlNode[]).filter((entry) => inkFile(entry.value, 'light') !== undefined);

/** The declarations of `css` that draw an ink drawing, re-pointed per palette inside `@scope (:root[data-ink=…])`, where they outrank the same unscoped selector; empty when none does. */
export function inkSheet(css: string): string {
	const { ast, diagnostics } = parse(css);
	if (diagnostics.length > 0) return '';
	// A rule repeats only its drawing declarations: a scoped copy of the rest would outrank a later state class.
	const drawn: { readonly head: string; readonly parts: readonly Declared[]; readonly tail: string }[] = [];
	for (const node of ast.children as unknown as readonly Top[]) {
		if (inkUrls(node).length === 0) continue;
		if (node.type === 'Rule' && node.prelude && node.block) {
			const parts = node.block.children.filter((entry) => entry.type === 'Declaration' && inkUrls(entry).length > 0);
			drawn.push({ head: `${css.slice(node.prelude.start, node.prelude.end)} {`, parts, tail: '}' });
		} else drawn.push({ head: '', parts: [node], tail: '' });
	}
	if (drawn.length === 0) return '';
	const repointed = (part: Span, palette: (typeof INK_PALETTES)[number]): string => {
		let text = '';
		let at = part.start;
		for (const entry of inkUrls(part)) {
			text += css.slice(at, entry.start) + url.encode(inkFile(entry.value, palette) ?? entry.value);
			at = entry.end;
		}
		return text + css.slice(at, part.end);
	};
	const pointed = (part: Declared, palette: (typeof INK_PALETTES)[number]): string => {
		const longhand = part.type === 'Declaration' ? LAYERED[part.property ?? ''] : undefined;
		if (!longhand || !part.value) return repointed(part, palette);
		const images = layerImages(part.value.children).map((image) => (image ? repointed(image, palette) : 'none'));
		return `${longhand}: ${images.join(', ')}`;
	};
	return INK_PALETTES.map((palette) => {
		const rules = drawn.map(({ head, parts, tail }) => head + parts.map((part) => pointed(part, palette)).join(';') + tail);
		return `@scope (:root[data-ink='${palette}']) {\n${rules.join('\n')}\n}\n`;
	}).join('');
}
