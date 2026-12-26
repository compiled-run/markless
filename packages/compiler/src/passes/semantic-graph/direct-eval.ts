import { walk, type CallExpression, type Node, type Program } from '@markless/yuku/yuku';
import { parseJavaScriptModule } from '../../js-ast.ts';
import { isFunctionNode, type FunctionNode } from '../../ast/nodes.ts';
import { patternIdentifiers } from '../../ast/patterns.ts';
import { sourceSpan } from '../../ast/source.ts';
import type { SemanticGraphDiagnostic } from '../../artifacts.ts';

// A direct eval inside a component runs in an extracted handler or render module, where the
// component's own names are not in scope; refuse the ones that name them or cannot be read.
export function collectDirectEvalDiagnostics(input: {
	readonly program: Program;
	readonly component: FunctionNode;
	readonly componentName: string;
	readonly filename: string;
}): SemanticGraphDiagnostic[] {
	let moduleNames: Set<string> | undefined;
	const diagnostics: SemanticGraphDiagnostic[] = [];
	walk(input.component, {
		CallExpression(node) {
			const { callee } = node;
			if (node.optional || callee.type !== 'Identifier' || callee.name !== 'eval') return;
			const code = staticEvalSource(node.arguments[0]);
			moduleNames ??= declaredNames(input.program);
			const named = code === undefined ? undefined : evalNamesBinding(code, moduleNames);
			if (named === null) return;
			diagnostics.push(directEvalDiagnostic({ ...input, call: node, named }));
		},
	});
	return diagnostics;
}

function staticEvalSource(argument: Node | undefined): string | undefined {
	if (argument?.type === 'Literal' && typeof argument.value === 'string') return argument.value;
	if (argument?.type === 'TemplateLiteral' && argument.expressions.length === 0)
		return argument.quasis.map((quasi) => quasi.value.cooked ?? '').join('');
	return undefined;
}

// The first file-declared name the eval code reads, `undefined` when it does not parse, `null` when it names none.
function evalNamesBinding(code: string, names: ReadonlySet<string>): string | null | undefined {
	let program: Program;
	try {
		program = parseJavaScriptModule(code, 'eval.js');
	} catch {
		return undefined;
	}
	const skipped = new Set<Node>();
	let found: string | null = null;
	walk(program, {
		enter(node, path) {
			if (node.type === 'MemberExpression' && !node.computed) skipped.add(node.property);
			if (node.type === 'Property' && !node.computed && !node.shorthand) skipped.add(node.key);
			if (node.type !== 'Identifier' || skipped.has(node) || !names.has(node.name)) return;
			found = node.name;
			path.stop();
		},
	});
	return found;
}

function declaredNames(program: Program): Set<string> {
	const names = new Set<string>();
	const addPattern = (pattern: Node | null | undefined): void => {
		const bound = pattern?.type === 'TSParameterProperty' ? pattern.parameter : pattern;
		for (const { name } of patternIdentifiers(bound)) names.add(name);
	};
	walk(program, {
		enter(node) {
			if (node.type === 'VariableDeclarator' || node.type === 'ClassDeclaration')
				addPattern(node.id);
			else if (isFunctionNode(node)) {
				addPattern(node.id);
				node.params.forEach(addPattern);
			} else if (node.type === 'CatchClause') addPattern(node.param);
			else if (
				node.type === 'ImportSpecifier' ||
				node.type === 'ImportDefaultSpecifier' ||
				node.type === 'ImportNamespaceSpecifier'
			)
				addPattern(node.local);
		},
	});
	return names;
}

function directEvalDiagnostic(input: {
	readonly call: CallExpression;
	readonly componentName: string;
	readonly filename: string;
	readonly named: string | undefined;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_DIRECT_EVAL_UNSUPPORTED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'eval() cannot reach component names',
		message: input.named
			? `\`eval\` in \`${input.componentName}\` runs code that reads \`${input.named}\`, but handlers and render code run in their own modules, where \`${input.named}\` is not defined.`
			: `\`eval\` in \`${input.componentName}\` runs code the compiler cannot read, so it cannot tell whether that code needs this component's names; handlers and render code run in their own modules, where those names are not defined.`,
		why: 'The compiler moves handlers and derived values into separate modules and rewrites every read and write of state it can see in the source. Code inside an eval string is invisible to it, so it would throw a ReferenceError or change state without updating the page.',
		primarySpan: sourceSpan(input.call, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					"Write the code directly (before: `eval('count++')`, after: `count++`). To run code that only needs globals, call `new Function(code)()` or `(0, eval)(code)` instead.",
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_DIRECT_EVAL_UNSUPPORTED',
	};
}
