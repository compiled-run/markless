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
export const PARAMETER_PROPERTY_REFUSAL =
	'parameter properties of a derived class whose constructor has no `super(...)` statement of its own cannot be written';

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
			if (fields.type === 'ClassDeclaration' || fields.type === 'ClassExpression') writeParameterProperties(fields);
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
			if (isTypeOnlyMember(fields)) {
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

type ParameterProperties = {
	readonly constructor: Fields;
	readonly body: Fields[];
	readonly at: number;
};

function parameterProperties(classNode: Fields): ParameterProperties | 'unwritable' | null {
	const members = ((classNode.body as Fields | undefined)?.body as Fields[] | undefined) ?? [];
	const constructor = members.find((member) => member.kind === 'constructor' && !isTypeOnlyMember(member))
		?.value as Fields | undefined;
	const params = (constructor?.params as Fields[] | undefined) ?? [];
	const body = (constructor?.body as Fields | null | undefined)?.body as Fields[] | undefined;
	if (!constructor || !body || !params.some((param) => param.type === 'TSParameterProperty')) return null;
	if (classNode.superClass == null) return { constructor, body, at: 0 };
	const superCall = body.findIndex(
		(statement) =>
			statement.type === 'ExpressionStatement' &&
			(statement.expression as Fields).type === 'CallExpression' &&
			((statement.expression as Fields).callee as Fields).type === 'Super',
	);
	return superCall < 0 ? 'unwritable' : { constructor, body, at: superCall + 1 };
}

/** Whether a class has parameter properties with no place to write them: a derived constructor whose `super(...)` is not a statement of its own. */
export function parameterPropertiesUnwritable(classNode: object): boolean {
	return parameterProperties(classNode as Fields) === 'unwritable';
}

/**
 * Writes a class's `constructor(public x)` in place as the web's TypeScript transform does: a field `x;` declared ahead
 * of the class's own fields, `x` an ordinary parameter, and `this.x = x;` opening the constructor's body, after a
 * derived class's `super(...)` statement.
 */
export function writeParameterProperties(classNode: object): void {
	const plan = parameterProperties(classNode as Fields);
	if (plan === null || plan === 'unwritable') return;
	const fields: Fields[] = [];
	const assignments: Fields[] = [];
	plan.constructor.params = (plan.constructor.params as Fields[]).map((param) => {
		if (param.type !== 'TSParameterProperty') return param;
		const declared = param.parameter as Fields;
		const name = (declared.type === 'AssignmentPattern' ? (declared.left as Fields) : declared).name as string;
		const at = { start: param.start ?? 0, end: param.end ?? 0 };
		fields.push({
			type: 'PropertyDefinition',
			...at,
			key: { type: 'Identifier', ...at, name },
			value: null,
			computed: false,
			static: false,
			decorators: [],
		});
		assignments.push({
			type: 'ExpressionStatement',
			...at,
			expression: {
				type: 'AssignmentExpression',
				...at,
				operator: '=',
				left: {
					type: 'MemberExpression',
					...at,
					object: { type: 'ThisExpression', ...at },
					property: { type: 'Identifier', ...at, name },
					computed: false,
					optional: false,
				},
				right: { type: 'Identifier', ...at, name },
			},
		});
		return declared;
	});
	plan.body.splice(plan.at, 0, ...assignments);
	((classNode as Fields).body as Fields).body = [...fields, ...(((classNode as Fields).body as Fields).body as Fields[])];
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

/** An overload or optional method signature, a `declare` field, an index signature or an abstract member. */
export function isTypeOnlyMember(member: object): boolean {
	const node = member as Fields;
	if (TYPE_ONLY_MEMBERS.has(node.type)) return true;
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
