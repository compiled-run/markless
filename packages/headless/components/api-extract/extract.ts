import { readFileSync, readdirSync } from 'node:fs';
import {
	analyzeSources,
	declarationOf,
	docCommentAbove,
	type AstNode,
	type YukuAnalyzer,
	type YukuModule,
	type YukuSymbol,
} from './analyzer.ts';

export type PropEntry = {
	name: string;
	type: string;
	required: boolean;
	default?: string;
	doc?: string;
};

export type PartEntry = {
	part: string;
	component: string;
	doc?: string;
	props: PropEntry[];
};

export type FamilyEntry = { parts: PartEntry[] };

export type ApiManifest = Record<string, FamilyEntry>;

const SOURCE_ROOT = new URL('../src/', import.meta.url);

// The lanes that never ship: screen-reader and browser suites, reader
// transcripts, and the scenario apps they render.
const NON_SOURCE = /\.(browser|sr|nvda|voiceover)\.ts$|-transcript\.ts$/;

const readSource = (relativePath: string) =>
	readFileSync(new URL(relativePath, SOURCE_ROOT), 'utf8');

const collectSources = (): Map<string, string> => {
	const sources = new Map<string, string>();
	sources.set('index.ts', readSource('index.ts'));
	for (const familyDir of familyDirectories()) {
		for (const entry of readdirSync(new URL(`${familyDir}/`, SOURCE_ROOT), {
			withFileTypes: true,
		})) {
			if (!entry.isFile()) continue;
			if (!entry.name.endsWith('.ts') && !entry.name.endsWith('.tsrx')) continue;
			if (NON_SOURCE.test(entry.name)) continue;
			const path = `${familyDir}/${entry.name}`;
			sources.set(path, readSource(path));
		}
	}

	return sources;
};

const familyDirectories = (): string[] =>
	readdirSync(SOURCE_ROOT, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && entry.name !== 'scenarios')
		.map((entry) => entry.name)
		.filter((name) => {
			try {
				readSource(`${name}/index.ts`);

				return true;
			} catch {
				return false;
			}
		});

/**
 * The name each family is published under. `src/index.ts` names the ones it
 * re-exports; a family folder it does not carry yet keeps its folder name
 * without separators, which is the same rule those namespace exports follow.
 */
const familyNames = (analyzer: YukuAnalyzer, directories: readonly string[]) => {
	const byDirectory = new Map<string, string>();
	const index = analyzer.files.get('index.ts');
	for (const entry of index?.exports ?? []) {
		if (entry.kind !== 'namespace' || !entry.name || !entry.specifier) continue;
		const directory = entry.specifier.replace(/^\.\//, '').replace(/\/index\.ts$/, '');
		byDirectory.set(directory, entry.name);
	}

	return new Map(
		directories.map((directory) => [
			directory,
			byDirectory.get(directory) ?? directory.replaceAll('-', ''),
		]),
	);
};

type Resolved = { module: YukuModule; node: AstNode };

/** Follows an export or import binding to the declaration that defines it. */
const resolveSymbol = (
	analyzer: YukuAnalyzer,
	module: YukuModule,
	symbol: YukuSymbol,
): Resolved | null => {
	const definition = symbol.definition();
	const owner = definition?.file ?? module;
	const target = definition?.binding ?? symbol;
	const node = declarationOf(owner, target);

	return node ? { module: owner, node } : null;
};

const exportedSymbol = (
	analyzer: YukuAnalyzer,
	module: YukuModule,
	name: string,
): Resolved | null => {
	if (name === 'default') {
		const entry = module.exports.find((candidate) => candidate.name === 'default');
		const local = entry?.local;

		return local ? resolveSymbol(analyzer, module, local) : null;
	}
	const symbol = module.rootScope.lookup(name);

	return symbol ? resolveSymbol(analyzer, module, symbol) : null;
};

const typeText = (module: YukuModule, node: AstNode) => module.source.slice(node.start, node.end);

/** The name a family's index exports a declaration under, keyed by where it is declared. */
type PublicNames = ReadonlyMap<string, string>;

const declarationKey = ({ module, node }: Resolved) => `${module.path}:${node.start}`;

const publicNamesOf = (analyzer: YukuAnalyzer, index: YukuModule): PublicNames => {
	const names = new Map<string, string>();
	for (const entry of index.exports) {
		if (!entry.typeOnly || !entry.name || !entry.fromName || entry.name === entry.fromName)
			continue;
		const target = entry.resolvedFile;
		const symbol = target?.rootScope.lookup(entry.fromName, 'type');
		const resolved = target && symbol ? resolveSymbol(analyzer, target, symbol) : null;
		if (resolved) names.set(declarationKey(resolved), entry.name);
	}

	return names;
};

/**
 * A type as authored, except that a type the family exports under another name
 * (`ResizableSizes` as `Sizes`) is written the way an author can import it.
 */
const publicTypeText = (
	analyzer: YukuAnalyzer,
	module: YukuModule,
	node: AstNode,
	publicNames: PublicNames,
): string => {
	const renames: { start: number; end: number; name: string }[] = [];
	const visit = (value: unknown): void => {
		if (Array.isArray(value)) {
			for (const child of value) visit(child);
			return;
		}
		if (!value || typeof value !== 'object') return;
		const candidate = value as AstNode;
		if (candidate.type === 'TSTypeReference') {
			const typeName = candidate['typeName'] as AstNode & { name?: string };
			if (typeName?.type === 'Identifier' && typeName.name) {
				const symbol = module.rootScope.lookup(typeName.name, 'type');
				const resolved = symbol ? resolveSymbol(analyzer, module, symbol) : null;
				const name = resolved ? publicNames.get(declarationKey(resolved)) : undefined;
				if (name) renames.push({ start: typeName.start, end: typeName.end, name });
			}
		}
		for (const [key, child] of Object.entries(candidate)) if (key !== 'type') visit(child);
	};
	visit(node);

	let text = '';
	let at = node.start;
	for (const rename of renames.sort((a, b) => a.start - b.start)) {
		text += module.source.slice(at, rename.start) + rename.name;
		at = rename.end;
	}

	return text + module.source.slice(at, node.end);
};

const memberName = (member: AstNode): string | null => {
	const key = member['key'] as AstNode & { name?: string; value?: string };
	if (!key) return null;

	return key.name ?? (typeof key.value === 'string' ? key.value : null);
};

/**
 * A prop type is kept as authored. The one substitution is a package-local
 * alias that names a set of values rather than a shape: a docs table wants the
 * four sides, not the word `PopoverSide`. An alias over an object or another
 * named type keeps its public name, which is what a reader can look up.
 */
const displayedPropType = (
	analyzer: YukuAnalyzer,
	module: YukuModule,
	annotation: AstNode,
	publicNames: PublicNames,
): string => {
	const authored = () => publicTypeText(analyzer, module, annotation, publicNames);
	if (annotation.type !== 'TSTypeReference') return authored();
	const typeName = annotation['typeName'] as AstNode & { name?: string };
	if (annotation['typeArguments'] || typeName?.type !== 'Identifier' || !typeName.name) {
		return authored();
	}
	const symbol = module.rootScope.lookup(typeName.name, 'type');
	const resolved = symbol ? resolveSymbol(analyzer, module, symbol) : null;
	if (!resolved || resolved.node.type !== 'TSTypeAliasDeclaration') return authored();
	const aliased = resolved.node['typeAnnotation'] as AstNode;
	if (!namesValueSet(aliased)) return authored();

	return publicTypeText(analyzer, resolved.module, aliased, publicNames);
};

// A shape is anything that introduces members or leans on another named type;
// everything else is built from literals, keywords, tuples and arrays.
const SHAPE_TYPES = new Set([
	'TSTypeLiteral',
	'TSTypeReference',
	'TSMappedType',
	'TSConditionalType',
	'TSIndexedAccessType',
	'TSTypeQuery',
	'TSFunctionType',
	'TSConstructorType',
	'TSTypeOperator',
	'TSInterfaceBody',
]);

const namesValueSet = (node: unknown): boolean => {
	if (Array.isArray(node)) return node.every(namesValueSet);
	if (!node || typeof node !== 'object') return true;
	const type = (node as AstNode).type;
	if (typeof type === 'string' && SHAPE_TYPES.has(type)) return false;

	return Object.entries(node).every(([key, value]) => key === 'type' || namesValueSet(value));
};

/**
 * The family-owned props of a props type: the members it declares itself. The
 * `PropsOf<'div'>` half of the intersection is the element's own attribute
 * surface, which no component's table restates.
 */
const collectProps = (
	analyzer: YukuAnalyzer,
	module: YukuModule,
	typeNode: AstNode,
	seen: Set<AstNode>,
	publicNames: PublicNames,
): PropEntry[] => {
	if (seen.has(typeNode)) return [];
	seen.add(typeNode);

	if (typeNode.type === 'TSIntersectionType') {
		return (typeNode['types'] as AstNode[]).flatMap((member) =>
			collectProps(analyzer, module, member, seen, publicNames),
		);
	}

	if (typeNode.type === 'TSTypeReference') {
		const typeName = typeNode['typeName'] as AstNode & { name?: string };
		if (typeNode['typeArguments'] || typeName?.type !== 'Identifier' || !typeName.name)
			return [];
		const symbol = module.rootScope.lookup(typeName.name, 'type');
		const resolved = symbol ? resolveSymbol(analyzer, module, symbol) : null;
		if (!resolved || resolved.node.type !== 'TSTypeAliasDeclaration') return [];

		return collectProps(
			analyzer,
			resolved.module,
			resolved.node['typeAnnotation'] as AstNode,
			seen,
			publicNames,
		);
	}

	if (typeNode.type !== 'TSTypeLiteral') return [];

	const props: PropEntry[] = [];
	for (const member of typeNode['members'] as AstNode[]) {
		if (member.type !== 'TSPropertySignature') continue;
		const name = memberName(member);
		const annotation = member['typeAnnotation'] as AstNode | null;
		const inner = annotation?.['typeAnnotation'] as AstNode | undefined;
		if (!name || !inner) continue;
		const doc = docCommentAbove(module, member);
		props.push({
			name,
			type: displayedPropType(analyzer, module, inner, publicNames),
			required: member['optional'] !== true,
			...(doc ? { doc } : {}),
		});
	}

	return props;
};

const unparenthesized = (node: AstNode | undefined): AstNode | undefined =>
	node?.type === 'ParenthesizedExpression' ? unparenthesized(node['expression'] as AstNode) : node;

// The type service declares a destructured parameter as `props` and destructures it in `return ((pattern: typeof props) => ...)(props)`.
const propsPattern = (component: AstNode): AstNode | undefined => {
	const param = (component['params'] as AstNode[] | undefined)?.[0];
	if (param?.type !== 'Identifier') return param;
	const statements = ((component['body'] as AstNode | undefined)?.['body'] ?? []) as AstNode[];
	for (const statement of statements) {
		const call = unparenthesized(statement['argument'] as AstNode | undefined);
		if (statement.type !== 'ReturnStatement' || call?.type !== 'CallExpression') continue;
		const inner = unparenthesized(call['callee'] as AstNode);
		const pattern = (inner?.['params'] as AstNode[] | undefined)?.[0];
		const query = (pattern?.['typeAnnotation'] as AstNode | undefined)?.['typeAnnotation'] as
			| AstNode
			| undefined;
		const named = query?.['exprName'] as (AstNode & { name?: string }) | undefined;
		if (query?.type === 'TSTypeQuery' && named?.name === param['name']) return pattern;
	}
	return param;
};

/** The destructuring defaults a component gives its own props, by prop name. */
const componentDefaults = (module: YukuModule, component: AstNode): Map<string, string> => {
	const defaults = new Map<string, string>();
	const pattern = propsPattern(component);
	if (!pattern || pattern.type !== 'ObjectPattern') return defaults;
	for (const property of pattern['properties'] as AstNode[]) {
		if (property.type !== 'Property') continue;
		const value = property['value'] as AstNode;
		const name = memberName(property);
		if (!name || value?.type !== 'AssignmentPattern') continue;
		defaults.set(name, typeText(module, value['right'] as AstNode));
	}

	return defaults;
};

const propsTypeOf = (
	analyzer: YukuAnalyzer,
	module: YukuModule,
	component: AstNode,
	publicNames: PublicNames,
): PropEntry[] => {
	const pattern = (component['params'] as AstNode[] | undefined)?.[0];
	const annotation = pattern?.['typeAnnotation'] as AstNode | undefined;
	const inner = annotation?.['typeAnnotation'] as AstNode | undefined;
	if (!inner) return [];

	return collectProps(analyzer, module, inner, new Set(), publicNames);
};

/**
 * The part doc: the component's own doc comment when it has one, otherwise the
 * doc on the props type, which is where a part's prose is authored today.
 */
const partDoc = (
	analyzer: YukuAnalyzer,
	module: YukuModule,
	component: AstNode,
): string | undefined => {
	const own = docCommentAbove(module, module.parentOf(component) ?? component);
	if (own) return own;
	const pattern = (component['params'] as AstNode[] | undefined)?.[0];
	const annotation = pattern?.['typeAnnotation'] as AstNode | undefined;
	const inner = annotation?.['typeAnnotation'] as AstNode | undefined;
	if (!inner || inner.type !== 'TSTypeReference') return undefined;
	const typeName = inner['typeName'] as AstNode & { name?: string };
	if (typeName?.type !== 'Identifier' || !typeName.name) return undefined;
	const symbol = module.rootScope.lookup(typeName.name, 'type');
	const resolved = symbol ? resolveSymbol(analyzer, module, symbol) : null;
	if (!resolved) return undefined;

	return docCommentAbove(
		resolved.module,
		resolved.module.parentOf(resolved.node) ?? resolved.node,
	);
};

const familyParts = (analyzer: YukuAnalyzer, familyDir: string): PartEntry[] => {
	const index = analyzer.files.get(`${familyDir}/index.ts`);
	if (!index) return [];

	const publicNames = publicNamesOf(analyzer, index);
	const parts: PartEntry[] = [];
	const seenComponents = new Set<AstNode>();
	for (const entry of [...index.exports].sort((a, b) => a.node.start - b.node.start)) {
		if (entry.typeOnly || entry.kind === 'star' || !entry.name || !entry.fromName) continue;
		const target = entry.resolvedFile;
		// A part is a component, and a component is authored in TSRX. The plain
		// `.ts` helpers a family also re-exports are not parts.
		if (!target || !target.path?.endsWith('.tsrx')) continue;
		const resolved = exportedSymbol(analyzer, target, entry.fromName);
		if (!resolved || resolved.node.type !== 'FunctionDeclaration') continue;
		if (seenComponents.has(resolved.node)) continue;
		seenComponents.add(resolved.node);

		const component = resolved.node;
		const componentName = (component['id'] as (AstNode & { name?: string }) | null)?.name;
		const doc = partDoc(analyzer, resolved.module, component);
		const defaults = componentDefaults(resolved.module, component);
		const props = propsTypeOf(analyzer, resolved.module, component, publicNames).map((prop) => {
			const value = defaults.get(prop.name);

			return value === undefined ? prop : { ...prop, default: value };
		});

		parts.push({
			part: entry.name,
			component: componentName ?? entry.fromName,
			...(doc ? { doc } : {}),
			props: props.map(orderPropKeys),
		});
	}

	return parts;
};

// One key order for every prop row, so a manifest diff shows content changes.
const orderPropKeys = (prop: PropEntry): PropEntry => ({
	name: prop.name,
	type: prop.type,
	required: prop.required,
	...(prop.default === undefined ? {} : { default: prop.default }),
	...(prop.doc === undefined ? {} : { doc: prop.doc }),
});

export function extractApiManifest(): ApiManifest {
	const directories = familyDirectories();
	const analyzer = analyzeSources(collectSources());
	const names = familyNames(analyzer, directories);

	const entries = directories
		.map(
			(directory) =>
				[names.get(directory) ?? directory, familyParts(analyzer, directory)] as const,
		)
		.sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));

	const manifest: ApiManifest = {};
	for (const [name, parts] of entries) manifest[name] = { parts };

	return manifest;
}

export const manifestJson = (manifest: ApiManifest = extractApiManifest()): string =>
	`${JSON.stringify(manifest, null, '\t')}\n`;
