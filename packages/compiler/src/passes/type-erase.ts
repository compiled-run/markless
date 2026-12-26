// The printer prints the types a tree holds, so a tree printed as JavaScript passes through here first.
// Imports are erased by syntax alone: a value import used only as a type stays, as under `verbatimModuleSyntax`.
import {
	b,
	walk,
	type Class,
	type ClassElement,
	type Directive,
	type ExpressionStatement,
	type FunctionExpression,
	type Node,
	type PropertyDefinition,
	type WalkContext,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';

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

/** What a node's TypeScript fields hold once erased; a field not on a node, or already empty, is left alone. */
const ERASED_FIELDS = {
	typeAnnotation: null,
	returnType: null,
	typeParameters: null,
	typeArguments: null,
	superTypeArguments: null,
	accessibility: null,
	optional: false,
	definite: false,
	readonly: false,
	override: false,
	abstract: false,
	importKind: 'value',
	exportKind: 'value',
} as const;
type ErasedField = keyof typeof ERASED_FIELDS;

const TYPE_FIELDS = [
	'typeAnnotation',
	'returnType',
	'typeParameters',
	'typeArguments',
	'superTypeArguments',
] as const;
const MEMBER_FIELDS = ['optional', 'definite', 'readonly', 'override', 'accessibility'] as const;

/** Erases the TypeScript syntax in a copy of `root`. */
export function eraseTypes<T extends object>(root: T): ErasedTree<T> {
	// The walk cannot replace or remove its own root, so the copy sits in a holder whose slot it can.
	const holder = b.Program({ body: [structuredClone(root) as never], sourceType: 'module' });
	const diagnostics: TypeEraseDiagnostic[] = [];
	const refuse = ({ start, end }: Node, message: string) => {
		diagnostics.push({ message, start: start ?? 0, end: end ?? 0 });
	};
	walk(holder, {
		enter(node, ctx) {
			if (is.Wrapper(node) && node.type !== 'ParenthesizedExpression') {
				ctx.replace(node.expression);
				return;
			}
			if (node.type === 'TSInstantiationExpression') {
				ctx.replace(node.expression);
				return;
			}
			const refusal = refusalOf(node);
			if (refusal !== null) {
				refuse(node, refusal);
				removeStatement(node, ctx);
				return;
			}
			if (is.Class(node)) writeParameterProperties(node);
			if (node.type === 'TSParameterProperty') {
				refuse(node, PARAMETER_PROPERTY_REFUSAL);
				ctx.replace(node.parameter);
				return;
			}
			if (node.type === 'ExportNamedDeclaration' || node.type === 'ExportDefaultDeclaration') {
				const { declaration } = node;
				const declarationRefusal = declaration && refusalOf(declaration);
				if (declaration && declarationRefusal) refuse(declaration, declarationRefusal);
				if (declaration && (declarationRefusal || isTypeOnlyDeclaration(declaration))) {
					removeStatement(node, ctx);
					return;
				}
			}
			if (isTypeOnlyDeclaration(node) || isTypeOnlyModuleRecord(node)) {
				removeStatement(node, ctx);
				return;
			}
			if (
				isTypeOnlyMember(node) ||
				isThisParameter(node, ctx) ||
				(node.type === 'ImportSpecifier' && node.importKind === 'type') ||
				(node.type === 'ExportSpecifier' && node.exportKind === 'type')
			) {
				ctx.remove();
				return;
			}
			clearTypeSyntax(node);
		},
	});
	// A root erased whole leaves the empty holder, which prints nothing.
	const node = (holder.body.length === 1 ? holder.body[0] : holder) as T;
	return { node, diagnostics };
}

type ParameterProperties = {
	readonly constructor: FunctionExpression;
	/** Where in the constructor's body the fields are set. */
	readonly at: number;
};

function parameterProperties({ body, superClass }: Class): ParameterProperties | 'unwritable' | null {
	const constructor = body.body.flatMap((member) =>
		member.type === 'MethodDefinition' &&
		member.kind === 'constructor' &&
		!isTypeOnlyMember(member)
			? member.value
			: [],
	)[0];
	if (
		constructor?.type !== 'FunctionExpression' ||
		!constructor.params.some((param) => param.type === 'TSParameterProperty')
	)
		return null;
	if (!superClass) return { constructor, at: 0 };
	const superCall = constructor.body!.body.findIndex(
		(statement) =>
			statement.type === 'ExpressionStatement' &&
			statement.expression.type === 'CallExpression' &&
			statement.expression.callee.type === 'Super',
	);
	return superCall < 0 ? 'unwritable' : { constructor, at: superCall + 1 };
}

/** Whether a class has parameter properties with no place to write them: a derived constructor whose `super(...)` is not a statement of its own. */
export const parameterPropertiesUnwritable = (classNode: Class): boolean =>
	parameterProperties(classNode) === 'unwritable';

/**
 * Writes a class's `constructor(public x)` in place as the web's TypeScript transform does: a field `x;` declared ahead
 * of the class's own fields, `x` an ordinary parameter, and `this.x = x;` opening the constructor's body, after a
 * derived class's `super(...)` statement.
 */
export function writeParameterProperties(classNode: Class): void {
	const plan = parameterProperties(classNode);
	if (plan === null || plan === 'unwritable') return;
	const fields: PropertyDefinition[] = [];
	const assignments: Array<ExpressionStatement | Directive> = [];
	plan.constructor.params = plan.constructor.params.map((param) => {
		if (param.type !== 'TSParameterProperty') return param;
		const { parameter, start, end } = param;
		const at = { start, end };
		const declared = parameter.type === 'AssignmentPattern' ? parameter.left : parameter;
		if (declared.type !== 'Identifier') return parameter;
		const name = () => ({ ...b.Identifier({ name: declared.name }), ...at });
		fields.push({ ...b.PropertyDefinition({ key: name(), value: null }), ...at });
		const left = {
			...b.MemberExpression({
				object: { ...b.ThisExpression({}), ...at },
				property: name(),
				computed: false,
			}),
			...at,
		};
		const expression = {
			...b.AssignmentExpression({ operator: '=', left, right: name() }),
			...at,
		};
		assignments.push({ ...b.ExpressionStatement({ expression }), ...at });
		return parameter;
	});
	plan.constructor.body!.body.splice(plan.at, 0, ...assignments);
	classNode.body.body = [...fields, ...classNode.body.body];
}

function refusalOf(node: Node): string | null {
	switch (node.type) {
		case 'TSEnumDeclaration':
			return node.declare ? null : ENUM_REFUSAL;
		case 'TSModuleDeclaration':
			return node.declare || node.global ? null : NAMESPACE_REFUSAL;
		case 'TSImportEqualsDeclaration':
			return node.importKind === 'type' ? null : IMPORT_EQUALS_REFUSAL;
		case 'TSExportAssignment':
			return EXPORT_EQUALS_REFUSAL;
		default:
			return null;
	}
}

function isTypeOnlyDeclaration(node: Node): boolean {
	switch (node.type) {
		case 'TSTypeAliasDeclaration':
		case 'TSInterfaceDeclaration':
		case 'TSNamespaceExportDeclaration':
		case 'TSDeclareFunction':
			return true;
		case 'TSModuleDeclaration':
			return node.declare || node.global;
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
function isTypeOnlyModuleRecord(node: Node): boolean {
	switch (node.type) {
		case 'ImportDeclaration':
			return (
				node.importKind === 'type' ||
				(node.specifiers.length > 0 &&
					node.specifiers.every(
						(specifier) =>
							specifier.type === 'ImportSpecifier' && specifier.importKind === 'type',
					))
			);
		case 'ExportNamedDeclaration':
			return (
				node.exportKind === 'type' ||
				(node.declaration === null &&
					node.specifiers.length > 0 &&
					node.specifiers.every((specifier) => specifier.exportKind === 'type'))
			);
		default:
			return node.type === 'ExportAllDeclaration' && node.exportKind === 'type';
	}
}

/** An overload or optional method signature, a `declare` field, an index signature or an abstract member. */
export function isTypeOnlyMember(node: Node | ClassElement): boolean {
	switch (node.type) {
		case 'TSAbstractMethodDefinition':
		case 'TSAbstractPropertyDefinition':
		case 'TSAbstractAccessorProperty':
		case 'TSIndexSignature':
			return true;
		case 'MethodDefinition':
			return node.value.body === null;
		case 'PropertyDefinition':
		case 'AccessorProperty':
			return node.declare === true;
		default:
			return false;
	}
}

const isThisParameter = (node: Node, ctx: WalkContext): boolean =>
	node.type === 'Identifier' && node.name === 'this' && ctx.key === 'params';

// A statement in a list is dropped; one in a single-statement slot becomes `;`.
function removeStatement({ start, end }: Node, ctx: WalkContext): void {
	if (ctx.index !== null) ctx.remove();
	else ctx.replace({ ...b.EmptyStatement({}), start: start ?? 0, end: end ?? 0 });
}

function clearTypeSyntax(node: Node): void {
	erase(node, TYPE_FIELDS);
	switch (node.type) {
		case 'Identifier':
		case 'ArrayPattern':
		case 'ObjectPattern':
		case 'AssignmentPattern':
		case 'RestElement':
			erase(node, ['optional']);
			if (node.decorators?.length) node.decorators = [];
			break;
		case 'MethodDefinition':
		case 'PropertyDefinition':
		case 'AccessorProperty':
			erase(node, MEMBER_FIELDS);
			break;
		case 'VariableDeclarator':
			erase(node, ['definite']);
			break;
		case 'ClassDeclaration':
		case 'ClassExpression':
			erase(node, ['abstract']);
			if (node.implements?.length) node.implements = [];
			break;
		case 'ImportDeclaration':
			erase(node, ['importKind']);
			break;
		case 'ExportNamedDeclaration':
		case 'ExportAllDeclaration':
			erase(node, ['exportKind']);
	}
}

function erase(node: Node, names: ReadonlyArray<ErasedField>): void {
	const fields: { [name in ErasedField]?: unknown } & object = node;
	for (const name of names) if (fields[name] != null) fields[name] = ERASED_FIELDS[name];
}
