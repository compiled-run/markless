import {
	BindingFlags,
	walk,
	type Expression,
	type Identifier,
	type Node,
	type ObjectExpression,
	type Property,
	type SpreadElement,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { getIdentifierName, staticKey } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import { moduleSemantics, type ModuleBinding, type ModuleSemantics } from './shared-ast.ts';

/**
 * CSS properties whose bare numbers are already complete values, so a number
 * written for them must not gain `px`. Kebab-case because style object keys are
 * hyphenated before this set is consulted. Kept compatible with React's
 * unitless list so `style={{ lineHeight: 2 }}` means the same thing in both.
 */
export const UNITLESS_STYLE_PROPERTIES: ReadonlySet<string> = new Set([
	'animation-iteration-count',
	'aspect-ratio',
	'border-image-outset',
	'border-image-slice',
	'border-image-width',
	'box-flex',
	'box-flex-group',
	'box-ordinal-group',
	'column-count',
	'columns',
	'fill-opacity',
	'flex',
	'flex-grow',
	'flex-negative',
	'flex-order',
	'flex-positive',
	'flex-shrink',
	'flood-opacity',
	'font-weight',
	'grid-area',
	'grid-column',
	'grid-column-end',
	'grid-column-span',
	'grid-column-start',
	'grid-row',
	'grid-row-end',
	'grid-row-span',
	'grid-row-start',
	'line-clamp',
	'line-height',
	'opacity',
	'order',
	'orphans',
	'scale',
	'stop-opacity',
	'stroke-dasharray',
	'stroke-dashoffset',
	'stroke-miterlimit',
	'stroke-opacity',
	'stroke-width',
	'tab-size',
	'widows',
	'z-index',
	'zoom',
]);

export type StyleObjectLowering =
	| {
			readonly kind: 'static';
			readonly css: string;
	  }
	| {
			readonly kind: 'dynamic';
			readonly expressionSource: string;
			readonly valueExpressions: ReadonlyArray<Node>;
			/** The CSS text in order: fixed declarations, and each value with the property it is written as. */
			readonly pieces: ReadonlyArray<StyleTextPiece>;
	  }
	| {
			readonly kind: 'unsupported';
			readonly reason: string;
	  };

export type StyleTextPiece =
	| string
	| { readonly cssName: string; readonly bare: boolean; readonly value: Node };

export type StyleObjectLoweringOptions = {
	readonly resolver: StyleConstResolver;
	/** Position of the style attribute expression: name resolution site for reads. */
	readonly usagePos: number;
	/** True when `node` was substituted from a same-file const, not written inline. */
	readonly referenced: boolean;
	/** The source a dynamic value is written with, when it differs from its authored text. */
	readonly valueSource?: (value: Node) => string | null;
};

/** Guards accidental spread cycles between consts; real chains stay shallow. */
const MAX_STYLE_SPREAD_DEPTH = 16;

type StyleEntry =
	| {
			readonly cssName: string;
			readonly custom: boolean;
			readonly kind: 'static';
			readonly declaration: string | null;
	  }
	| {
			readonly cssName: string;
			readonly custom: boolean;
			readonly kind: 'dynamic';
			readonly valueNode: Node;
			readonly valueSource: string;
	  };

/**
 * Turns one `style={{ ... }}` object literal into either the CSS text it always
 * renders, or the single expression that recombines it on every change. The
 * same result feeds the server attribute text and the browser update record, so
 * the two cannot describe different CSS. With options, referenced same-file
 * const literals may be flattened in via `...spread`, and computed keys that
 * resolve to compile-time strings are accepted.
 */
export function lowerStyleObject(
	node: ObjectExpression,
	source: string,
	options?: StyleObjectLoweringOptions,
): StyleObjectLowering {
	// Keyed by the resolved kebab CSS name: `WebkitTransform` and
	// `'-webkit-transform'` are one property, and the last write wins like it
	// does in rendered CSS text. Map.set keeps the first-insertion position, the
	// order a merged JS object would render its keys in.
	const entries = new Map<string, StyleEntry>();
	const failure = collectStyleEntries(
		node,
		source,
		options,
		options?.referenced === true,
		0,
		entries,
	);
	if (failure !== null) return { kind: 'unsupported', reason: failure };

	const ordered = [...entries.values()];
	if (!ordered.some((entry) => entry.kind === 'dynamic')) {
		return {
			kind: 'static',
			css: ordered
				.map((entry) => (entry.kind === 'static' ? (entry.declaration ?? '') : ''))
				.join(''),
		};
	}

	const parts: string[] = [];
	const valueExpressions: Node[] = [];
	const pieces: StyleTextPiece[] = [];
	for (const entry of ordered) {
		if (entry.kind === 'static') {
			if (entry.declaration) {
				parts.push(escapeTemplateText(entry.declaration));
				pieces.push(entry.declaration);
			}
			continue;
		}
		valueExpressions.push(entry.valueNode);
		parts.push(dynamicDeclaration(entry.cssName, entry.custom, entry.valueSource));
		pieces.push({
			cssName: entry.cssName,
			bare: entry.custom || isUnitlessStyleProperty(entry.cssName),
			value: entry.valueNode,
		});
	}

	return {
		kind: 'dynamic',
		expressionSource: `\`${parts.join('')}\``,
		valueExpressions,
		pieces,
	};
}

function collectStyleEntries(
	objectNode: ObjectExpression,
	source: string,
	options: StyleObjectLoweringOptions | undefined,
	referenced: boolean,
	depth: number,
	entries: Map<string, StyleEntry>,
): string | null {
	for (const property of objectNode.properties) {
		if (property.type === 'SpreadElement') {
			const reason = collectSpreadEntries(property, source, options, depth, entries);
			if (reason !== null) return reason;
			continue;
		}
		if (property.method || property.kind !== 'init') {
			return 'a getter, setter, or method property';
		}

		const propertyName = property.computed
			? compileTimeKeyName(property.key, options)
			: staticKey(property.key, false);
		if (propertyName === null) {
			return property.computed
				? 'a computed key whose name is not a compile-time string'
				: 'a key that is not a plain name or string';
		}

		const { value } = property;
		if (
			value.type === 'ObjectExpression' ||
			value.type === 'ArrayExpression' ||
			value.type === 'ArrowFunctionExpression' ||
			value.type === 'FunctionExpression'
		) {
			return `a nested ${value.type === 'ArrayExpression' ? 'array' : 'object or function'} value on \`${propertyName}\``;
		}

		const custom = isCustomProperty(propertyName);
		const cssName = custom ? propertyName : hyphenateStyleName(propertyName);
		const literal = staticStyleValue(value);
		if (literal !== undefined) {
			entries.set(cssName, {
				cssName,
				custom,
				kind: 'static',
				declaration: staticDeclaration(cssName, custom, literal),
			});
			continue;
		}

		if (referenced && options) {
			const shadowed = firstShadowedRead(value, options);
			if (shadowed !== null) return shadowedReadReason(shadowed);
		}
		entries.set(cssName, {
			cssName,
			custom,
			kind: 'dynamic',
			valueNode: value,
			valueSource: options?.valueSource?.(value) ?? expressionSource(value, source),
		});
	}
	return null;
}

function collectSpreadEntries(
	{ argument }: SpreadElement,
	source: string,
	options: StyleObjectLoweringOptions | undefined,
	depth: number,
	entries: Map<string, StyleEntry>,
): string | null {
	if (!options || argument.type !== 'Identifier') {
		return `a spread of \`${expressionSource(argument, source)}\`, which is not a same-file \`const\` object literal`;
	}

	const { name, start } = argument;
	const resolved = options.resolver.resolveObject(name, start);
	if (!resolved) {
		return `a spread of \`${name}\`, which does not resolve to a same-file \`const\` object literal`;
	}
	if (resolved.reason !== undefined) return resolved.reason;
	if (!options.resolver.sameBindingAtBothSites(name, start, options.usagePos)) {
		return shadowedReadReason(name);
	}
	if (depth >= MAX_STYLE_SPREAD_DEPTH) {
		return `a \`...spread\` chain deeper than ${MAX_STYLE_SPREAD_DEPTH} levels`;
	}
	return collectStyleEntries(resolved.object, source, options, true, depth + 1, entries);
}

function compileTimeKeyName(
	key: Property['key'],
	options: StyleObjectLoweringOptions | undefined,
): string | null {
	const literal = staticStyleValue(key);
	if (typeof literal === 'string') return literal;
	if (!options || key.type !== 'Identifier') return null;
	const value = options.resolver.resolveString(key.name, key.start);
	if (value === null) return null;
	return options.resolver.sameBindingAtBothSites(key.name, key.start, options.usagePos)
		? value
		: null;
}

/** The first name in `value` that is another binding at the style attribute than where it is written. */
function firstShadowedRead(value: Node, options: StyleObjectLoweringOptions): string | null {
	let shadowed: string | null = null;
	walk(value, {
		Identifier({ name, start }, path) {
			if (is.StaticMemberExpression(path.parent) && path.key === 'property') return;
			if (options.resolver.sameBindingAtBothSites(name, start, options.usagePos)) return;
			shadowed = name;
			path.stop();
		},
	});
	return shadowed;
}

function shadowedReadReason(name: string): string {
	return `a read of \`${name}\` that resolves to a different binding at the style attribute than at the const declaration`;
}

/**
 * React's hyphenation rule, kept identical so `WebkitTransform` and
 * `msGridRow` reach the DOM as their vendor-prefixed CSS names.
 */
export function hyphenateStyleName(name: string): string {
	return name
		.replace(/([A-Z])/g, '-$1')
		.toLowerCase()
		.replace(/^ms-/, '-ms-');
}

export function isCustomProperty(name: string): boolean {
	return name.startsWith('--');
}

export function isUnitlessStyleProperty(cssName: string): boolean {
	return UNITLESS_STYLE_PROPERTIES.has(cssName);
}

type StyleLiteral = string | number | boolean | null;

/** The value a style is written with outright; undefined when it is not a fixed one. */
function staticStyleValue(node: Node): StyleLiteral | undefined {
	if (node.type === 'Literal') {
		const { value } = node;
		return value === null || ['string', 'number', 'boolean'].includes(typeof value)
			? (value as StyleLiteral)
			: undefined;
	}
	if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
		return node.quasis[0]?.value.cooked ?? undefined;
	}
	if (node.type === 'UnaryExpression' && (node.operator === '-' || node.operator === '+')) {
		const argument = staticStyleValue(node.argument);
		if (typeof argument !== 'number') return undefined;
		return node.operator === '-' ? -argument : argument;
	}
	return undefined;
}

// null, undefined, booleans, and the empty string mean "no declaration", which
// is what React writes for them too.
function staticDeclaration(cssName: string, custom: boolean, value: StyleLiteral): string | null {
	if (value === null || typeof value === 'boolean') return null;
	if (typeof value === 'number') {
		const unit = custom || value === 0 || isUnitlessStyleProperty(cssName) ? '' : 'px';
		return `${cssName}:${value}${unit};`;
	}
	const text = value.trim();
	return text === '' ? null : `${cssName}:${text};`;
}

const VALUE = 'marklessStyleValue';

/** What `dynamicDeclaration`'s expression writes for one value, for a build that works it out ahead. */
export function styleDeclarationText(cssName: string, bare: boolean, value: unknown): string {
	if (value == null || value === '' || typeof value === 'boolean') return '';
	return `${cssName}:${typeof value === 'number' && value !== 0 && !bare ? `${value}px` : String(value)};`;
}

function dynamicDeclaration(cssName: string, custom: boolean, valueSource: string): string {
	const rendered =
		custom || isUnitlessStyleProperty(cssName)
			? VALUE
			: `(typeof ${VALUE}==='number'&&${VALUE}!==0?${VALUE}+'px':${VALUE})`;
	return [
		'${((',
		VALUE,
		')=>',
		`${VALUE}==null||${VALUE}===''||typeof ${VALUE}==='boolean'?'':`,
		`${JSON.stringify(`${cssName}:`)}+${rendered}+';'`,
		')(',
		valueSource,
		')}',
	].join('');
}

function escapeTemplateText(text: string): string {
	return text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
}

export type StyleConstObjectResolution =
	| { readonly object: ObjectExpression; readonly reason?: undefined }
	| { readonly object?: undefined; readonly reason: string };

/**
 * Scope-aware same-file const resolution for style objects. `resolveObject`
 * answers what one identifier means at one position: the innermost visible
 * binding wins, and a binding only resolves when the compiler can prove the
 * object it names is exactly its declared literal — a `const` with an
 * ObjectExpression initializer that is never reassigned, mutated, aliased,
 * passed into a call, exported, or used outside style attributes as more than
 * a property read. Everything else returns a named refusal or null.
 */
export type StyleConstResolver = {
	resolveObject(name: string, usagePos: number): StyleConstObjectResolution | null;
	resolveString(name: string, usagePos: number): string | null;
	sameBindingAtBothSites(name: string, declarationPos: number, usagePos: number): boolean;
};

export function createStyleConstResolver(source: string, filename: string): StyleConstResolver {
	const qualified = new Map<ModuleBinding, StyleConstObjectResolution>();

	const bindingAt = (name: string, position: number): ModuleBinding | null => {
		const semantic = moduleSemantics(source, filename);
		const node = semantic.nodeAt(position);
		return (node ? semantic.scopeOf(node) : semantic.rootScope).lookup(name);
	};

	const qualifyObjectConst = (
		binding: ModuleBinding,
		object: ObjectExpression,
	): StyleConstObjectResolution => {
		const cached = qualified.get(binding);
		if (cached) return cached;

		const misuse = objectConstMisuse(binding, moduleSemantics(source, filename));
		const result = misuse
			? { reason: `the const \`${binding.name}\`, ${misuse}` }
			: { object };
		qualified.set(binding, result);
		return result;
	};

	return {
		resolveObject(name, usagePos) {
			const binding = bindingAt(name, usagePos);
			if (!binding) return null;
			if (binding.import) {
				return {
					reason: `the import \`${name}\` — only a \`const\` object literal declared in this file resolves here`,
				};
			}
			const variable = declaredVariable(binding, moduleSemantics(source, filename));
			if (!variable) return null;
			const { kind, init } = variable;
			if (kind === 'let' || kind === 'var') {
				return init?.type === 'ObjectExpression' || conditionalWithObjectBranch(init)
					? {
							reason: `a \`${kind}\` binding \`${name}\` — the compiler freezes style objects at build time, so only an unmodified \`const\` qualifies`,
						}
					: null;
			}
			if (init?.type === 'ObjectExpression') return qualifyObjectConst(binding, init);
			if (conditionalWithObjectBranch(init)) {
				return {
					reason: `the const \`${name}\`, whose object is chosen at runtime instead of being a single object literal`,
				};
			}
			return init?.type === 'ArrayExpression' ? { reason: 'an array of styles' } : null;
		},
		resolveString(name, usagePos) {
			const binding = bindingAt(name, usagePos);
			const variable =
				binding && declaredVariable(binding, moduleSemantics(source, filename));
			if (!variable?.init || variable.kind === 'let' || variable.kind === 'var') return null;
			const literal = staticStyleValue(variable.init);
			return typeof literal === 'string' ? literal : null;
		},
		sameBindingAtBothSites(name, declarationPos, usagePos) {
			return bindingAt(name, declarationPos) === bindingAt(name, usagePos);
		},
	};
}

/** The last `const`, `let` or `var` a name is declared by; null when a pattern or anything else declares it. */
function declaredVariable(binding: ModuleBinding, semantic: ModuleSemantics) {
	const name = binding.declarations.at(-1);
	const declarator = name && semantic.parentOf(name);
	if (declarator?.type !== 'VariableDeclarator' || declarator.id !== name) return null;
	const declaration = semantic.parentOf(declarator);
	return declaration?.type === 'VariableDeclaration'
		? { kind: declaration.kind, init: declarator.init }
		: null;
}

function conditionalWithObjectBranch(init: Expression | null): boolean {
	if (init?.type !== 'ConditionalExpression') return false;
	return [init.consequent, init.alternate].some(
		(branch) => branch.type === 'ObjectExpression' || conditionalWithObjectBranch(branch),
	);
}

const EXPORTED = 'which is exported, so other files could change it';
const REASSIGNED = 'which is reassigned after its declaration';
const MUTATED = 'whose properties are written after its declaration';
const ALIASED =
	'which is aliased into another binding or value, so the compiler cannot prove it stays unchanged';
const PASSED = 'which is passed to a function that could change it';
const RECEIVER = 'which is used as a call receiver that could change it';
const ESCAPES = 'which is used outside style attributes as more than a property read';

/** Why an object const may not be the literal it is declared as; null when every use leaves it alone. */
function objectConstMisuse(binding: ModuleBinding, semantic: ModuleSemantics): string | null {
	if (binding.has(BindingFlags.Exported)) return EXPORTED;
	for (const { node } of binding.references) {
		const misuse = node.type === 'Identifier' ? useMisuse(node, semantic) : null;
		if (misuse) return misuse;
	}
	return null;
}

function useMisuse(node: Identifier, semantic: ModuleSemantics): string | null {
	// `box.a.b` is judged by what happens to the whole expression.
	let used: Node = node;
	let parent = semantic.parentOf(node);
	while (
		(parent?.type === 'MemberExpression' && parent.object === used) ||
		parent?.type === 'ChainExpression'
	) {
		used = parent;
		parent = semantic.parentOf(parent);
	}
	const bare = used === node;

	switch (parent?.type) {
		case 'ExportSpecifier':
			return EXPORTED;
		case 'AssignmentExpression':
			if (parent.left === used) return bare ? REASSIGNED : MUTATED;
			return bare ? ALIASED : null;
		case 'UpdateExpression':
			return bare ? REASSIGNED : MUTATED;
		case 'UnaryExpression':
			if (parent.operator === 'delete') return MUTATED;
			return bare ? ESCAPES : null;
		case 'CallExpression':
		case 'NewExpression':
			if (parent.callee === used) return RECEIVER;
			return bare ? PASSED : null;
		case 'SpreadElement': {
			const container = semantic.parentOf(parent);
			if (container?.type === 'ObjectExpression') return null;
			if (container?.type === 'CallExpression' || container?.type === 'NewExpression')
				return PASSED;
			return bare ? ESCAPES : null;
		}
		case 'Property':
			if (parent.key === used && !parent.shorthand) return ESCAPES;
			return bare ? ALIASED : null;
		case 'VariableDeclarator':
		case 'ReturnStatement':
		case 'ArrowFunctionExpression':
		case 'ArrayExpression':
			return bare ? ALIASED : null;
		case 'MemberExpression':
			return ESCAPES;
		case 'JSXExpressionContainer': {
			const attribute = semantic.parentOf(parent);
			if (attribute?.type === 'JSXAttribute' && getIdentifierName(attribute.name) === 'style')
				return null;
			return bare ? ESCAPES : null;
		}
		default:
			return bare ? ESCAPES : null;
	}
}
