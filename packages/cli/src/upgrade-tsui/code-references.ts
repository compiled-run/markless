import type {} from '@markless/yuku';
import { basename } from 'pathe';
import type { MdastNode, MdxJsxAttributeNode, MdxJsxExpressionAttributeNode } from 'satteri';
import type { Node, SourceFile, WalkContext } from '@markless/yuku/yuku';
import {
	isGlob,
	NEW_ENDING,
	OLD_ENDING,
	oldNames,
	renamedGlob,
	renamedPackageSpecifier,
	splitQuery,
	withNewEnding,
	type Edit,
} from './endings.ts';
import type { MdxReader, Parser, Tools } from './installed-parser.ts';
import type { Resolver } from './resolver.ts';

export type MentionKind = 'computed' | 'missing' | 'file-string' | 'string' | 'text' | 'comment';
export type Mention = { readonly kind: MentionKind; readonly offset: number };
export type CodeResult = {
	readonly edits: Edit[];
	readonly mentions: Mention[];
	readonly broken: boolean;
	/** The formatter's settings no longer leave the pages out. */
	formatsPages: boolean;
};

type Snippet = { readonly owner: string; readonly source: string; readonly base: number };
type Reference = 'module' | 'glob' | 'url' | 'declared' | 'path';

const CODE_FILE = /\.(?:tsrx|tsui|tsx?|[mc]ts|jsx?|[mc]js)$/;
const CONFIG_FILE = /(?:^|\.)config(?:\.[\w-]+)*\.[mc]?[jt]s$/;
const GLOB_LISTS = new Set([
	'content',
	'entries',
	'exclude',
	'extensions',
	'files',
	'ignorePatterns',
	'ignores',
	'include',
	'includes',
]);
// Starters up to 0.26 kept their pages from the formatter, which could not write them yet.
const UNFORMATTED_PAGES = '**/*.tsrx';
const STARTER_COMMENT = [
	" oxfmt 0.68 ends each page's template with `;`, which the Markless docs do not write,",
	' and pnpm rewrites pnpm-workspace.yaml in its own layout whenever it records a setting.',
] as const;
const ENTRY_KEYS = new Set(['entry', 'input']);
const MODULE_CALLS = new Set([
	'doMock',
	'doUnmock',
	'importActual',
	'importMock',
	'mock',
	'requireActual',
	'requireMock',
	'resolve',
	'unmock',
]);

// The parser reads the page syntax by file ending, and which ending depends on the parser package's version.
const pageEndingOf = ({ core, parse }: Parser) =>
	parse('const a = @{ <b /> };', { core, path: `a${NEW_ENDING}` }).diagnostics.length
		? OLD_ENDING
		: NEW_ENDING;

export const isCodeFile = (path: string) => CODE_FILE.test(path);
export const isMdxFile = (path: string) => path.endsWith('.mdx');

/** Reads every code file of the project into one module graph and finds what names a `.tsrx` file. */
export function findCodeReferences(input: {
	readonly files: ReadonlyMap<string, string>;
	readonly resolve: Resolver;
	readonly moves: ReadonlyMap<string, string>;
	readonly tools: Tools;
}): Map<string, CodeResult> {
	const { parser, mdx } = input.tools;
	const pageEnding = pageEndingOf(parser);
	const snippets = new Map<string, Snippet>();
	const paths = new Map<string, string>();
	const project = new parser.Project({
		core: parser.core,
		resolve(specifier, importer) {
			const target = input.resolve(specifier, snippets.get(importer)!.owner);
			return target === null ? false : (paths.get(target) ?? false);
		},
	});
	const results = new Map<string, CodeResult>();
	const add = (id: string, snippet: Snippet) => {
		snippets.set(id, snippet);
		project.set(id, snippet.source);
	};
	for (const [path, source] of input.files) {
		if (isCodeFile(path)) {
			const isPage = path.endsWith(OLD_ENDING) || path.endsWith(NEW_ENDING);
			const id = isPage ? path.slice(0, -OLD_ENDING.length) + pageEnding : path;
			paths.set(path, id);
			results.set(path, { edits: [], mentions: [], broken: false, formatsPages: false });
			add(id, { owner: path, source, base: 0 });
		} else if (mdx && isMdxFile(path)) {
			const { snippets: found, broken } = mdxSnippets(source, mdx);
			results.set(path, { edits: [], mentions: [], broken, formatsPages: false });
			for (const [index, snippet] of found.entries())
				add(`${path}~${index}${pageEnding}`, { owner: path, ...snippet });
		}
	}
	const pathEndings = new Set(
		[...input.moves.keys()].flatMap((path) =>
			path.split('/').map((_, index, parts) => parts.slice(index).join('/')),
		),
	);
	for (const [id, snippet] of snippets) {
		const file = project.files.get(id)!;
		const result = results.get(snippet.owner)!;
		const found = readModule(file, snippet, input, pathEndings, parser.walk);
		if (found.formatsPages) result.formatsPages = true;
		for (const edit of found.edits)
			result.edits.push({
				start: edit.start + snippet.base,
				end: edit.end + snippet.base,
				text: edit.text,
			});
		// The lines of an MDX page are read as text afterwards, prose and code together.
		if (!isMdxFile(snippet.owner))
			for (const mention of found.mentions)
				result.mentions.push({ kind: mention.kind, offset: mention.offset + snippet.base });
		if (file.diagnostics.some((diagnostic) => diagnostic.severity === 'error'))
			results.set(snippet.owner, { ...result, broken: true });
	}
	return results;
}

function readModule(
	file: SourceFile,
	snippet: Snippet,
	{ resolve, moves }: { readonly resolve: Resolver; readonly moves: ReadonlyMap<string, string> },
	pathEndings: ReadonlySet<string>,
	walk: Parser['walk'],
): Omit<CodeResult, 'broken'> {
	const { owner, source } = snippet;
	const edits: Edit[] = [];
	const mentions: Mention[] = [];
	const isConfig = CONFIG_FILE.test(basename(owner));
	let formatsPages = false;

	const newText = (text: string, reference: Reference): string | null | undefined => {
		if (reference === 'glob') return renamedGlob(text);
		if (reference === 'declared' && text.startsWith('*')) return renamedGlob(text);
		if (reference === 'path')
			return isGlob(text) || text === OLD_ENDING
				? renamedGlob(text)
				: renamedPath(`./${text}`)?.slice(2);
		if (reference === 'module' || reference === 'declared') {
			const renamed = renamedPackageSpecifier(text);
			if (renamed) return renamed;
		}
		return renamedPath(text);
	};
	const renamedPath = (text: string): string | null | undefined => {
		const isWhole = text.endsWith(OLD_ENDING);
		const [path, query] = isWhole ? [text, ''] : splitQuery(text);
		if (!path.endsWith(OLD_ENDING)) return undefined;
		const target = resolve(text, owner) ?? resolve(decoded(text), owner);
		return target !== null && moves.has(target) ? withNewEnding(path) + query : null;
	};

	const named = (text: string) => pathEndings.has(text.replace(/^[./]+/, ''));

	/** Notes each place in a text of several lines, so every line is listed. */
	const mention = (kind: MentionKind, start: number, text: string) => {
		const places = oldNames(text);
		for (const place of places.length ? places : [Math.max(0, text.indexOf('tsrx'))])
			mentions.push({ kind, offset: start + place });
	};

	const visit = (node: Node, text: string, context: WalkContext) => {
		if (!namesOldFiles(text)) return;
		const reference = referenceOf(node, context, isConfig);
		if (isConfig && text === UNFORMATTED_PAGES && isFormatterIgnore(context)) {
			formatsPages = true;
			edits.push(withoutElement(node, context), ...starterComment(file));
			return;
		}
		const [start, end] = [node.start + 1, node.end - 1];
		const replacement = reference && newText(text, reference);
		if (replacement && source.slice(start, end) === text)
			edits.push({ start, end, text: replacement });
		else
			mentions.push({
				kind:
					reference && reference !== 'path' && text.includes(OLD_ENDING)
						? 'missing'
						: named(text)
							? 'file-string'
							: 'string',
				offset: node.start,
			});
	};

	walk(file.program, {
		Literal(node, context) {
			if ('regex' in node) {
				if (node.regex.pattern.includes('tsrx'))
					mentions.push({ kind: 'string', offset: node.start });
			} else if (typeof node.value === 'string') visit(node, node.value, context);
		},
		TemplateLiteral(node, context) {
			const [first] = node.quasis;
			if (node.quasis.length === 1 && first) {
				const text = first.value.cooked ?? first.value.raw;
				if (!text.includes('\n')) visit(node, text, context);
				else if (namesOldFiles(text)) mention('string', first.start, first.value.raw);
				return;
			}
			const kind = referenceOf(node, context, isConfig) ? 'computed' : 'string';
			for (const quasi of node.quasis) {
				const text = quasi.value.raw;
				if (namesOldFiles(text))
					mention(endsAPath(node, text) ? 'computed' : kind, quasi.start, text);
			}
		},
		JSXText(node) {
			if (namesOldFiles(node.value)) mention('text', node.start, node.value);
		},
	});
	for (const comment of file.comments)
		if (namesOldFiles(comment.value)) mention('comment', comment.start, comment.value);
	return { edits, mentions, formatsPages };
}

const endsAPath = (node: Node, text: string) =>
	node.type === 'TemplateLiteral' &&
	!/\s/.test(text) &&
	node.quasis.every((quasi) => !/[\s;<>]/.test(quasi.value.raw));

const namesOldFiles = (text: string) =>
	text === 'tsrx' || oldNames(text).length > 0 || renamedGlob(text) !== undefined;

function decoded(path: string): string {
	try {
		return decodeURI(path);
	} catch {
		return path;
	}
}

const isImportMeta = (node: Node | null | undefined) =>
	node?.type === 'MetaProperty' && node.meta.name === 'import' && node.property.name === 'meta';

/** The method name of `import.meta.glob(…)`, `vi.mock(…)` or `require.resolve(…)`, with what it is called on. */
function calledMethod(node: Node): { readonly on: string; readonly name: string } | null {
	if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression') return null;
	const { object, property } = node.callee;
	if (property.type !== 'Identifier') return null;
	if (isImportMeta(object)) return { on: 'import.meta', name: property.name };
	return object.type === 'Identifier' ? { on: object.name, name: property.name } : null;
}

/** What a string means where it stands; null for a string that is only a string. */
function referenceOf(node: Node, context: WalkContext, isConfig: boolean): Reference | null {
	const { parent, key, index } = context;
	if (!parent) return null;
	switch (parent.type) {
		case 'ImportDeclaration':
		case 'ExportAllDeclaration':
		case 'ExportNamedDeclaration':
		case 'ImportExpression':
		case 'TSImportType':
			return key === 'source' ? 'module' : null;
		case 'TSExternalModuleReference':
			return 'module';
		case 'TSModuleDeclaration':
			return key === 'id' ? 'declared' : null;
		case 'NewExpression': {
			const base = parent.arguments[1];
			const isUrl = parent.callee.type === 'Identifier' && parent.callee.name === 'URL';
			const isHere =
				base?.type === 'MemberExpression' &&
				isImportMeta(base.object) &&
				base.property.type === 'Identifier' &&
				base.property.name === 'url';
			if (isUrl && isHere && index === 0) return 'url';
			break;
		}
		case 'CallExpression': {
			if (index !== 0) break;
			if (parent.callee.type === 'Identifier' && parent.callee.name === 'require')
				return 'module';
			const method = calledMethod(parent);
			if (method?.on === 'import.meta' && method.name === 'glob') return 'glob';
			if (
				method &&
				['import.meta', 'jest', 'require', 'vi'].includes(method.on) &&
				MODULE_CALLS.has(method.name)
			)
				return 'module';
			break;
		}
		case 'ArrayExpression': {
			const call = context.ancestors().at(-2);
			const method = call && calledMethod(call);
			const isPatternList = call?.type === 'CallExpression' && call.arguments[0] === parent;
			if (isPatternList && method?.on === 'import.meta' && method.name === 'glob')
				return 'glob';
			break;
		}
	}
	return isConfig && isConfigPath(node, context) ? 'path' : null;
}

/** A plain value in a tool's config, such as an `ignorePatterns` entry or `input: 'src/App.tsrx'`. */
function isConfigPath(node: Node, context: WalkContext): boolean {
	for (const ancestor of context.ancestors().toReversed()) {
		if (ancestor.type === 'ArrayExpression') continue;
		if (ancestor.type !== 'Property') {
			if (ancestor.type === 'ObjectExpression') continue;
			return false;
		}
		if (ancestor.key === node) return false;
		const name = ancestor.key.type === 'Identifier' ? ancestor.key.name : null;
		if (name && (GLOB_LISTS.has(name) || ENTRY_KEYS.has(name))) return true;
	}
	return false;
}

/** An entry of `fmt: { ignorePatterns: [...] }`, the formatter's part of a Vite config. */
function isFormatterIgnore(context: WalkContext): boolean {
	const [list, patterns, , formatter] = context.ancestors().toReversed();
	return (
		list?.type === 'ArrayExpression' &&
		isPropertyNamed(patterns, 'ignorePatterns') &&
		isPropertyNamed(formatter, 'fmt')
	);
}

const isPropertyNamed = (node: Node | undefined, name: string) =>
	node?.type === 'Property' && node.key.type === 'Identifier' && node.key.name === name;

function withoutElement(node: Node, { parent, index }: WalkContext): Edit {
	const elements = parent?.type === 'ArrayExpression' ? parent.elements : [];
	const [before, after] = [elements[index! - 1], elements[index! + 1]];
	if (after) return { start: node.start, end: after.start, text: '' };
	if (before) return { start: before.end, end: node.end, text: '' };
	return { start: parent!.start + 1, end: parent!.end - 1, text: '' };
}

/** The starter's comment gave a reason for each of its two entries; the one for the pages goes. */
function starterComment({ comments }: SourceFile): Edit[] {
	const at = comments.findIndex(({ value }) => value === STARTER_COMMENT[0]);
	const next = comments[at + 1];
	if (at === -1 || next?.value !== STARTER_COMMENT[1]) return [];
	const text = `//${next.value.replace('and ', '')}`;
	return [{ start: comments[at]!.start, end: next.end, text }];
}

/** The JavaScript in an MDX page, each piece with its place in the page. */
function mdxSnippets(
	source: string,
	{ mdxToMdast }: MdxReader,
): {
	readonly snippets: Array<Omit<Snippet, 'owner'>>;
	readonly broken: boolean;
} {
	const snippets: Array<Omit<Snippet, 'owner'>> = [];
	let tree: MdastNode;
	try {
		tree = mdxToMdast(source);
	} catch {
		return { snippets, broken: true };
	}
	const utf16 = countsWholeCharacters(mdxToMdast) ? codePointOffsets(source) : (at: number) => at;
	let broken = false;
	const place = (value: string, node: MdastNode) => {
		if (!value.includes('tsrx')) return;
		const [start, end] = [node.position?.start.offset, node.position?.end.offset];
		if (start === undefined || end === undefined) return;
		const isInElement = 'attributes' in node;
		const found: Array<Omit<Snippet, 'owner'>> = [];
		for (let at = utf16(start); at < utf16(end); at += 1) {
			if (isInElement && source[at - 1] !== '{') continue;
			const valueEnd = endOfSameCode(source, at, value);
			if (valueEnd !== null) found.push({ source: source.slice(at, valueEnd), base: at });
		}
		for (const snippet of found)
			if (!snippets.some(({ base }) => base === snippet.base)) snippets.push(snippet);
		if (found.length === 0) broken = true;
	};
	const attributeCode = (attribute: MdxJsxAttributeNode | MdxJsxExpressionAttributeNode) => {
		if (attribute.type === 'mdxJsxExpressionAttribute') return null;
		return attribute.value && typeof attribute.value === 'object'
			? attribute.value.value
			: null;
	};
	const visit = (node: MdastNode) => {
		switch (node.type) {
			case 'mdxjsEsm':
			case 'mdxFlowExpression':
			case 'mdxTextExpression':
				place(node.value, node);
				break;
			case 'mdxJsxFlowElement':
			case 'mdxJsxTextElement':
				for (const attribute of node.attributes) {
					const code = attributeCode(attribute);
					if (code) place(code, node);
				}
		}
		if ('children' in node) for (const child of node.children) visit(child);
	};
	visit(tree);
	return { snippets, broken };
}

/** Where `value` ends when it starts at `at`; satteri gives a tab inside an attribute as spaces. */
function endOfSameCode(source: string, at: number, value: string): number | null {
	let position = at;
	for (let index = 0; index < value.length;) {
		if (source[position] === '\t') {
			while (/[ \t]/.test(source[position] ?? '')) position += 1;
			while (/[ \t]/.test(value[index] ?? '')) index += 1;
		} else if (source[position] === value[index]) {
			position += 1;
			index += 1;
		} else return null;
	}
	return position;
}

/** Older satteri versions count an emoji as one; newer ones count it as two, as JavaScript strings do. */
const countsWholeCharacters = (mdxToMdast: MdxReader['mdxToMdast']) =>
	mdxToMdast('😀').position?.end.offset === 1;

function codePointOffsets(source: string): (offset: number) => number {
	const wide: number[] = [];
	let points = 0;
	for (let index = 0; index < source.length; index += 1, points += 1)
		if (source.codePointAt(index)! > 0xffff) {
			wide.push(points);
			index += 1;
		}
	return (offset) => offset + wide.filter((point) => point < offset).length;
}
