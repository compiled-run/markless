// An imported Markdown file is a component: the file's text becomes a .tsui source beside it, and the compiler does the rest.
import { bundledFile, refuseMissingImports } from '@markless/bundler/rolldown';
import { readFrontmatter } from '@markless/compiler/frontmatter';
import { MARKDOWN_VALUE_ENDINGS } from '@markless/compiler/source-files';
import { toHtml } from 'hast-util-to-html';
import { basename, extname, join } from 'pathe';
import { decodePath, parsePath, parseURL } from 'ufo';
import type { Plugin, Rolldown } from 'vite';
import { isMarkdownPage, parseMarkdownRoute } from './markdown.ts';
import {
	mdxImportSpans,
	parseMdxRoute,
	type MdxComponent,
	type MdxRoute,
	type StaticHastNode,
} from './mdx.ts';

const PARTS = {
	component: '.tsui',
	...MARKDOWN_VALUE_ENDINGS,
	styles: '.styles.css',
} as const;
type PluginContext = Rolldown.PluginContext;
type Part = keyof typeof PARTS;
const MADE_FILE = /^(.+\.mdx?)(\.tsui|\.frontmatter\.js|\.text\.js|\.styles\.css)$/;
const MADE_ID = /^#?[^?#]*\.mdx?(?:\.tsui|\.frontmatter\.js|\.text\.js|\.styles\.css)(?:$|\?)/;
const COMPONENT_ID = /\.mdx?\.tsui$/;
// Markless names the modules it generates for a file after the file.
const GENERATED_ID = /^\0?virtual:/;
const PLAIN_FILE = /\.md$/;
const MARKDOWN_FILE = /\.mdx?$/;
// Markless asks for the parts of a compiled module by query; any other query is Vite's or the author's.
const MARKDOWN_SPECIFIER = /^#?[^?#]*\.mdx?(?:\?markless-[^#]*)?$/;

/** Whether `file` is the component the build makes of a Markdown file, which is never a page of its own. */
export function isMarkdownComponentFile(file: string): boolean {
	return MADE_FILE.exec(file)?.[2] === PARTS.component;
}

/** Makes `import Post, { frontmatter, md } from './post.mdx'` a component and two values; `isPageTable` says who asks for the page instead. */
export function markdownComponentPlugins(isPageTable: (importer: string) => boolean): Plugin[] {
	let root = '';
	const unread = new Set<string>();
	const asked = new Map<string, Promise<boolean>>();
	// Only running the project's plugins on a .md file tells whether one of them makes a module of it.
	const readByAnother = (context: PluginContext, file: string) => {
		if (extname(file) !== '.md' || isMarkdownPage(file, root)) return false;
		const key = `${context.environment.name}:${file}`;
		const answer = asked.get(key) ?? context.load({ id: file }).then(() => !unread.has(key));
		asked.set(key, answer);
		return answer;
	};
	const components: Plugin = {
		name: 'markless-router:markdown-components',
		enforce: 'pre',
		sharedDuringBuild: true,
		configResolved(config) {
			root = config.root;
		},
		configureServer(server) {
			for (const event of ['add', 'change', 'unlink'])
				server.watcher.on(event, (file: string) => {
					if (!MARKDOWN_FILE.test(file)) return;
					for (const ending of Object.values(PARTS)) {
						const made = `${file}${ending}`;
						const loaded = Object.values(server.environments).some(
							({ moduleGraph }) => moduleGraph.getModulesByFile(made)?.size,
						);
						if (loaded) server.watcher.emit(event, made);
					}
				});
		},
		resolveId: {
			order: 'pre',
			filter: { id: { include: [MARKDOWN_SPECIFIER, MADE_ID], exclude: GENERATED_ID } },
			async handler(source, importer) {
				// A package's own import may start with `#`, so only the query is cut off.
				const pathname = source.split('?', 1)[0]!;
				const search = source.slice(pathname.length);
				const made = MADE_FILE.exec(pathname);
				// Vite names the project's index.html as the importer of an address a browser asks for.
				if (!made && (!importer || isPageTable(importer) || importer === join(root, 'index.html')))
					return null;
				const resolved = await this.resolve(made?.[1] ?? pathname, importer, { skipSelf: true });
				if (!resolved || resolved.external) return resolved;
				// Asked again from here, the file may already answer with its component.
				const file = MADE_FILE.exec(resolved.id)?.[1] ?? resolved.id;
				// A page's own module asks for its other parts.
				if (!made && importer && file === decodePath(parseURL(importer).pathname)) return null;
				// Another plugin of the project made this module, which then has the named exports itself.
				if (!MARKDOWN_FILE.test(file) || (await readByAnother(this, file)))
					return { ...resolved, id: `${resolved.id}${made ? '' : search}` };
				return { id: `${file}${made?.[2] ?? PARTS.component}${search}`, moduleSideEffects: false };
			},
		},
		load: {
			order: 'pre',
			filter: { id: { include: MADE_ID, exclude: GENERATED_ID } },
			async handler(id) {
				const [, file, ending] = MADE_FILE.exec(decodePath(parseURL(id).pathname)) ?? [];
				const source = file && (await bundledFile(file, 'text'));
				if (!file || source === undefined) return null;
				this.addWatchFile(file);
				const part = (Object.keys(PARTS) as Part[]).find((name) => PARTS[name] === ending)!;
				const code = madeSource(part, source, file);
				// The compiler reads the component's source this way while it links the file that draws it.
				if (new URLSearchParams(parsePath(id).search).has('raw'))
					return { code: `export default ${JSON.stringify(code)};`, map: null };
				if (part === 'component') {
					const { specifiers } = parseRoute(source, file);
					await refuseMissingImports({
						filename: file,
						source,
						root,
						specifiers: specifiers.keys(),
						spans: () => mdxImportSpans(source, file, specifiers),
						resolve: (specifier) => this.resolve(specifier, file, { skipSelf: true }),
						environment: this.environment,
					});
				}
				return { code, map: null };
			},
		},
		transform: {
			// A compiled module keeps its own exports only, so the two values join it afterwards.
			order: 'post',
			filter: { id: { include: COMPONENT_ID, exclude: GENERATED_ID } },
			handler(code, id) {
				const file = JSON.stringify(id.slice(0, -PARTS.component.length)).slice(1, -1);
				return {
					code: [
						code,
						`export { frontmatter } from "${file}${PARTS.frontmatter}";`,
						`export { md } from "${file}${PARTS.md}";`,
						'',
					].join('\n'),
					map: null,
				};
			},
		},
	};
	const unreadFiles: Plugin = {
		name: 'markless-router:markdown-unread',
		enforce: 'post',
		sharedDuringBuild: true,
		load: {
			order: 'post',
			filter: { id: PLAIN_FILE },
			async handler(id) {
				if (!asked.has(`${this.environment.name}:${id}`)) return null;
				const code = await bundledFile(id, 'text');
				return code === undefined ? null : { code, map: null };
			},
		},
		transform: {
			filter: { id: PLAIN_FILE },
			async handler(code, id) {
				const key = `${this.environment.name}:${id}`;
				if (!asked.has(key) || code !== (await bundledFile(id, 'text'))) return null;
				unread.add(key);
				return { code: 'export {};', map: null };
			},
		},
	};
	return [components, unreadFiles];
}

function madeSource(part: Part, source: string, file: string): string {
	if (part === 'md') {
		const text = source.slice(readFrontmatter(source)?.bodyStart ?? 0);
		return `export const md = ${JSON.stringify(text)};`;
	}
	if (part === 'frontmatter') {
		const details = readFrontmatter(source);
		if (details?.problem)
			throw new Error(
				`Markless Router could not read the details at the top of ${file}:${lineAt(source, details.problem.start)}: ${details.problem.message}`,
			);
		return `export const frontmatter = ${JSON.stringify(details?.values ?? {})};\nexport { frontmatter as default };`;
	}
	const route = parseRoute(source, file);
	return part === 'styles' ? styleTexts(route).join('\n') : componentSource(route, file);
}

const parseRoute = (source: string, file: string) =>
	extname(file) === '.md' ? parseMarkdownRoute(source, file) : parseMdxRoute(source, file);

const lineAt = (source: string, offset: number) => source.slice(0, offset).split('\n').length;

function componentSource(route: MdxRoute, file: string): string {
	const name = componentName(file);
	// A lowercase tag is an HTML element, and the post's own name is taken.
	const tags = new Map(
		[...route.importedComponents.keys()].map((local) => [
			local,
			/^[A-Z]/.test(local) && local !== name ? local : `Imported_${local}`,
		]),
	);
	const markup = route.blocks
		.map((block) =>
			block.kind === 'static'
				? markupOf(block.nodes)
				: componentMarkup(route.components[block.componentIndex]!, tags),
		)
		.join('');
	return [
		...[...route.importedComponents].map(
			([name, { specifier }]) => `import ${tags.get(name)} from ${JSON.stringify(specifier)};`,
		),
		...(styleTexts(route).length > 0 ? [`import ${JSON.stringify(`./${basename(file)}${PARTS.styles}`)};`] : []),
		`export default function ${name}() @{`,
		`\t<>${markup}</>`,
		'}',
		'',
	].join('\n');
}

/** `launch-day.md` is `LaunchDay` in what the build says about it. */
function componentName(file: string): string {
	const name = basename(file, extname(file))
		.split(/[^\p{ID_Continue}]+/u)
		.map((word) => `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`)
		.join('');
	return /^[A-Z]/.test(name) ? name : `Post${name}`;
}

function componentMarkup(
	component: MdxComponent,
	tags: ReadonlyMap<string, string>,
): string {
	const tag = tags.get(component.localName)!;
	const attributes = component.props
		.filter(({ name }) => name !== 'children' || component.childNodes.length === 0)
		.map(({ name, valueExpression }) => ` ${name}={${valueExpression}}`)
		.join('');
	return component.childNodes.length > 0
		? `<${tag}${attributes}>${markupOf(component.childNodes)}</${tag}>`
		: `<${tag}${attributes} />`;
}

function markupOf(nodes: readonly StaticHastNode[], space: 'html' | 'svg' = 'html'): string {
	return nodes.map((node) => nodeMarkup(node, space)).join('');
}

function nodeMarkup(node: StaticHastNode, space: 'html' | 'svg'): string {
	if (node.type === 'text') return `{${JSON.stringify(node.value)}}`;
	if (node.type !== 'element' || node.tagName === 'style') return '';
	const inside = node.tagName === 'svg' ? 'svg' : space;
	// The page's own serializer writes the tag, so an attribute reads the same in both.
	const alone = toHtml({ ...node, children: [] }, { space: inside, closeSelfClosing: true });
	const closing = `</${node.tagName}>`;
	if (!alone.endsWith(closing)) return alone;
	const children = node.children as readonly StaticHastNode[];
	// The body of a script is its text as written.
	const inner =
		node.tagName === 'script'
			? children.map((child) => (child.type === 'text' ? child.value : '')).join('')
			: markupOf(children, inside);
	return `${alone.slice(0, -closing.length)}${inner}${closing}`;
}

/** The CSS of each `<style>` in the post, in order, which counts for the whole page as it does on a Markdown page. */
function styleTexts({ blocks, components }: MdxRoute): string[] {
	return blocks.flatMap((block) =>
		stylesIn(block.kind === 'static' ? block.nodes : components[block.componentIndex]!.childNodes),
	);
}

function stylesIn(nodes: readonly StaticHastNode[]): string[] {
	return nodes.flatMap((node) => {
		if (node.type !== 'element') return [];
		const children = node.children as readonly StaticHastNode[];
		if (node.tagName !== 'style') {
			const styles = stylesIn(children);
			return node.tagName === 'noscript' ? styles.map((css) => onlyFor('(scripting: none)', css)) : styles;
		}
		const css = children.map((child) => (child.type === 'text' ? child.value : '')).join('');
		const media = node.properties.media;
		return [typeof media === 'string' && media.trim() ? onlyFor(media, css) : css];
	});
}

const onlyFor = (media: string, css: string) => `@media ${media} {\n${css}\n}`;
