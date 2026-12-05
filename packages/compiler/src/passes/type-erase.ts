// The printer prints the types a tree holds, so a tree printed as JavaScript passes through here first.
// Imports are erased by syntax alone: a value import used only as a type stays, as under `verbatimModuleSyntax`.
import { walk, type Node, type WalkContext } from 'yuku';

export type TypeEraseDiagnostic = {
	readonly message: string;
	readonly start: number;
	readonly end: number;
};

export type ErasedTree<T> = {
	/** A copy of the input with its types erased; the input is not modified. */
	readonly node: T;
	/** One per construct that has no JavaScript form, in source order. */
	readonly diagnostics: readonly TypeEraseDiagnostic[];
};

export const ENUM_REFUSAL = 'TypeScript enums cannot be stripped to JavaScript';
export const NAMESPACE_REFUSAL = 'TypeScript namespaces cannot be stripped to JavaScript';
export const IMPORT_EQUALS_REFUSAL = '`import = require()` cannot be stripped to JavaScript';
export const EXPORT_EQUALS_REFUSAL = '`export =` cannot be stripped to JavaScript';
export const PARAMETER_PROPERTY_REFUSAL = 'parameter properties cannot be stripped to JavaScript';

type Fields = Record<string, unknown> & { type: string; start?: number; end?: number };

const EXPRESSION_WRAPPERS = new Set([
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSNonNullExpression',
	'TSTypeAssertion',
	'TSInstantiationExpression',
]);

// Fields that hold only type syntax on the nodes that keep their place.
const TYPE_FIELDS = ['typeAnnotation', 'returnType', 'typeParameters', 'typeArguments', 'superTypeArguments'];

const PATTERNS = new Set(['Identifier', 'ArrayPattern', 'ObjectPattern', 'AssignmentPattern', 'RestElement']);

const CLASS_MEMBERS = new Set(['MethodDefinition', 'PropertyDefinition', 'AccessorProperty']);

const TYPE_ONLY_MEMBERS = new Set([
	'TSAbstractMethodDefinition',
	'TSAbstractPropertyDefinition',
	'TSAbstractAccessorProperty',
	'TSIndexSignature',
]);

/** Erases the TypeScript syntax in a copy of `root`. */
export function eraseTypes<T extends object>(root: T): ErasedTree<T> {
	// The walk cannot replace or remove its own root, so the copy sits in a holder whose slot it can.
	const holder = { type: 'Program', sourceType: 'module', body: [structuredClone(root)] };
	const diagnostics: TypeEraseDiagnostic[] = [];
	const refuse = (node: Fields, message: string) => {
		diagnostics.push({ message, start: node.start ?? 0, end: node.end ?? 0 });
	};
	walk(holder as unknown as Node, {
		enter(node, ctx) {
			const fields = node as unknown as Fields;
			if (EXPRESSION_WRAPPERS.has(fields.type)) {
				ctx.replace(fields.expression as Node);
				return;
			}
			const refusal = refusalOf(fields);
			if (refusal !== null) {
				refuse(fields, refusal);
				removeStatement(fields, ctx);
				return;
			}
			if (fields.type === 'TSParameterProperty') {
				refuse(fields, PARAMETER_PROPERTY_REFUSAL);
				ctx.replace(fields.parameter as Node);
				return;
			}
			if (fields.type === 'ExportNamedDeclaration' || fields.type === 'ExportDefaultDeclaration') {
				const declaration = fields.declaration as Fields | null;
				const declarationRefusal = declaration ? refusalOf(declaration) : null;
				if (declarationRefusal !== null) refuse(declaration!, declarationRefusal);
				if (declarationRefusal !== null || (declaration && isTypeOnlyDeclaration(declaration))) {
					removeStatement(fields, ctx);
					return;
				}
			}
			if (isTypeOnlyDeclaration(fields) || isTypeOnlyModuleRecord(fields)) {
				removeStatement(fields, ctx);
				return;
			}
			if (TYPE_ONLY_MEMBERS.has(fields.type) || isBodilessOrDeclaredMember(fields)) {
				ctx.remove();
				return;
			}
			if (isThisParameter(fields, ctx)) {
				ctx.remove();
				return;
			}
			if (fields.type === 'ImportSpecifier' && fields.importKind === 'type') {
				ctx.remove();
				return;
			}
			if (fields.type === 'ExportSpecifier' && fields.exportKind === 'type') {
				ctx.remove();
				return;
			}
			clearTypeSyntax(fields);
		},
	});
	// A root erased whole leaves the empty holder, which prints nothing.
	const node = (holder.body.length === 1 ? holder.body[0] : holder) as T;
	return { node, diagnostics };
}

function refusalOf(node: Fields): string | null {
	if (node.declare === true) return null;
	switch (node.type) {
		case 'TSEnumDeclaration':
			return ENUM_REFUSAL;
		case 'TSModuleDeclaration':
			return node.global === true ? null : NAMESPACE_REFUSAL;
		case 'TSImportEqualsDeclaration':
			return node.importKind === 'type' ? null : IMPORT_EQUALS_REFUSAL;
		case 'TSExportAssignment':
			return EXPORT_EQUALS_REFUSAL;
		default:
			return null;
	}
}

function isTypeOnlyDeclaration(node: Fields): boolean {
	switch (node.type) {
		case 'TSTypeAliasDeclaration':
		case 'TSInterfaceDeclaration':
		case 'TSNamespaceExportDeclaration':
		case 'TSDeclareFunction':
			return true;
		case 'TSModuleDeclaration':
			return node.declare === true || node.global === true;
		case 'TSImportEqualsDeclaration':
			return node.importKind === 'type';
		case 'TSEnumDeclaration':
		case 'VariableDeclaration':
		case 'ClassDeclaration':
		case 'FunctionDeclaration':
			return node.declare === true;
		default:
			return false;
	}
}

// A type-only import or export statement, or one whose every specifier is type-only.
function isTypeOnlyModuleRecord(node: Fields): boolean {
	if (node.type === 'ImportDeclaration') {
		if (node.importKind === 'type') return true;
		const specifiers = node.specifiers as Fields[];
		return (
			specifiers.length > 0 &&
			specifiers.every((specifier) => specifier.type === 'ImportSpecifier' && specifier.importKind === 'type')
		);
	}
	if (node.type === 'ExportNamedDeclaration') {
		if (node.exportKind === 'type') return true;
		const specifiers = node.specifiers as Fields[];
		return (
			node.declaration === null &&
			specifiers.length > 0 &&
			specifiers.every((specifier) => specifier.exportKind === 'type')
		);
	}
	return node.type === 'ExportAllDeclaration' && node.exportKind === 'type';
}

// An overload or optional method signature, a `declare` field, or a member of an ambient shape.
function isBodilessOrDeclaredMember(node: Fields): boolean {
	if (!CLASS_MEMBERS.has(node.type)) return false;
	if (node.type === 'MethodDefinition') return (node.value as Fields).body === null;
	return node.declare === true;
}

function isThisParameter(node: Fields, ctx: WalkContext): boolean {
	return node.type === 'Identifier' && node.name === 'this' && ctx.key === 'params';
}

// A statement in a list is dropped; one in a single-statement slot becomes `;`.
function removeStatement(node: Fields, ctx: WalkContext): void {
	if (ctx.index !== null) ctx.remove();
	else ctx.replace({ type: 'EmptyStatement', start: node.start ?? 0, end: node.end ?? 0 } as Node);
}

function clearTypeSyntax(node: Fields): void {
	for (const field of TYPE_FIELDS) if (node[field] != null) node[field] = null;
	if (Array.isArray(node.implements) && node.implements.length > 0) node.implements = [];
	if (PATTERNS.has(node.type)) {
		if (node.optional === true) node.optional = false;
		if (Array.isArray(node.decorators) && node.decorators.length > 0) node.decorators = [];
	}
	if (CLASS_MEMBERS.has(node.type)) {
		if (node.optional === true) node.optional = false;
		if (node.definite === true) node.definite = false;
		if (node.readonly === true) node.readonly = false;
		if (node.override === true) node.override = false;
		if (node.accessibility != null) node.accessibility = null;
	}
	if (node.type === 'VariableDeclarator' && node.definite === true) node.definite = false;
	if ((node.type === 'ClassDeclaration' || node.type === 'ClassExpression') && node.abstract === true)
		node.abstract = false;
	if (node.type === 'ImportDeclaration' && node.importKind != null) node.importKind = 'value';
	if (
		(node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') &&
		node.exportKind != null
	)
		node.exportKind = 'value';
}
