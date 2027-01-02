import type { Node } from '@markless/yuku/yuku';
import { globalEventAlternative } from '../../ast/events.ts';
import { expressionSource, sourceSpan, type SourceNode } from '../../ast/source.ts';
import { DURABLE_ERROR_FIELDS, PROTOCOL_SHARED_SCOPES } from '@markless/serializer';
import { DEBUGGING_PLAYBOOK_HINT } from '../../debugging-playbook.ts';
import type {
	CaptureAnalysisDiagnostic,
	SemanticComponentEdge,
	SemanticElementHandleBinding,
	SemanticGraphDiagnostic,
	SemanticGraphBinding,
	SemanticSharedDependency,
	SemanticSharedScope,
	SemanticStateRead,
	SemanticTemplateRead,
	SourceSpan,
} from '../../artifacts.ts';
import { isMarkdownImport, withoutMarklessEnding } from '../../source-files.ts';
import type { FrameworkApiName } from './imports.ts';
import type { UndeclaredCall } from './state-advice.ts';
import type { UnwiredReason } from './static-repeat-lift.ts';
import type { PendingElementHandleIdref, WalkState } from './types.ts';

export function uiImportShapeDiagnostic(input: {
	readonly statement: SourceNode;
	readonly filename: string;
	readonly source: string;
	readonly importSource: string;
	readonly name: string;
	/** A namespace binding has no single family to name, so its fix reads differently. */
	readonly namespace?: boolean;
}): SemanticGraphDiagnostic {
	const line = input.source.slice(0, input.statement.start ?? 0).split('\n').length;
	const fix = input.namespace
		? "import each family by name, for example `import { accordion, select } from '@markless/ui'`"
		: `use \`import { ${input.name} } from '@markless/ui'\``;
	return semanticGraphDiagnostic({
		code: 'MARKLESS_UI_IMPORT_SHAPE',
		title: '@markless/ui value imports must use named exports from the package root',
		message: `Line ${line} imports from \`${input.importSource}\` with an unsupported shape; ${fix}.`,
		why: 'Application value imports from a family subpath or a namespace can expose source files to dependency optimization instead of using the package root export surface.',
		span: sourceSpan(input.statement, input.filename),
		suggestion: `Replace this declaration: ${fix}.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_UI_IMPORT_SHAPE',
	});
}

/** One error for each place that hands something to an imported Markdown file, which has nowhere to read it. */
export function markdownPropsDiagnostics(
	edges: ReadonlyArray<SemanticComponentEdge>,
): SemanticGraphDiagnostic[] {
	return edges.flatMap((edge) => {
		// Through another file's re-export the import is already the component made of the Markdown file.
		const file = withoutMarklessEnding(edge.importSource ?? '');
		if (!edge.sourceSpan || !isMarkdownImport(file)) return [];
		const given = [
			...edge.props.map((prop) => (prop.kind === 'spread' ? 'spread props' : `\`${prop.name}\``)),
			...(edge.children.childCount > 0 ? ['children'] : []),
		];
		if (given.length === 0) return [];
		return [markdownGivenDiagnostic({ tag: edge.childComponentName, from: file, given, span: edge.sourceSpan })];
	});
}

/** A tag that draws a Markdown file, or one of a folder's, and is given something the file has no place for. */
export function markdownGivenDiagnostic({
	tag,
	from,
	given,
	span,
}: {
	readonly tag: string;
	readonly from: string;
	readonly given: readonly string[];
	readonly span: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_MARKDOWN_TAKES_NO_PROPS',
		title: `<${tag}> is a Markdown file, which takes no props or children`,
		message: `<${tag}> is drawn from ${from} and is given ${given.join(', ')}. A Markdown file takes no props or children, so none of it would show.`,
		why: 'The text of a Markdown file has no place that reads a prop or shows children, so what is passed would be lost without a word.',
		span,
		suggestion: `Write <${tag} /> alone. Put what surrounds it beside it in this file, or import a component inside the Markdown file and give the component its props there.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_MARKDOWN_TAKES_NO_PROPS',
	});
}

export type StorageFallbackKind = 'number' | 'boolean' | 'list' | 'object' | 'other';

export function storageFallbackNotTextDiagnostic(input: {
	readonly name: string;
	readonly key: string;
	readonly kind: StorageFallbackKind;
	/** The starting value written as text. */
	readonly text: string;
	readonly call: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const { name, key, kind, text } = input;
	const declared = `let ${name} = storage('${key}', '${text}')`;
	const found = {
		number: 'a number',
		boolean: 'true or false',
		list: 'a list',
		object: 'an object',
		other: 'not text written in the call',
	}[kind];
	const suggestion = {
		number: `Keep the number as text: \`${declared}\`. Read it with \`Number(${name})\`, and save the next one with \`${name} = String(Number(${name}) + 1)\`.`,
		boolean: `Keep it as text: \`${declared}\`. Read it with \`${name} === 'true'\`, and save the next one with \`${name} = 'true'\` or \`${name} = 'false'\`.`,
		list: `Keep the list as text: \`${declared}\`. Read it with \`computed(() => JSON.parse(${name}))\`, and save a changed list with \`${name} = JSON.stringify(list)\`.`,
		object: `Keep the object as text: \`${declared}\`. Read it with \`computed(() => JSON.parse(${name}))\`, and save a changed object with \`${name} = JSON.stringify(object)\`.`,
		other: "Write the starting value in quotes in the call, for example `storage('theme', 'light')`. Save anything that is not text with `JSON.stringify(value)`, and read it back with `JSON.parse(text)`.",
	}[kind];
	return semanticGraphDiagnostic({
		code: 'MARKLESS_STORAGE_KEY_STATIC',
		title: 'storage() keeps text',
		message: `storage() keeps text, so its starting value must be text in quotes. Here it is ${found}.`,
		why: 'The browser saves only text, and the build puts the starting value into the page before any code runs.',
		span: sourceSpan(input.call, input.filename),
		suggestion,
		docsUrl: 'https://markless.dev/errors/MARKLESS_STORAGE_KEY_STATIC',
	});
}

export function storageKeyDynamicDiagnostic(
	call: SourceNode,
	filename: string,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_STORAGE_KEY_STATIC',
		title: 'Storage key must be static',
		message:
			'storage(key, fallback) requires an explicit key to be a static string literal; omit it to derive markless:<identifier>.',
		why: 'The compiler bakes the key into a stable graph identity and storage key at compile time; it cannot be a runtime value.',
		span: sourceSpan(call, filename),
		suggestion:
			"Pass a string literal, for example `storage('theme', 'light')`, or omit the key: `storage('light')`.",
		docsUrl: 'https://markless.dev/errors/MARKLESS_STORAGE_KEY_STATIC',
	});
}

export function storageExtraArgumentDiagnostic(input: {
	readonly argument: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_STORAGE_EXTRA_ARGUMENT',
		title: 'storage() takes at most two arguments',
		message: 'storage() takes a key and a fallback, or only a fallback; this call passes a third argument.',
		why: 'A saved value always follows the reader\'s other open tabs and takes no options, so a third argument would be silently ignored.',
		span: sourceSpan(input.argument, input.filename),
		suggestion: "Remove the third argument: `storage('theme', 'light')`.",
		docsUrl: 'https://markless.dev/errors/MARKLESS_STORAGE_EXTRA_ARGUMENT',
	});
}

export function frameworkImportRequiredDiagnostic(
	apiName: FrameworkApiName,
	call: SourceNode,
	filename: string,
	shadowedLocal?: boolean,
	source = '',
): SemanticGraphDiagnostic {
	const callSource = expressionSource(call, source);
	if (shadowedLocal) {
		return semanticGraphDiagnostic({
			code: 'MARKLESS_FRAMEWORK_IMPORT_REQUIRED',
			title: 'Framework API must be imported',
			message: `\`${callSource}\` calls your local function \`${apiName}\`, but in \`.tsui\` files \`${apiName}\` is a compiler-recognized markless API name. Rename the local function, or import the framework API from \`@markless/core\`.`,
			why: 'The compiler recognizes `state`/`computed`/`element`/`shared`/`storage` by name in `.tsui` reactive scopes so that graph ownership stays unambiguous for readers and tools.',
			span: sourceSpan(call, filename),
			suggestion: `Rename the helper (before: \`function ${apiName}(value) { ... }\` — after: \`function doubleValue(value) { ... }\`), or, if graph state was intended, delete the helper and add \`import { ${apiName} } from '@markless/core';\`.`,
			docsUrl: 'https://markless.dev/errors/MARKLESS_FRAMEWORK_IMPORT_REQUIRED',
		});
	}

	return {
		code: 'MARKLESS_FRAMEWORK_IMPORT_REQUIRED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'Framework API must be imported',
		message: `Cannot use ${apiName}() until it is imported from markless.`,
		why: `${apiName}() is a compiler-rewritten markless API. The import makes ownership explicit for TypeScript, editors, junior developers, and AI agents.`,
		primarySpan: sourceSpan(call, filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message: `Add \`import { ${apiName} } from '@markless/core';\` to this .tsui file.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_FRAMEWORK_IMPORT_REQUIRED',
	};
}

export function frameworkApiAliasUnsupportedDiagnostic(input: {
	readonly localName: string;
	readonly apiName: FrameworkApiName;
	readonly declarationKind: string;
	readonly init: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_FRAMEWORK_API_ALIAS_UNSUPPORTED',
		title: 'Framework APIs cannot be aliased or passed as values',
		message: `\`${input.declarationKind} ${input.localName} = ${input.apiName}\` copies the framework API \`${input.apiName}\` into a plain variable. \`${input.localName}(5)\` would not create graph state — the compiler only rewrites calls made through the imported name.`,
		why: `${input.apiName}() is compiled away into graph cells; it has no runtime function value that an alias could call.`,
		span: sourceSpan(input.init, input.filename),
		suggestion:
			'Call the imported API directly — before: `const makeState = state; let x = makeState(5);` — after: `let x = state(5);`. For a reusable initialization pattern, wrap the VALUE, not the API (`const defaults = () => ({ open: false }); const menu = state(defaults());`).',
		docsUrl: 'https://markless.dev/errors/MARKLESS_FRAMEWORK_API_ALIAS_UNSUPPORTED',
	});
}

export function nestedStateCreationDiagnostic(input: {
	readonly outerApi: 'state' | 'computed';
	readonly nestedApi: FrameworkApiName;
	readonly name: string;
	readonly init: SourceNode;
	readonly filename: string;
	readonly source: string;
}): SemanticGraphDiagnostic {
	const initSource = expressionSource(input.init, input.source);
	const stateInState = input.outerApi === 'state' && input.nestedApi === 'state';
	return semanticGraphDiagnostic({
		code: 'MARKLESS_STATE_NESTED_CREATION',
		title: stateInState
			? 'state() cannot be the initial value of another state()'
			: 'A framework API call cannot be a graph value',
		message: stateInState
			? `\`${initSource}\` declares graph state whose initial value is another state() call. \`${input.name}\` cannot store graph state as its value.`
			: `\`${initSource}\` creates a computed whose value would be another ${input.nestedApi}() call. \`${input.name}\` derives a value; it cannot derive graph nodes.`,
		why: stateInState
			? 'A graph cell serializes plain data across the resume boundary; a state() call declares a cell and has no serializable value form.'
			: `${input.nestedApi}() declares a graph node at compile time; it has no runtime value form that a cell or derive result can hold.`,
		span: sourceSpan(input.init, input.filename),
		suggestion: stateInState
			? 'Before: `const x = state(state(5));` — After: `const x = state(5);`.'
			: 'Derive the value directly — before: `const outer = computed(() => computed(() => count));` — after: `const outer = computed(() => count);`.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_NESTED_CREATION',
	});
}

export function computedDependencyCycleDiagnostic(input: {
	readonly name: string;
	readonly init: SourceNode;
	readonly filename: string;
	readonly source: string;
}): SemanticGraphDiagnostic {
	const initSource = expressionSource(input.init, input.source);
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPUTED_DEPENDENCY_CYCLE',
		title: 'A computed cannot depend on itself',
		message: `\`${initSource}\` reads \`${input.name}\` — the value it is defining. \`${input.name}\` cannot be derived from \`${input.name}\`.`,
		why: 'A derive is a pull-based graph node; a cycle in its dependencies means there is no order in which the graph can produce the value.',
		span: sourceSpan(input.init, input.filename),
		suggestion:
			'Reference the source binding you meant to derive from, or rename one of the two values if this was a shadowing typo.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPUTED_DEPENDENCY_CYCLE',
	});
}

export function computedReadsRenderLocalDiagnostic(input: {
	readonly name: string;
	readonly localName: string;
	readonly init: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPUTED_READS_RENDER_LOCAL',
		title: 'A computed reads a component-body local the browser cannot recompute',
		message: `\`${input.name}\` reads \`${input.localName}\`, a local of the component body. The body runs only during the initial render, so the browser's copy of this computed would name a variable that does not exist there.`,
		why: 'A computed re-derives in the browser from graph reads, props, and module values. A `const` local built only from those is recomputed in place; any other local has no value the browser can reach.',
		span: sourceSpan(input.init, input.filename),
		suggestion: `Declare \`${input.localName}\` as \`const ${input.localName} = ...\` built only from module values, props, and state; move it to module scope; or make it state: \`const ${input.localName} = state(...)\`.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPUTED_READS_RENDER_LOCAL',
	});
}

export function handlerReadsRenderLocalDiagnostic(input: {
	readonly handlerLabel: string;
	readonly localName: string;
	readonly handler: SourceNode;
	readonly filename: string;
	// A handler named by the local itself, with the reason its function cannot be rebuilt.
	readonly unroutable?: { readonly why: string; readonly rewrite: string };
	/** `let count = state(0)` when the handler's variable is one that changes. */
	readonly asState?: string | null;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_HANDLER_READS_RENDER_LOCAL',
		title: 'A handler reads a component-body local the browser cannot recompute',
		message: `The \`${input.handlerLabel}\` handler reads \`${input.localName}\`, a local of the component body. The body runs only during the initial render, so the browser copy of this handler would name a variable that does not exist there.`,
		why:
			input.unroutable?.why ??
			'A handler runs in the browser from graph reads, props, and module values. A `const` local built only from those is recomputed in place; any other local has no value the browser can reach.',
		span: sourceSpan(input.handler, input.filename),
		suggestion: input.unroutable?.rewrite ?? (input.asState ? `Declare it as \`${input.asState}\`, with \`state\` from \`@markless/core\`. Assigning to \`${input.localName}\` then changes the page.` : `Declare \`${input.localName}\` as \`const ${input.localName} = ...\` built only from module values, props, and state; move it to module scope; or make it state: \`const ${input.localName} = state(...)\`.`),
		docsUrl: 'https://markless.dev/errors/MARKLESS_HANDLER_READS_RENDER_LOCAL',
	});
}

export function undeclaredCallDiagnostic(input: {
	readonly handlerLabel: string;
	readonly localName: string;
	readonly undeclared: UndeclaredCall;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const { call, callee, changes } = input.undeclared;
	return semanticGraphDiagnostic({
		code: 'MARKLESS_HANDLER_READS_RENDER_LOCAL',
		title: 'A handler reads a component-body local the browser cannot recompute',
		message: `This file neither declares nor imports \`${callee}\`, and the \`${input.handlerLabel}\` handler reads \`${input.localName}\` from its result.`,
		why: 'The component body runs once, during the initial render. A handler runs later, in the browser, and reads state, props and module values.',
		span: sourceSpan(call, input.filename),
		suggestion: changes
			? `For a value that changes, write \`${changes.spelled}\`, with \`state\` from \`@markless/core\`. Assign to \`${changes.name}\` where you call \`${changes.by}\`.`
			: `Import \`${callee}\` or declare it in this file. If it is a global of the browser, call it inside the handler.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_HANDLER_READS_RENDER_LOCAL',
	});
}

export function handlerWritesRenderLocalDiagnostic(input: {
	readonly handlerLabel: string;
	readonly localName: string;
	readonly write: string;
	readonly call?: boolean;
	readonly handler: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const how = input.call
		? `calls \`${input.write}\`, which the compiler cannot prove leaves \`${input.localName}\` unchanged`
		: `changes \`${input.localName}\` with \`${input.write}\``;
	return semanticGraphDiagnostic({
		code: 'MARKLESS_HANDLER_WRITES_RENDER_LOCAL',
		title: 'A handler changes a component-body value the browser rebuilds for every run',
		message: `The \`${input.handlerLabel}\` handler ${how}. \`${input.localName}\` is a const of the component body, and the browser builds it again from its definition each time the handler runs, so any change would be lost before the next run.`,
		why: 'The component body runs only during the initial render. A handler that reads a body const carries its definition and builds a fresh copy when it runs; only state() keeps a value between runs. A method the compiler cannot prove only reads the value counts as a change.',
		span: sourceSpan(input.handler, input.filename),
		suggestion: `Keep data that changes in state(): \`let ${input.localName} = state(...)\`, and assign a new value to it, for example a copy with the change applied.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_HANDLER_WRITES_RENDER_LOCAL',
	});
}

export function callbackPropArityUnsupportedDiagnostic(input: {
	readonly propName: string;
	readonly parameterCount: number;
	readonly reason?: string;
	readonly callback: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_CALLBACK_PROP_ARITY_UNSUPPORTED',
		title: 'Callback props accept at most one parameter',
		message: `Callback prop \`${input.propName}\` is unsupported because ${input.reason ?? `it declares ${input.parameterCount} parameters`}. Lazy callback symbols accept zero parameters or one simple identifier, object pattern, or array pattern without top-level defaults or rest.`,
		why: 'The callback transport carries one callback value across the lazy-symbol boundary. Multiple parameters, defaults, and rest bindings do not have supported parameter semantics when the symbol runs.',
		span: sourceSpan(input.callback, input.filename),
		suggestion:
			'Pass a single object instead — change `(kind, payload) => ...` to `({ kind, payload }) => ...` and invoke the callback with one object value; remove parameter defaults and rest bindings.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_CALLBACK_PROP_ARITY_UNSUPPORTED',
	});
}

export function componentPropExpressionUnsupportedDiagnostic(input: {
	readonly propName: string;
	readonly source: string;
	readonly childComponentName: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPONENT_PROP_EXPRESSION_UNSUPPORTED',
		title: 'A prop expression that reads state needs a route the child can follow',
		message: `Prop \`${input.propName}\` on \`<${input.childComponentName}>\` is written as \`${input.source}\`, which reads state but is not an expression this compiler can route.`,
		why: 'A child reads a prop through the graph node the parent named. An expression with no node behind it can only be seeded once, from whatever the value happened to be at render - so the child would show a stale value forever and nothing would say so.',
		span: sourceSpan(input.node, input.filename),
		suggestion:
			'Pass a value the compiler can follow: a plain read (`group.value`), or an expression built only from reads, operators and method calls on those reads (`group.value.includes(item.value)`). If the value needs a function of your own, put that function inside a `computed()` and pass the computed.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_PROP_EXPRESSION_UNSUPPORTED',
	});
}

export function templateExpressionUnsupportedDiagnostic(input: {
	readonly target: string;
	readonly source: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_TEMPLATE_EXPRESSION_UNSUPPORTED',
		title: 'A markup expression that reads state needs a route the page can follow',
		message: `${input.target} is written as \`${input.source}\`, which reads state but is not an expression this compiler can keep current.`,
		why: 'An expression with no graph node behind it renders once, from whatever the value was at render, and a later write never reaches it - so the page would show a stale value and nothing would say so.',
		span: sourceSpan(input.node, input.filename),
		suggestion:
			'Write a plain read (`group.value`), an expression built from reads, operators and method calls, or a call to a function declared with `function` or `const` that does not change state. A function held in a `let`, or one that writes state, cannot be followed: move the write into an event handler.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_TEMPLATE_EXPRESSION_UNSUPPORTED',
	});
}

export function textUnplacedDiagnostic(input: {
	readonly source: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_TEMPLATE_EXPRESSION_UNSUPPORTED',
		title: 'This text stands where the page cannot find it again',
		message: `\`{${input.source}}\` stands beside a component inside another component's content, and its value cannot be followed from there, so it would never change on the page.`,
		why: 'Text there is written by the component that places it, which needs one value it can read again. This expression has none.',
		span: sourceSpan(input.node, input.filename),
		suggestion: `Give it an element of its own: \`<span>{${input.source}}</span>\`.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_TEMPLATE_EXPRESSION_UNSUPPORTED',
	});
}

export function rawTextFixedPartDiagnostic(input: {
	readonly tagName: string;
	readonly fixed: string;
	readonly changing: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_TEMPLATE_EXPRESSION_UNSUPPORTED',
		title: `This text would lose \`${input.fixed}\` when it changes`,
		message: `\`{${input.changing}}\` changes, and \`<${input.tagName}>\` holds one single text, so the browser writes all of it again. It cannot work out \`{${input.fixed}}\`, which the component's body worked out once.`,
		why: `Every other element keeps the two texts apart, but \`<${input.tagName}>\` can only hold one.`,
		span: sourceSpan(input.node, input.filename),
		suggestion: `Write the value of \`${input.fixed}\` itself in place of \`{${input.fixed}}\`, so that it can be read again.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_TEMPLATE_EXPRESSION_UNSUPPORTED',
	});
}

export function componentSpreadUnsupportedDiagnostic(input: {
	readonly source: string;
	readonly childComponentName: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPONENT_SPREAD_UNSUPPORTED',
		title: 'Only the props rest binding can be spread onto a component',
		message: `\`{...${input.source}}\` on \`<${input.childComponentName}>\` cannot be forwarded, because \`${input.source}\` is not this component's props rest binding.`,
		why: 'What a spread carries onto a child component is decided at build time, from the signature that produced it. An object assembled anywhere else has no build-time contents, so the child would render without the entries and nothing would say so.',
		span: sourceSpan(input.node, input.filename),
		suggestion:
			"Spread the rest binding of this component's own props (`function Part({ known, ...rest })` then `<Child {...rest} />`), or write the props you mean out by name on the tag.",
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_SPREAD_UNSUPPORTED',
	});
}

export function componentBlockSpellingDiagnostic(input: {
	readonly name: string | null;
	readonly spelled: string;
	/** The name to use it by, where its own is in lower case. */
	readonly tag: string | null;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const use = input.tag ? ` Then write \`<${input.tag} />\` where it should show.` : '';
	return {
		code: 'MARKLESS_COMPONENT_BLOCK_SPELLING',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A component is missing the `@` before its `{`',
		message: `Write \`@{\` to make ${input.name ? `\`${input.name}\`` : 'this function'} a component. Without the \`@\` it is an ordinary function, which cannot show an element.`,
		why: 'The body of a component stands in `@{ }`: first its code, then the one element it shows. That element is not returned.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{ message: `Write \`${input.spelled}\`, with the element last and without \`return\`.${use}` },
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_BLOCK_SPELLING',
	};
}

export function componentTagUnresolvedDiagnostic(input: {
	readonly tagName: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPONENT_TAG_UNRESOLVED',
		title: 'Component tag must name an imported or declared component',
		message: `Cannot resolve \`<${input.tagName} />\` because \`${input.tagName}\` is neither imported nor declared in this file.`,
		why: 'The compiler links a child component to the module it comes from at build time. A tag that names nothing has no component to render, and emitting it anyway fails only when the page renders on the server.',
		span: sourceSpan(input.node, input.filename),
		suggestion: `Import \`${input.tagName}\` from the module that exports it, or declare it in this file.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_TAG_UNRESOLVED',
	});
}

export function memberTagUnresolvedDiagnostic(input: {
	readonly tagName: string;
	readonly rootName: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPONENT_TAG_UNRESOLVED',
		title: 'Member component tag must come from an import',
		message: `Cannot resolve \`<${input.tagName} />\` because \`${input.rootName}\` is not imported in this file.`,
		why: 'The compiler links a child component to the module it comes from at build time. Without an import it cannot find the component to render, and dropping the tag silently would delete the subtree.',
		span: sourceSpan(input.node, input.filename),
		suggestion: `Import the object that holds the component, for example \`import * as ${input.rootName} from './${input.rootName}.tsui';\` or \`import { ${input.rootName} } from './${input.rootName}.ts';\`.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_TAG_UNRESOLVED',
	});
}

export function componentPropTagDiagnostic(input: {
	readonly tagName: string;
	readonly componentName: string;
	readonly propName: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPONENT_PROP_TAG_UNSUPPORTED',
		title: 'A component passed as a prop is rendered as a tag',
		message: `\`<${input.tagName} />\` in \`${input.componentName}\` renders the prop \`${input.propName}\`, and a component passed as a prop value cannot be rendered as a tag.`,
		why: 'The compiler links every child component to the module it comes from at build time. A component that arrives as a prop value is only known when the page renders, so the build has no code to render it with.',
		span: sourceSpan(input.node, input.filename),
		suggestion: `Import the component in \`${input.componentName}\` and render it there, or have the caller place it inside \`<${input.componentName}>\` as children and render \`{children}\` instead of \`<${input.tagName} />\`.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_PROP_TAG_UNSUPPORTED',
	});
}

export function componentPickedTagDiagnostic(input: {
	readonly tagName: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPONENT_TAG_UNRESOLVED',
		title: 'Component tag must name one component, not one picked while the page renders',
		message: `Cannot resolve \`<${input.tagName} />\` because \`${input.tagName}\` is picked while the page renders, so the build cannot tell which component it is.`,
		why: 'The compiler links each tag to one component at build time, so the page loads only the code it draws. A choice or a lookup is only known when the code runs.',
		span: sourceSpan(input.node, input.filename),
		suggestion:
			'Give each component its own tag and choose between the tags: `@if (wide) { <Card /> } @else { <Row /> }`, or `@switch` for more than two.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_TAG_UNRESOLVED',
	});
}

export function componentValueTagDiagnostic(input: {
	readonly tagName: string;
	readonly exportedFrom?: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const holder = input.exportedFrom ? `\`${input.exportedFrom}\`` : 'this file';
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPONENT_TAG_UNRESOLVED',
		title: 'Component tag must name a component, not a value made from one',
		message: `Cannot resolve \`<${input.tagName} />\` because ${holder} makes it with an expression, so the build cannot tell which component it is.`,
		why: 'The compiler links each tag to one component at build time. The result of a function call, a choice or a lookup is only known when the code runs.',
		span: sourceSpan(input.node, input.filename),
		suggestion:
			'Name the component itself (`export { Card as Row }` or `const Row = Card`), or write a component that renders it: `export function Row(props) @{ <Card {...props} /> }`.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_TAG_UNRESOLVED',
	});
}

// The module behind a member tag is linked, and it does not serve the part the
// tag names. Emitting the tag anyway would compile to a named read off a module
// that publishes no such export, which surfaces as a bundler MISSING_EXPORT or a
// browser "does not provide an export named" instead of a compiler error.
export function memberTagPartMissingDiagnostic(input: {
	readonly tagName: string;
	readonly partName: string;
	readonly importSource: string;
	readonly served: ReadonlyArray<string>;
	readonly isOtherValue: boolean;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	if (input.isOtherValue)
		return componentValueTagDiagnostic({ ...input, exportedFrom: input.importSource });
	const served = input.served.length
		? input.served.map((name) => `\`${name}\``).join(', ')
		: 'no components';
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPONENT_TAG_UNRESOLVED',
		title: 'Member component tag must name a component that module serves',
		message: `Cannot resolve \`<${input.tagName} />\` because \`${input.importSource}\` does not export a component named \`${input.partName}\`.`,
		why: `That module serves ${served}. A compiled .tsui module publishes its components under the names it exports them as, so a tag naming anything else has no component to render, and emitting it anyway moves the failure to bundle time.`,
		span: sourceSpan(input.node, input.filename),
		suggestion: `Name one of the components \`${input.importSource}\` exports, or export \`${input.partName}\` from it.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_TAG_UNRESOLVED',
	});
}

// A compiled .tsui module serves its components from one flat map on its
// surface, keyed by the name it exports each under. A tag that walks two
// segments into that surface names a place the map cannot hold, and composing
// its last segment alone would render a different part without saying so.
export function memberTagNestedPartDiagnostic(input: {
	readonly tagName: string;
	readonly surfacePath: ReadonlyArray<string>;
	readonly importSource: string;
	readonly served: ReadonlyArray<string>;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const served = input.served.length
		? input.served.map((name) => `\`${name}\``).join(', ')
		: 'no components';
	const path = input.surfacePath.join('.');
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPONENT_TAG_UNRESOLVED',
		title: 'Member component tag must name one component of a module surface',
		message: `Cannot resolve \`<${input.tagName} />\` because \`${input.importSource}\` serves its components one level deep and \`${path}\` walks ${input.surfacePath.length} levels into it.`,
		why: `That module serves ${served}, each under a single export name. Nothing on its surface holds a nested group, so this tag names no component, and composing only \`${input.surfacePath.at(-1)}\` would silently render a different one.`,
		span: sourceSpan(input.node, input.filename),
		suggestion: `Name a component \`${input.importSource}\` exports directly, or group the parts in a plain \`.ts\` barrel and import that instead.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_TAG_UNRESOLVED',
	});
}

export function computedDependencyGraphCycleDiagnostic(input: {
	readonly cycle: ReadonlyArray<string>;
}): SemanticGraphDiagnostic {
	const cycleSource = input.cycle.join(' -> ');
	return semanticGraphDiagnostic({
		code: 'MARKLESS_COMPUTED_DEPENDENCY_CYCLE',
		title: 'Computed dependencies cannot form a cycle',
		message: `Cannot create computed dependency cycle \`${cycleSource}\`.`,
		why: 'A derive is a pull-based graph node; a cycle in its dependencies means there is no order in which the graph can produce the value.',
		suggestion: `Break the dependency loop between ${input.cycle.slice(0, -1).join(', ')} so each computed can be evaluated from already available graph values.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPUTED_DEPENDENCY_CYCLE',
	});
}

export function projectedRepeatHoleRepeatedDiagnostic(input: {
	readonly childComponentName: string;
	readonly collectionSource: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	const child = `<${input.childComponentName}>`;
	return semanticGraphDiagnostic({
		code: 'MARKLESS_PROJECTED_REPEAT_HOLE_REPEATED',
		title: 'This list is projected into a hole that repeats',
		message: `The @for over \`${input.collectionSource}\` is written inside ${child}'s children, and ${child} renders its \`{children}\` inside its own @for row, so the list would be painted once per row and has no single element to grow in.`,
		why: 'A keyed repeat records one parent element: resume keys the served rows under it and inserts new rows into it. A hole inside a repeated row renders the projection once per row, so there is no one element the record could name, and the rows would silently never update.',
		span: input.span,
		suggestion: `Move the @for into a component of its own and render that component inside ${child}'s row, or lift the list above ${child}.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_PROJECTED_REPEAT_HOLE_REPEATED',
	});
}

export function childRepeatWithoutElementDiagnostic(input: {
	readonly childComponentName: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	const child = `<${input.childComponentName}>`;
	return semanticGraphDiagnostic({
		code: 'MARKLESS_CHILD_REPEAT_WITHOUT_ELEMENT',
		title: 'This component renders a list with no element around it',
		message: `${child} has a @for loop at the top level of its template, with no element of its own around the rows. As a page that works, because the page's container holds the rows, but inside another component the rows have no element of their own, so they would never update after the page loads.`,
		why: 'A keyed repeat records one parent element: resume keys the served rows under it and inserts new rows into it. Inside another component the rows land in an element the child never wrote, at a position the child cannot know.',
		span: input.span,
		suggestion: `Wrap the @for in ${child} in an element, for example <ul>@for (...) { <li>...</li> }</ul>.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_CHILD_REPEAT_WITHOUT_ELEMENT',
	});
}

export function rowValueLocalUnfollowedDiagnostic(input: {
	readonly localName: string;
	readonly expression: SourceNode;
	readonly source: string;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const value = expressionSource(input.expression, input.source);
	return {
		...semanticGraphDiagnostic({
			code: 'MARKLESS_ROW_VALUE_LOCAL_UNFOLLOWED',
			title: 'A @for row value reads a component-body local the compiler cannot follow',
			message: `\`${value}\` in a @for row reads \`${input.localName}\`, and the compiler cannot find the definition that says which state it reads, so the row would keep the value it first rendered.`,
			why: "A row value repaints when a state or computed it reads changes. Reads through a helper are followed into the helper's definition; a local with no single definition the compiler can read has no reads to follow.",
			span: sourceSpan(input.expression, input.filename),
			suggestion: `Declare \`${input.localName}\` once as a \`const\` or a function in the component body, or read the state through a \`computed()\`.`,
			docsUrl: 'https://markless.dev/errors/MARKLESS_ROW_VALUE_LOCAL_UNFOLLOWED',
		}),
		severity: 'warning',
	};
}

export function globalEventUnknownDiagnostic(input: {
	readonly attributeName: string;
	readonly target: 'document' | 'window';
	readonly type: string;
	readonly tagName: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	const other = input.target === 'document' ? 'window' : 'document';
	const alternative = globalEventAlternative(input.attributeName);
	return semanticGraphDiagnostic({
		code: 'MARKLESS_GLOBAL_EVENT_UNKNOWN',
		title: alternative
			? `"${input.type}" does not reach the ${input.target}; use ${alternative.attribute}`
			: `${input.attributeName} names no event the ${input.target} receives`,
		message: `${input.attributeName} on <${input.tagName}> listens for "${input.type}" on the ${input.target}, but the ${input.target} never receives a "${input.type}" event: either no such event exists, or it fires on an element without bubbling up.`,
		why: `onDocument* and onWindow* listen on the ${input.target} itself. An event that does not bubble, such as focus or mouseenter, never reaches it, so the handler would never run.`,
		span: input.span,
		suggestion: alternative
			? alternative.reason === 'bubbles'
				? `Write ${alternative.attribute}: "${alternative.type}" is the form of "${input.type}" that bubbles up to the ${input.target}.`
				: `Write ${alternative.attribute}: "${input.type}" fires on the ${other}, not the ${input.target}.`
			: `Check the spelling, or use an ordinary on* prop on the element the event fires on. onDocument… and onWindow… take only the events the browser sends to the document or the window. To let one component react to something another did, write it to a shared() state both read.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_GLOBAL_EVENT_UNKNOWN',
	});
}

export function globalEventInRowDiagnostic(input: {
	readonly attributeName: string;
	readonly target: 'document' | 'window';
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		...semanticGraphDiagnostic({
			code: 'MARKLESS_GLOBAL_EVENT_IN_ROW',
			title: `${input.attributeName} inside an @for row listens once per row`,
			message: `${input.attributeName} sits inside an @for row, so every row listens on the ${input.target} and one event runs the handler once for each row on the page.`,
			why: `A ${input.target} listener belongs to the element it is written on. Each row is its own element, so each row adds its own listener.`,
			span: input.span,
			suggestion: `Move ${input.attributeName} to an element outside the @for, and find the row the event is about inside the handler.`,
			docsUrl: 'https://markless.dev/errors/MARKLESS_GLOBAL_EVENT_IN_ROW',
		}),
		severity: 'warning',
	};
}

export function globalEventPassivePreventDiagnostic(input: {
	readonly attributeName: string;
	readonly type: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_GLOBAL_EVENT_PASSIVE_PREVENT',
		title: `${input.attributeName} cannot cancel a "${input.type}" event`,
		message: `${input.attributeName} calls event.preventDefault(), but a "${input.type}" listener on the document or window is passive, so the browser ignores the call.`,
		why: 'Browsers treat touchstart, touchmove and wheel listeners on the document and window as passive so scrolling never waits for code, and a scroll event cannot be cancelled at all.',
		span: input.span,
		suggestion: 'Put the handler on the element that scrolls or is touched, with an ordinary on* prop, or use the CSS touch-action or overscroll-behavior property.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_GLOBAL_EVENT_PASSIVE_PREVENT',
	});
}

function semanticGraphDiagnostic(input: {
	readonly code: SemanticGraphDiagnostic['code'];
	readonly title: string;
	readonly message: string;
	readonly why: string;
	readonly span?: SourceSpan;
	readonly suggestion: string;
	readonly docsUrl: string;
	readonly severity?: 'error' | 'warning';
}): SemanticGraphDiagnostic {
	return {
		code: input.code,
		severity: input.severity ?? 'error',
		phase: 'semantic-graph',
		title: input.title,
		message: input.message,
		why: input.why,
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [{ message: input.suggestion }],
		docsUrl: input.docsUrl,
	};
}

export function moduleScopeGraphCreationDiagnostic(
	name: string,
	callName: 'state' | 'computed',
	init: SourceNode | undefined,
	filename: string,
): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_STATE_MODULE_SCOPE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'state() and computed() cannot be created at module scope',
		message: `Cannot create "${name}" with ${callName}() at module scope.`,
		why: 'Module-scope graph state would be shared across requests and has no per-document serialization payload.',
		primarySpan: init ? sourceSpan(init, filename) : fallbackSpan(filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Move state() or computed() creation into a component or declare request/container/page state with shared().',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_MODULE_SCOPE',
	};
}

export function moduleScopeElementDiagnostic(
	name: string,
	init: SourceNode | undefined,
	filename: string,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_MODULE_SCOPE',
		title: 'element() cannot be created at module scope',
		message: `Cannot create element handle "${name}" at module scope.`,
		why: 'Element handles are per-render DOM locators. A module-scope handle would be shared across requests and cannot point at one document-owned host element.',
		span: init ? sourceSpan(init, filename) : fallbackSpan(filename),
		suggestion:
			'Move element() creation into the component that owns the host element and bind it with el={handle}.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_MODULE_SCOPE',
	});
}

export function unstableStateCreationSiteDiagnostic(input: {
	readonly name: string;
	readonly apiName: 'state' | 'computed' | 'storage';
	readonly site: 'computed' | 'handler' | 'branch' | 'arm' | 'loop' | 'row';
	readonly init: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const siteText = unstableCreationSiteText(input.site, input.name, input.apiName);
	return {
		code: 'MARKLESS_STATE_CREATION_SITE_UNSTABLE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'state() and computed() need a stable creation site',
		message: `${input.apiName}() creates "${input.name}" ${siteText.message}. That would ship a graph cell whose identity does not match when this code runs.`,
		why: `${siteText.why} Graph cells are planned into the payload before rendering, so each authored declaration needs one stable component-body or shared owner.`,
		primarySpan: sourceSpan(input.init, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [{ message: siteText.fix }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_CREATION_SITE_UNSTABLE',
	};
}

export function helperStateReturnUnsupportedDiagnostic(input: {
	readonly name: string;
	readonly apiName: 'state' | 'computed' | 'storage';
	readonly init: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_STATE_HELPER_RETURN_UNSUPPORTED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'Helper-created state return shape is not supported',
		message: `${input.apiName}() creates "${input.name}" inside a helper function, but the compiler cannot connect this helper return shape to the component graph binding.`,
		why: 'The compiler supports same-module direct helper returns and compiled imported helpers. This gate remains for residual helper shapes such as object returns, nested return chains, or imported helpers without module graph interface data.',
		primarySpan: sourceSpan(input.init, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Return the graph binding directly from the helper, compile the imported helper with interface output, or declare the state in the component body.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_HELPER_RETURN_UNSUPPORTED',
	};
}

export function crossModuleHelperStateReturnUnsupportedDiagnostic(input: {
	readonly helperName: string;
	readonly sourceModule: string;
	readonly init: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return helperReturnUnsupportedDiagnostic({
		title: 'Imported helper-created state needs module analysis',
		message: `Cannot call imported helper "${input.helperName}" from "${input.sourceModule}" as component state because graph analysis is not available for that module.`,
		why: 'Per-module compilation can connect helper-created state only when the imported module was compiled with a module graph interface that describes exported helper graph semantics.',
		suggestion:
			'Compile the helper module with interface output and pass that interface to this module compile, or declare the state in this component body for now.',
		span: sourceSpan(input.init, input.filename),
	});
}

export function callWritesAssumedDiagnostic(input: {
	readonly call: string;
	readonly argument: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		...semanticGraphDiagnostic({
			code: 'MARKLESS_CALL_WRITES_ASSUMED',
			title: 'This call is assumed to change the state it is passed',
			message: `\`${input.call}\` is handed \`${input.argument}\`, and Markless cannot see which parts of it the call changes, so all of \`${input.argument}\` is treated as changed once the call returns.`,
			why: 'The called function is looked up at run time, comes from a package, or passes the value on to code the compiler cannot read. Changes it makes before returning still reach the page; everything that reads the value updates, not only what changed.',
			span: sourceSpan(input.node, input.filename),
			suggestion:
				'Call a function from a .ts or .tsui file in this project so Markless can read which paths it writes, or write the state in the handler itself.',
			docsUrl: 'https://markless.dev/errors/MARKLESS_CALL_WRITES_ASSUMED',
		}),
		severity: 'info',
	};
}

export function crossModuleStateImportDiagnostic(input: {
	readonly importedName: string;
	readonly sourceModule: string;
	readonly filename: string;
	readonly sourceSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_STATE_CROSS_MODULE_IMPORT',
		title: 'Imported module-scope state is not resumable',
		message: `Cannot import graph state "${input.importedName}" from "${input.sourceModule}" into "${input.filename}".`,
		why: 'Module-scope state has no per-request graph ownership. Importing it would compile reads as dead snapshots and writes as plain module mutation instead of connecting to this document payload.',
		span: input.sourceSpan,
		suggestion:
			'Move the state() call into the component that owns it, or expose request/container/page lifetime data with shared() and import that shared() definition instead.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_CROSS_MODULE_IMPORT',
	});
}

export function unsupportedHelperStateReturnDiagnostic(input: {
	readonly helperName: string;
	readonly source: string;
	readonly init: SourceNode;
	readonly filename: string;
	readonly reason?: string;
}): SemanticGraphDiagnostic {
	if (input.reason)
		return helperReturnUnsupportedDiagnostic({
			title: 'This helper state cannot start from its initial value here',
			message: `Cannot create the state helper "${input.helperName}" returns at "${input.source}": ${input.reason}.`,
			why: 'The cell is created in this component, so its initial value is computed here, where only the arguments of the call are in scope.',
			suggestion:
				'Pass what the initial value needs as a parameter of the helper, or declare the state in the component body.',
			span: sourceSpan(input.init, input.filename),
		});
	return helperReturnUnsupportedDiagnostic({
		title: 'Helper-created state return shape is not supported yet',
		message: `Cannot connect helper "${input.helperName}" return value "${input.source}" to graph state. This slice supports returning one state() or computed() binding directly.`,
		why: 'Object-return and more complex helper return shapes need additional return-path alias artifacts before reads, writes, and payload cells can stay unambiguous.',
		suggestion:
			'Return the graph binding directly from the same-module helper, or declare the state in the component body for now.',
		span: sourceSpan(input.init, input.filename),
	});
}

function helperReturnUnsupportedDiagnostic(input: {
	readonly title: string;
	readonly message: string;
	readonly why: string;
	readonly suggestion: string;
	// Spanless nodes stay reportable: primarySpan is optional on the diagnostic.
	readonly span: SourceSpan | undefined;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_STATE_HELPER_RETURN_UNSUPPORTED',
		severity: 'error',
		phase: 'semantic-graph',
		title: input.title,
		message: input.message,
		why: input.why,
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [{ message: input.suggestion }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_HELPER_RETURN_UNSUPPORTED',
	};
}

function unstableCreationSiteText(
	site: 'computed' | 'handler' | 'branch' | 'arm' | 'loop' | 'row',
	name: string,
	apiName: 'state' | 'computed' | 'storage',
): { readonly message: string; readonly why: string; readonly fix: string } {
	if (site === 'arm')
		return apiName === 'state'
			? {
					message: 'inside an @if or @switch arm where the compiled arm cannot start it',
					why: 'A state() written directly in an arm body with a literal starting value starts fresh each time the arm opens. Anything else there, a starting value the component computes or a declaration nested in another statement, has no value the compiled arm could write without running the component.',
					fix: 'Write it directly in the arm body with a literal starting value, such as state(0) or state(""), or declare it above the @if if it should keep its value while the arm is hidden.',
				}
			: {
					message: 'inside an @if or @switch arm',
					why: `Only state() can belong to an arm today; a ${apiName}() declared there would need a cell the payload plans before rendering, and the arm may not be shown.`,
					fix: `Declare the ${apiName}() in the component body and read it from inside the arm.`,
				};
	return {
		computed: {
			message: `inside the computed that derives "${name}"`,
			why: 'A computed body re-runs whenever the graph needs its value, so a cell created there could be recreated on demand instead of keeping its own value.',
			fix: 'Declare the cell in the component body and derive from it inside computed().',
		},
		handler: {
			message: 'inside an event handler',
			why: 'An event handler runs once per event, so a cell created there would be recreated per interaction instead of existing as durable graph state.',
			fix: 'Declare the cell in the component body and write to it from the event handler.',
		},
		branch: {
			message: 'inside a branch',
			why: 'A branch may or may not run for a request, but the payload must know every graph cell before rendering.',
			fix: 'Declare the cell unconditionally in the component body and branch only around the UI or value that uses it.',
		},
		loop: {
			message: 'inside a loop',
			why: 'A loop body can run any number of times, so one authored declaration cannot map to one stable payload cell.',
			fix: 'Declare component-level state outside the loop; use keyed repeat row graph scope when per-row state is supported.',
		},
		row: {
			message: 'inside a @for row',
			why: 'One declaration in a row body would be one cell for every row: pressing one row would change them all.',
			fix: "Move the row into a component in its own file and declare the cell there, e.g. <BookRow book={book} />. Each row then gets its own value, and it stays with the row's key when the list reorders.",
		},
	}[site];
}

export function asyncInputBesideValueDiagnostic(input: {
	readonly read: string;
	readonly input: string;
	readonly value: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_ASYNC_INPUT_BESIDE_VALUE',
		severity: 'warning',
		phase: 'semantic-graph',
		title: 'Text shows an input of an async value without the value',
		message: `{${input.read}} reads "${input.input}", which "${input.value}" is fetched with, but not "${input.value}" itself. During a refresh it shows the new "${input.input}" next to the old "${input.value}".`,
		why: `A refresh keeps the shown "${input.value}" until the new result lands. Text that reads "${input.value}" waits with it; text that reads only "${input.input}" changes at once.`,
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.read,
		suggestions: [
			{
				message: `Read it through the async value: return "${input.input}" from "${input.value}" and show {${input.value}.${input.input}}.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_INPUT_BESIDE_VALUE',
	};
}

export function managedAriaBusyDiagnostic(span: SourceSpan | undefined): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_ASYNC_ARIA_BUSY_MANAGED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'aria-busy is written on an element the async boundary marks busy',
		message:
			'aria-busy on this element is managed by the async boundary; dim stale content with a class or a data- attribute instead.',
		why: 'This element reads an async value inside @try, so a refresh sets aria-busy="true" on it while the fetch runs and removes it when the fetch settles. That replaces whatever the binding wrote, so the authored value never reaches assistive tech.',
		primarySpan: span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Remove aria-busy and dim the stale content with a class or a data- attribute, for example data-stale={results.query !== query}.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_ARIA_BUSY_MANAGED',
	};
}

/** An authored aria-busy on a form that a running submit handler marks busy. */
export function submitHoldAriaDiagnostic(
	span: SourceSpan | undefined,
	sentInPlace = false,
): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_ASYNC_ARIA_BUSY_MANAGED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'aria-busy is written on a form Markless marks busy while it submits',
		message: sentInPlace
			? 'aria-busy on this form is managed while Markless sends it; style the busy form with form[aria-busy="true"] instead.'
			: 'aria-busy on this form is managed while its submit handler runs; style the busy form with form[aria-busy="true"] instead.',
		why: sentInPlace
			? 'This form posts to this site and has no submit handler, so Markless sends it without loading a new page and sets aria-busy="true" on the form until the answer and the reload it caused are done, and then removes it. That replaces whatever the attribute said, so the authored value never reaches assistive tech.'
			: 'This form has a submit handler that can return a promise, so each submit sets aria-busy="true" on the form until the submission and the reload it caused are done, and then removes it. That replaces whatever the attribute said, so the authored value never reaches assistive tech.',
		primarySpan: span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Remove aria-busy. Style the sending form with form[aria-busy="true"], or mark another reason for being busy with a class or a data- attribute.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_ARIA_BUSY_MANAGED',
	};
}

export function asyncPostAwaitDependentReadDiagnostic(
	computedName: string,
	read: SemanticStateRead,
	awaitedSegment: string,
): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_ASYNC_POST_AWAIT_READ',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'This read depends on a value the await produced',
		message: `Cannot read "${read.source}" in async computed "${computedName}": the key "${awaitedSegment}" comes from awaited work, so the read cannot be part of the dependency key captured before the await.`,
		why: 'Reads after an await join the dependency key, which is fixed before the await starts. This path is only known after the await, so the key could only hold the whole collection, and every write anywhere in it would rerun the awaited work.',
		primarySpan: read.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message: `Return what "${awaitedSegment}" comes from in this computed's result, and do the lookup "${read.source}" in a sync computed() that reads it.`,
			},
			{
				message:
					'Or copy the whole collection into a const before the first await and index that copy, accepting a rerun on any write to it.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_POST_AWAIT_READ',
	};
}

export function asyncBoundaryRequiredDiagnostic(
	read: Pick<SemanticTemplateRead, 'source' | 'sourceSpan'>,
	binding: SemanticGraphBinding,
): SemanticGraphDiagnostic {
	const computedLabel = binding.async === true ? 'async computed' : 'async-capable computed';

	return {
		code: 'MARKLESS_ASYNC_BOUNDARY_REQUIRED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'Async computed reads need an async boundary',
		message: `Cannot read ${computedLabel} "${read.source}" outside @try/@pending/@catch. Wrap the read in an async boundary.`,
		why: 'Async computed values can be pending or rejected during initial render and resume. The runtime needs an explicit TSUI async boundary to render pending and error UI.',
		primarySpan: read.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Wrap this template read in @try with @pending and @catch branches, or read a sync computed that is already guarded by an async boundary.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_BOUNDARY_REQUIRED',
	};
}

export function asyncBodyStatementReadDiagnostic(
	read: {
		readonly source: string;
		readonly sourceSpan: SourceSpan;
		readonly serverOnlyPropName?: string;
		readonly names?: ReadonlyArray<string>;
		readonly init?: string;
	},
	binding: SemanticGraphBinding,
): SemanticGraphDiagnostic {
	const computedLabel = binding.async === true ? 'async computed' : 'async-capable computed';
	const responseUse = read.serverOnlyPropName
		? ` A statement that also sets "${read.serverOnlyPropName}" (such as its response status) is the one exception: the server runs it once "${binding.name}" has arrived, before the response starts.`
		: '';
	return {
		code: 'MARKLESS_ASYNC_BOUNDARY_REQUIRED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'Async computed reads need an async boundary',
		message: `A component body statement reads ${computedLabel} "${binding.name}": \`${read.source}\`. The body runs once, before "${binding.name}" has a value, so read it inside @try instead.${responseUse}`,
		why: 'An async value is pending while the component body runs. Only an async boundary waits for it and shows pending and error content.',
		primarySpan: read.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					read.init
						? `Write \`const ${read.names![0]} = computed(() => ${read.init.startsWith('{') ? `(${read.init})` : read.init});\` and read "${read.names![0]}" inside @try.`
						: `Move what depends on "${binding.name}" into the markup inside @try, or into a computed() that reads it.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_BOUNDARY_REQUIRED',
	};
}

export function unaskedAsyncValueDiagnostic(input: {
	readonly message: string;
	readonly fix: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan | undefined;
	readonly symbolId?: string;
}): CaptureAnalysisDiagnostic {
	return {
		code: 'MARKLESS_ASYNC_BOUNDARY_REQUIRED',
		severity: 'error',
		phase: 'capture-analysis',
		title: 'Async computed reads need an async boundary',
		message: input.message,
		why: 'An async computed runs only when a @try in the markup shows it, directly or through another computed.',
		...(input.sourceSpan ? { primarySpan: input.sourceSpan } : {}),
		passId: 'capture-analysis',
		artifactKeys: ['captureAnalysis'],
		...(input.symbolId ? { symbolId: input.symbolId } : {}),
		source: input.source,
		suggestions: [{ message: input.fix }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_BOUNDARY_REQUIRED',
	};
}

export function graphDestructureDefaultUnsupportedDiagnostic(input: {
	readonly localName: string;
	readonly target: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'Graph destructuring defaults are not supported yet',
		message: `Cannot create graph alias "${input.localName}" from "${input.target}" with a default value.`,
		why: 'A destructuring default must run only when the property value is undefined. The current graph alias artifact can represent a graph path, but not a fallback expression without changing JavaScript semantics.',
		primarySpan: input.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		statePath: input.target,
		source: input.source,
		suggestions: [
			{
				message:
					'Use an explicit computed() for fallback logic, or read the graph path directly without a destructuring default.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED',
	};
}

export function stateElementHandleUnsupportedDiagnostic(input: {
	readonly stateName: string;
	readonly handleName: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_STATE_ELEMENT_HANDLE_UNSERIALIZABLE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'element() handles cannot be stored in state',
		message: `Cannot store element handle "${input.handleName}" in state "${input.stateName}" because element handles are DOM locators, not serializable graph data.`,
		why: 'state() values are serialized into markless/state and resumed without running component bodies. An element() handle resolves through DOM locator metadata and must stay outside serialized graph state.',
		primarySpan: input.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		statePath: input.stateName,
		source: input.source,
		suggestions: [
			{
				message:
					'Keep element handles in element() bindings and bind them with el={handle}. Store serializable ids, flags, or data in state() instead.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_ELEMENT_HANDLE_UNSERIALIZABLE',
	};
}

export function stateFunctionValueUnsupportedDiagnostic(input: {
	readonly stateName: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_STATE_FUNCTION_UNSERIALIZABLE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A function cannot be stored in state',
		message: `state "${input.stateName}" holds a function, \`${input.source}\`, in its initial value. A function cannot be written into the page, so the browser would read a value that is not callable.`,
		why: 'state() values are serialized into the page and the browser resumes from them without running the component body, so only data (strings, numbers, booleans, null, arrays and plain objects) survives the trip.',
		primarySpan: input.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		statePath: input.stateName,
		source: input.source,
		suggestions: [
			{
				message:
					'Keep the function outside state(): declare it in the component body or at module scope, and store only the data it needs, for example a name to pick it by.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_FUNCTION_UNSERIALIZABLE',
	};
}

export function stateInitialAsyncValueDiagnostic(input: {
	readonly stateName: string;
	readonly asyncName: string;
	readonly viaName?: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	const through = input.viaName ? ` through the computed "${input.viaName}"` : '';
	return {
		code: 'MARKLESS_STATE_INITIAL_ASYNC_VALUE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A state cannot start from an async computed',
		message: `state "${input.stateName}" starts from \`${input.source}\`, which reads the async computed "${input.asyncName}"${through}. An async value may still be loading when the state is created, and Markless does not define what the state would hold until it arrives.`,
		why: 'An async computed is shown only inside @try, which waits for it. A state() initial value runs once when the component is created, outside any @try, so it has no settled value to start from.',
		primarySpan: input.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		statePath: input.stateName,
		source: input.source,
		suggestions: [
			{
				message: `Derive the value instead: \`const ${input.stateName} = computed(() => ${input.source})\`, and read it inside the @try that shows "${input.asyncName}".`,
			},
			{
				message: `If the user edits the value, keep only the edits in state (for example \`let edited = state<T | undefined>(undefined)\`), write them from the event handler, and show \`computed(() => edited ?? ${input.source})\` inside the @try.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_INITIAL_ASYNC_VALUE',
	};
}

export function stateClassMethodCallDiagnostic(input: {
	readonly stateName: string;
	readonly callSource: string;
	readonly constructorName: string;
	readonly sourceSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_STATE_CLASS_METHOD_CALL',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A method is called on a class instance in state',
		message: `\`${input.callSource}\` calls a method of the \`${input.constructorName}\` instance state "${input.stateName}" holds. Class instances in state are not supported yet, so Markless cannot see what the method changes and the page would not update.`,
		why: 'state() crosses from the server to the browser as data, and a class instance\'s methods do not cross with it. A change a method makes through `this` is not a change Markless can record.',
		primarySpan: input.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		statePath: input.stateName,
		source: input.callSource,
		suggestions: [
			{
				message: `Keep the fields as plain data in "${input.stateName}" and turn the method into a function that takes the data, called as \`update(${input.stateName}, ...)\`; or build the ${input.constructorName} inside this handler and write the fields you need back to state.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_CLASS_METHOD_CALL',
	};
}

export function stateClassMethodUnboundDiagnostic(input: {
	readonly attributeName: string;
	readonly stateName: string;
	readonly referenceSource: string;
	readonly sourceSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_STATE_CLASS_METHOD_UNBOUND',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A method of a state value is passed as a handler',
		message: `\`${input.attributeName}={${input.referenceSource}}\` hands the event a method read off state "${input.stateName}". A value in state is data, so the handler would have nothing to call, and a method passed without its object runs with no \`this\`.`,
		why: 'state() crosses from the server to the browser as data; methods do not cross with it. A handler must be a function the compiler can see, so it can run in the browser after resume.',
		primarySpan: input.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		statePath: input.stateName,
		source: input.referenceSource,
		suggestions: [
			{
				message: `Write \`${input.attributeName}={() => ${input.referenceSource}()}\`, so the call is visible where the event runs.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_CLASS_METHOD_UNBOUND',
	};
}

export function typeStripParameterPropertyDiagnostic(input: {
	readonly className: string;
	readonly parameterName: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_TYPE_STRIP_PARAMETER_PROPERTY',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A constructor declares a field in its parameters',
		message: `The constructor of ${input.className} declares the field "${input.parameterName}" in its parameter list (\`${input.source}\`). Markless turns .tsui code into JavaScript only by removing types, and this form cannot be produced that way: its JavaScript equivalent is a field in the class body plus an assignment in the constructor, which removing types does not write.`,
		why: 'A TypeScript parameter property both declares a field and assigns it. With only the types removed it would be an ordinary parameter and the field would be gone, so the type remover refuses it.',
		primarySpan: input.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.source,
		suggestions: [
			{
				message: `Declare the field in the class body and assign it in the constructor: \`${input.parameterName}: Type;\` and \`constructor(${input.parameterName}: Type) { this.${input.parameterName} = ${input.parameterName}; }\`.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_TYPE_STRIP_PARAMETER_PROPERTY',
	};
}

export function templateAsValueDiagnostic(input: {
	readonly siteSource: string;
	readonly name?: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const target = input.name ? ` in "${input.name}"` : '';
	return {
		code: 'MARKLESS_TEMPLATE_AS_VALUE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A template is not a value',
		message: `${input.siteSource} puts a template${target} where Markless needs runtime data. Templates compile into page structure with locators, not values to store, pass, or serialize.`,
		why: 'Markless has no VDOM. Templates compile to DOM structure and resume locators, so there is no render-output object that can live in state, a computed value, a local variable, or an array.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.siteSource,
		suggestions: [
			{
				message:
					'Keep templates in the tree. Use @if/@for for conditional or repeated structure, extract child components for reusable structure, or pass nested content through children projection.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_TEMPLATE_AS_VALUE',
	};
}

/** The same mistake at the top of a file, where the elements never reach a page. */
export function markupOutsideComponentDiagnostic(input: {
	readonly name?: string;
	/** The constant is the elements and nothing else, so a component can take its place. */
	readonly whole: boolean;
	readonly elements: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const name = input.name && input.name[0]!.toUpperCase() + input.name.slice(1);
	const component = input.whole && name && /^[A-Z]/.test(name) ? name : 'Part';
	const written = `\`function ${component}() @{ ${input.elements} }\``;
	return {
		code: 'MARKLESS_TEMPLATE_AS_VALUE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A template is not a value',
		message: `${component === 'Part' ? 'Put these elements in a component of their own' : `Make \`${input.name}\` a component`}: ${written}, and show it with \`<${component} />\`. ${input.name ? `\`${input.name}\`` : 'This code'} is outside every component, and only a component can hold elements.`,
		why: 'Markless turns the elements of a component into page structure when it builds. They are not values, so a constant, a list or an object at the top of a file cannot hold them.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.elements,
		suggestions: [
			{
				message:
					'To choose between several, write a component for each and pick one with `@if` or `@switch` where it is shown.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_TEMPLATE_AS_VALUE',
	};
}

export function stateWriteInTemplateDiagnostic(input: {
	readonly source: string;
	readonly target: string;
	readonly targetSpan?: SourceSpan;
	readonly filename: string;
	readonly branchCondition?: boolean;
}): SemanticGraphDiagnostic {
	const message = input.branchCondition
		? `\`${input.source}\` assigns to \`${input.target}\` while deciding which branch to render. A branch test is a read; writing \`${input.target}\` there would re-trigger the very update that is evaluating it. If you meant a comparison, write \`===\`.`
		: `\`${input.source}\` writes to \`${input.target}\` while rendering its value. A template expression is a DOM read; writing \`${input.target}\` there would re-trigger the same DOM update that is rendering it.`;
	return {
		code: 'MARKLESS_STATE_WRITE_IN_TEMPLATE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'Cannot write state inside a template expression',
		message,
		why: input.branchCondition
			? 'DOM updates are the only effects in the demand-driven graph; a write inside a branch test creates a self-waking cycle that cannot resume.'
			: 'DOM updates are the only effects in the demand-driven graph; a write inside a DOM read creates a self-waking cycle that cannot resume.',
		primarySpan: input.targetSpan ?? fallbackSpan(input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		statePath: input.target,
		source: input.source,
		suggestions: [
			{
				message:
					'Render the value directly and move the mutation to an event handler or another explicit write site.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_WRITE_IN_TEMPLATE',
	};
}

export function stateWriteInComputedDiagnostic(input: {
	readonly source: string;
	readonly target: string;
	readonly targetSpan?: SourceSpan;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_STATE_WRITE_IN_COMPUTED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A computed cannot write graph state',
		message: `\`${input.source}\` writes to \`${input.target}\` while deriving a computed value. A computed is a graph read, so writing graph state there would re-trigger the same derivation.`,
		why: 'A computed is a demand-driven read in the graph; the only effects in the system are compiler-generated DOM updates, so a write inside a derive is a self-waking cycle that cannot resume.',
		primarySpan: input.targetSpan ?? fallbackSpan(input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		statePath: input.target,
		source: input.source,
		suggestions: [
			{
				message:
					'Keep computed() pure. Move graph writes to an event handler and derive only from graph reads.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_WRITE_IN_COMPUTED',
	};
}

export function sharedDefinitionCycleDiagnostic(input: {
	readonly cycle: ReadonlyArray<string>;
	readonly closingDependency: SemanticSharedDependency;
}): SemanticGraphDiagnostic {
	const cycleSource = input.cycle.join(' -> ');

	return {
		code: 'MARKLESS_SHARED_DEFINITION_CYCLE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'Shared definitions cannot depend on each other circularly',
		message: `Cannot create shared definition cycle "${cycleSource}".`,
		why: 'shared() instances are created from graph context during initial render and resume. A cycle would require one shared instance before its own dependency graph can be created.',
		primarySpan: input.closingDependency.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Break the shared() dependency cycle by passing plain data between definitions or by moving the shared read into an event method that runs after instance creation.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_DEFINITION_CYCLE',
	};
}

export function invalidSharedScopeDiagnostic(input: {
	readonly valueSource?: string;
	readonly valueSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	const quoted = PROTOCOL_SHARED_SCOPES.map((scope) => `"${scope}"`);
	const valid = `${quoted.slice(0, -1).join(', ')}, and ${quoted.at(-1)}`;
	const literal = input.valueSource?.startsWith("'") || input.valueSource?.startsWith('"');
	const valueText = literal ? `"${input.valueSource?.slice(1, -1)}"` : input.valueSource;
	return semanticGraphDiagnostic({
		code: 'MARKLESS_SHARED_SCOPE_INVALID',
		title: 'shared() scope must be valid',
		message: literal
			? `Unknown shared() scope ${valueText}. Valid scopes are ${valid}.`
			: `shared() scope must be a string literal. Valid scopes are ${valid}.`,
		why: 'shared() scope controls how long the data lives and who shares it. Silently dropping an unknown scope would change whether one app, one container, or one rendered subtree owns the data.',
		span: input.valueSpan,
		suggestion:
			'Use `shared(factory)` for one copy per app, `shared(factory, { scope: "container" })` for one copy per container, or `shared(factory, { scope: "subtree" })` for one copy per rendered subtree.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_SCOPE_INVALID',
	});
}

export function renamedSharedScopeDiagnostic(input: {
	readonly from: string;
	readonly to: SemanticSharedScope;
	readonly valueSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_SHARED_SCOPE_RENAMED',
		title: 'shared() scope was renamed',
		message: `shared() scope "${input.from}" is now "${input.to}".`,
		why: 'The shared() scopes are app, container, and subtree. "page" and "request" became "app", and "widget" became "subtree", with the same behaviour. The old names no longer compile, so no build keeps a scope by accident.',
		span: input.valueSpan,
		suggestion: `Write \`{ scope: "${input.to}" }\`. "app" is the default, so an app-wide shared() can also drop the option.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_SCOPE_RENAMED',
	});
}

export function sharedStorageScopeDiagnostic(input: {
	readonly definitionName: string;
	readonly scope: 'container' | 'subtree';
	readonly key: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_SHARED_STORAGE_SCOPE',
		title: 'storage() in a shared() that is not app-wide',
		message: `shared() "${input.definitionName}" has scope "${input.scope}" and declares storage("${input.key}").`,
		why: `A storage() key is one saved value for the whole browser: every tab, page and container that reads the key sees the same value. A "${input.scope}" scope gives each ${input.scope} its own copy, so the copies could not stay separate and still keep the saved value.`,
		span: input.span,
		suggestion: `Declare the storage() in an app-wide shared() (drop the scope option, or write \`{ scope: 'app' }\`), or keep a state() in this shared() and pass the saved value in from a component.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_STORAGE_SCOPE',
	});
}

/**
 * Defect 69. `krs();` instead of `const group = krs();`. The call used to
 * compile: the client body dropped it, and the server prelude emitted it
 * verbatim, where it reached the bundler's fail-closed `MARKLESS_SHARED_CALL_UNCOMPILED`
 * export and threw at render time — so the same page worked client-rendered and
 * threw server-rendered.
 *
 * It is refused rather than lowered because an unbound call cannot carry
 * meaning: every read and write of a shared instance resolves through the local
 * name the call was bound to, so a call with no name contributes nothing a later
 * pass can resolve. Refusing at build time is also free of regression risk,
 * since a call in this shape threw on every server render and no working code
 * can depend on it.
 */
export function unboundSharedCallDiagnostic(input: {
	readonly definitionName: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	const binding = `const ${input.definitionName}Instance = ${input.definitionName}()`;
	return {
		code: 'MARKLESS_SHARED_CALL_UNBOUND',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'a shared() call must be bound to a name',
		message: `shared() definition "${input.definitionName}" is called but its result is discarded.`,
		why: 'Reads and writes of a shared instance resolve through the name the call was bound to. An unbound call names nothing, so it lowers to no client behavior while the server render still tries to run it and throws.',
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.definitionName,
		suggestions: [
			{
				message: `Bind the call and read through the name: \`${binding}\`.`,
			},
			{
				message: 'Delete the call if nothing in this component reads the shared instance.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_CALL_UNBOUND',
	};
}

export function sharedReferenceShadowedDiagnostic(input: {
	readonly name: string;
	readonly componentName: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_SHARED_REFERENCE_SHADOWED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A shared() value is hidden by a local of the same name',
		message: `"${input.componentName}" reads the shared() value "${input.name}" and also declares its own "${input.name}".`,
		why: 'Reads of a shared() value lower to its graph nodes by name inside the component, so a second binding with that name would be read as the shared value too.',
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.name,
		suggestions: [
			{
				message: `Rename the local in "${input.componentName}", for example \`${input.name}Draft\`, so "${input.name}" names only the shared() value.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_REFERENCE_SHADOWED',
	};
}

export function sharedReferenceOutsideComponentDiagnostic(input: {
	readonly name: string;
	readonly definitionName: string;
	readonly factoryName?: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	const message = input.factoryName
		? `"${input.name}" is read directly inside the shared() callback of "${input.factoryName}". A callback reaches another definition only through a call.`
		: `"${input.name}" is read outside every component, where no shared() value of "${input.definitionName}" exists.`;
	return {
		code: 'MARKLESS_SHARED_REFERENCE_OUTSIDE_COMPONENT',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A shared() value is read outside a component',
		message,
		why: 'A shared() value belongs to a request, a container or a rendered widget, and only a component body knows which one. Read anywhere else, the code would reach the value before any request made it.',
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.name,
		suggestions: input.factoryName
			? [
					{
						message: `Call it inside the callback: \`const ${input.name}Value = ${input.name}()\`.`,
					},
				]
			: [
					{
						message: `Read "${input.name}" in the component that shows it, and pass what a helper needs as an argument: \`label(${input.name}.name)\`.`,
					},
				],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_REFERENCE_OUTSIDE_COMPONENT',
	};
}

export function sharedNamespaceReferenceDiagnostic(input: {
	readonly path: string;
	readonly definitionName: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_SHARED_NAMESPACE_REFERENCE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A shared() value read through a namespace import',
		message: `\`${input.path}\` reads the shared() value "${input.definitionName}" through a namespace import, which this build does not lower yet.`,
		why: 'A shared() value is lowered from the binding a component reads it through. Through a namespace object there is no such binding, so the read would reach no graph node.',
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.path,
		suggestions: [
			{
				message: `Import it by name from the module that exports it, then read it directly: \`import { ${input.definitionName} } from '<that module>'\` and \`${input.definitionName}.<field>\`.`,
			},
			{
				message: `Or keep the call form for now: \`const ${input.definitionName}Value = ${input.path}()\`.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_NAMESPACE_REFERENCE',
	};
}

// A shared() node id is a wire key spelled from the authored declaration name,
// so a returned cell set with no name has nothing to spell.
export function unnamedSharedReturnDiagnostic(input: {
	readonly definitionName: string;
	readonly apiName: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_SHARED_RETURN_UNNAMED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'a shared() factory must return named state',
		message: `shared() definition "${input.definitionName}" returns ${input.apiName}() directly, so the cells it returns have no name.`,
		why: 'A shared() cell is serialized under an id spelled from the name it was declared with, and every read of the instance resolves through that id. An inline call in return position declares no name, so no node exists, and each read of the instance falls back to the authored text and throws at render.',
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.definitionName,
		suggestions: [
			{
				message: `Name the cells and return the name: \`const s = ${input.apiName}(...); return s;\`.`,
			},
			{
				message:
					'Return a wrapper that spreads them when the factory also exposes methods: `return { ...s, toggle() { … } };`.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_RETURN_UNNAMED',
	};
}

export function sharedSeedUnresolvedValueDiagnostic(input: {
	readonly definitionName: string;
	readonly fieldName: string;
	readonly valueSource: string;
	readonly freeName: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_SHARED_SEED_UNRESOLVED_VALUE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'a shared() seed value has nothing to bind to',
		message: `The state() seed for "${input.fieldName}" in shared() definition "${input.definitionName}" is \`${input.valueSource}\`, and "${input.freeName}" is not a literal, a module-scope declaration of this file, an import, or a global.`,
		why: "A factory seed is re-evaluated in a module of its own, carrying only this file's module scope and imports. A name that is none of those has nothing to bind to there, so the seed throws a ReferenceError and the whole shape loses its fields — which then reads as an error at every consumer of the shape rather than here.",
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.valueSource,
		suggestions: [
			{
				message: `Seed "${input.fieldName}" with a literal, or with a module-scope \`const\` of this file that "${input.freeName}" can resolve to.`,
			},
			{
				message:
					'Compute the value inside a factory method or a computed() instead, where the instance is live.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_SEED_UNRESOLVED_VALUE',
	};
}

// A shared() definition that several components of its own module resolve is a
// widget family shape. Left without a scope it is app-scoped, so two of those
// widgets on one page silently share one graph. The warning makes the scope a
// choice instead of an omission; either spelling silences it.
export function implicitFamilyScopeDiagnostic(input: {
	readonly definitionName: string;
	readonly componentNames: ReadonlyArray<string>;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	const components = input.componentNames.join(', ');
	return {
		code: 'MARKLESS_SHARED_FAMILY_SCOPE_IMPLICIT',
		severity: 'warning',
		phase: 'semantic-graph',
		title: 'shared() family has no declared scope',
		message: `${input.componentNames.length} components in this file use shared() "${input.definitionName}" (${components}), and it has no scope, so there is one copy for the whole app.`,
		why: 'One copy is right when these components show the same value. It is wrong when they are the parts of a widget that a page uses twice, because both widgets then change together.',
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.definitionName,
		suggestions: [
			{
				message: `Write { scope: 'app' } to keep one value for the whole app, as it works now: right for a score that one component changes and another shows. Write { scope: 'subtree' } to give each widget its own value: right for the parts inside one component, such as a menu's button and list, and wrong for components that stand side by side, which then stop sharing.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_FAMILY_SCOPE_IMPLICIT',
	};
}

export function subtreeRootMissingDiagnostic(input: {
	readonly definitionName: string;
	readonly componentNames: ReadonlyArray<string>;
	readonly wrapperName?: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	const quoted = input.componentNames.map((name) => `"${name}"`);
	const users =
		quoted.length === 2
			? `${quoted[0]} and ${quoted[1]}`
			: `${quoted.slice(0, -1).join(', ')} and ${quoted.at(-1)}`;
	const wrapper = input.wrapperName ? ` (for example <${input.wrapperName}>)` : '';
	return {
		code: 'MARKLESS_SHARED_SUBTREE_ROOT_MISSING',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A subtree shared() value has no component that can be its widget root',
		message: `${users} share the subtree value "${input.definitionName}", but none of them wraps the others, so the build cannot tell where one widget ends.`,
		why: 'Each widget root starts its own copy of a subtree value and the parts inside it share that copy. Without a root, every part would start a copy of its own.',
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.definitionName,
		suggestions: [
			{
				message: `Read "${input.definitionName}" in the component that wraps them${wrapper}, or give it { scope: 'app' } if the whole page should share it.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_SUBTREE_ROOT_MISSING',
	};
}

export function subtreeSplitAcrossFilesDiagnostic(input: {
	readonly definitionName: string;
	readonly parentName: string;
	readonly childName: string;
	readonly childSource: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_SHARED_SUBTREE_SPLIT',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A subtree shared() widget is split across files',
		message: `"${input.childName}" from ${JSON.stringify(input.childSource)} starts its own copy of the subtree value "${input.definitionName}" inside "${input.parentName}", so one widget would hold two copies.`,
		why: 'A subtree value defined in a file with no component of its own is rooted separately in each file that uses it, so a part in another file starts a copy instead of joining the widget it is rendered in.',
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.definitionName,
		suggestions: [
			{
				message: `Move "${input.childName}" into the file of "${input.parentName}", so both are parts of one widget.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_SUBTREE_SPLIT',
	};
}

export function callbackSlotSourceDiagnostic(input: {
	readonly slotName: string;
	readonly componentName: string;
	readonly definitionName: string;
	readonly valueSource: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_CALLBACK_SLOT_SOURCE_UNSUPPORTED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A callback slot can only be filled by the widget root’s own callback prop',
		message: `"${input.componentName}" assigns ${input.valueSource} into the "${input.slotName}" callback slot of shared() "${input.definitionName}", and ${input.valueSource} is not one of this component's callback props.`,
		why: 'A callback slot is a compile-time route, not a stored value: the build records that this widget root’s callback prop answers the slot, and a part invoking the slot dispatches straight to the consumer’s handler. A local function has no consumer to route to, so nothing could be recorded and the call would silently do nothing.',
		...(input.span ? { primarySpan: input.span } : {}),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.valueSource,
		suggestions: [
			{
				message: `Declare the handler as a prop of ${input.componentName} and assign that prop: ${input.slotName} = <thatProp>.`,
			},
			{
				message:
					'To run widget-local logic on the same gesture, call it from the factory method that invokes the slot.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_CALLBACK_SLOT_SOURCE_UNSUPPORTED',
	};
}

export function unboundCallbackSlotDiagnostic(input: {
	readonly slotName: string;
	readonly definitionName: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_CALLBACK_SLOT_UNBOUND',
		severity: 'warning',
		phase: 'semantic-graph',
		title: 'A callback slot is invoked but no component fills it',
		message: `shared() "${input.definitionName}" invokes its "${input.slotName}" callback slot, but no component in this module assigns a callback prop into it.`,
		why: 'Without an assignment there is no widget root to route the call to, so the invocation can never reach a consumer and does nothing at runtime.',
		...(input.span ? { primarySpan: input.span } : {}),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.slotName,
		suggestions: [
			{
				message: `Assign the widget root's callback prop into the slot: <instance>.${input.slotName} = <thatProp>.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_CALLBACK_SLOT_UNBOUND',
	};
}

export function elementHandleRequiredDiagnostic(
	binding: SemanticElementHandleBinding,
	graphBinding: SemanticGraphBinding | undefined,
): SemanticGraphDiagnostic {
	const actual = graphBinding ? `${graphBinding.kind}()` : 'an unknown value';

	return {
		code: 'MARKLESS_ELEMENT_HANDLE_REQUIRED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'el expects an element() handle',
		message: `Cannot bind el={${binding.handleName}} because "${binding.handleName}" is ${actual}, not an element() handle.`,
		why: 'DOM elements are host resources. el can only bind element() handles so resume can recover the current DOM locator without serializing a DOM node.',
		primarySpan: binding.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		elementLocator: binding.hostNodeId,
		suggestions: [
			{
				message:
					'Create a handle with element<T>() and bind that handle with el={handle}. Keep DOM-backed resources in attach={...}.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_REQUIRED',
	};
}

export type ElementHandleMaybeAbsentReason =
	| { readonly kind: 'region'; readonly region: string; readonly decidedBy?: string }
	| { readonly kind: 'other-component'; readonly boundIn: string; readonly declaredIn: string }
	| { readonly kind: 'shared' }
	| { readonly kind: 'never-bound' };

/**
 * `element<T>()` promises the element is on the page whenever its component is,
 * which is what types `clip.play()` without `?.`; any binding that cannot keep
 * that promise is refused where it is written.
 */
export function elementHandleMaybeAbsentDiagnostic(input: {
	readonly handleName: string;
	readonly elementType?: string;
	readonly reason: ElementHandleMaybeAbsentReason;
	readonly line?: number;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	const type = input.elementType ?? 'Element';
	const declared = `element<${type}>()`;
	const optional = `element<${type} | undefined>()`;
	const at = input.line === undefined ? '' : ` on line ${input.line}`;
	const name = input.handleName;
	const reason = input.reason;
	const problem =
		reason.kind === 'region'
			? `el={${name}}${at} is inside ${reason.region}, ${reason.decidedBy ? `and ${reason.decidedBy} does not always render them` : 'so the element is only on the page some of the time'}`
			: reason.kind === 'other-component'
				? `"${name}"${at} is bound by ${reason.boundIn}, not by ${reason.declaredIn} where it is declared, so ${reason.declaredIn} cannot know whether the element is on the page`
				: reason.kind === 'shared'
					? `"${name}"${at} is created in a shared() factory, so the components that use it decide whether the element is rendered`
					: `"${name}"${at} is never bound with el={${name}} in this component, so the element is never on the page`;
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_MAYBE_ABSENT',
		title: 'element() handle may not be on the page',
		message: `"${name}" is declared ${declared}, which says the element is always on the page, but ${problem}. Declare it ${optional} and write ${name}?. where you use it.`,
		why: 'An element() handle typed without | undefined lets handlers call it without ?., which is only safe when the element renders whenever its component does.',
		span: input.span,
		suggestion:
			reason.kind === 'never-bound'
				? `Bind it with el={${name}} on an element that always renders, or declare it ${optional}.`
				: `Write const ${name} = ${optional}; and use ${name}?. where you read it.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_MAYBE_ABSENT',
	});
}

export function elementHandleArrayOptionalDiagnostic(input: {
	readonly handleName: string;
	readonly arrayType: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_ARRAY_OPTIONAL',
		title: 'An element() array handle cannot be undefined',
		message: `"${input.handleName}" is declared with an array type or undefined, but an array handle is never undefined: it is an empty array until its elements render. Declare it element<${input.arrayType}>().`,
		why: 'An array handle answers the elements on the page right now, in page order, so "none yet" is an empty array rather than undefined.',
		span: input.span,
		suggestion: `Write element<${input.arrayType}>() and check its length where you read it.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_ARRAY_OPTIONAL',
	});
}

export function elementHandlePropUnsupportedDiagnostic(
	binding: SemanticElementHandleBinding,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_PROP_UNSUPPORTED',
		title: 'Nested prop-forwarded element handles are not supported yet',
		message: `Cannot bind el={${binding.handleName}} because this slice only supports element handles passed as direct component props, not through arrays or nested object props.`,
		why: 'Direct prop forwarding has one parent-owned element() handle for one child prop. Array and nested object containers need deeper edge tracking before the compiler can prove the owning handle.',
		span: binding.sourceSpan,
		suggestion:
			'Pass the element() handle as its own component prop for now, or bind it in the component that renders the host element.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_PROP_UNSUPPORTED',
	});
}

export function elementHandlePropUnresolvedDiagnostic(
	binding: SemanticElementHandleBinding,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_PROP_UNSUPPORTED',
		title: 'Nested prop-forwarded element handles are not supported yet',
		message: `Cannot bind el={${binding.handleName}} because no component in this file passes this prop one element() handle. A handle passed down as a prop, through any number of components, can be bound only by a component in the file that declares the handle.`,
		why: 'The compiler finds the handle a prop carries by following the components that pass it, and it reads those only in the file it is compiling; a component rendered from another file, or passed different handles by different callers, names no one handle.',
		span: binding.sourceSpan,
		suggestion:
			'Keep the components that pass the handle down in the file that declares it, or declare the handle in a shared() that both the page and this component call, and bind it here with el={...}.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_PROP_UNSUPPORTED',
	});
}

export function unboundElementHandleDiagnostic(input: {
	readonly handleName: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_ELEMENT_HANDLE_UNBOUND',
		severity: 'warning',
		phase: 'semantic-graph',
		title: 'element() handle is read before it is bound',
		message: `Reading element handle "${input.source}" will produce undefined because "${input.handleName}" is never bound with el={${input.handleName}} in this component.`,
		why: 'element() handles are DOM locator references, not state. A read is only useful after the handle has a host element binding that resume can locate.',
		primarySpan: input.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: input.source,
		suggestions: [
			{
				message:
					'Bind the handle to one host element with el={handle}, or remove the read if undefined is intentional.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_UNBOUND',
	};
}

/**
 * A roster count is answered late on the server, and that is the whole reason
 * this refusal exists.
 *
 * Server render is one forward pass, and the part asking how many members the
 * family has renders before - or in the middle of - the members it is counting.
 * So the render writes a placeholder and the composed page answers it. A
 * placeholder survives being PRINTED and does not survive being SPENT: the
 * arithmetic runs on the placeholder string, ships whatever that produces, and
 * nothing downstream can tell the difference.
 */
export function rosterCountSpentDiagnostic(input: {
	readonly computedName: string;
	readonly componentName: string;
	readonly operation: string;
	readonly source: string;
	/** Set when the count reached this component as a prop, so the author can find it. */
	readonly heldBy?: string;
	readonly derivedIn?: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	const arrivedAs =
		input.heldBy && input.derivedIn
			? ` The prop carries "${input.heldBy}", the roster count ${input.derivedIn} derives.`
			: '';
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ROSTER_COUNT_NOT_A_NUMBER',
		title: 'roster count is spent as a number before the page can answer it',
		message: `Cannot spend the roster count "${input.computedName}" in ${input.operation} ("${input.source}") in ${input.componentName}: at server render the count is a placeholder the renderer resolves once the page has composed, so only a bare read printed as text or as an attribute value carries it.${arrivedAs}`,
		why: 'A count is how many parts END UP in the family instance, and a single forward render pass cannot know that when the asker renders. The render writes a placeholder and the served page answers every one it wrote, which a printed value carries and an operation destroys - the comparison or the arithmetic runs against the placeholder string and paints a wrong value silently.',
		...(input.span ? { span: input.span } : {}),
		suggestion: `Print ${input.computedName} on its own - {${input.computedName}}, an attribute value, or a \${${input.computedName}} slot in a template literal - and do the arithmetic in an event handler or in CSS, where the count is a number.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_ROSTER_COUNT_NOT_A_NUMBER',
	});
}

/**
 * A derive body can never observe a handle: the element is bound on the DOM and
 * only a handler-shaped symbol is rewritten into the lookup that answers it, so
 * the derivation reads `undefined` and publishes a value built out of it. That
 * is refused rather than warned, because there is no reading of the code where
 * the author wanted the word "undefined".
 */
export function elementHandleDeriveReadDiagnostic(input: {
	readonly handleName: string;
	readonly source: string;
	readonly derivedName: string;
	readonly componentName: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_UNBOUND',
		title: 'element() handle is read before it is bound',
		message: `Cannot read element handle "${input.source}" inside computed "${input.derivedName}" in ${input.componentName}: element() handles are DOM-bound and readable only in event handlers, so "${input.handleName}" is undefined on every derivation.`,
		why: 'A derive body runs on the graph, where an element node holds no value. Only handler-shaped reads are rewritten into the DOM lookup that answers a handle, so a handle read in a derive compiles and then publishes a value built out of undefined.',
		suggestion:
			'Measure the element in an event handler and write the result to a state cell the derive reads, or drop the handle read from the derive body.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_UNBOUND',
	});
}

/**
 * A dangling IDREF handle is an error, not a warning, and it is its own code
 * rather than a promotion of MARKLESS_ELEMENT_HANDLE_UNBOUND.
 *
 * The two failures are not the same failure. An unbound handle READ renders
 * `undefined` where you can see it, and `// markless-allow` can legitimately
 * say the read is intentional - which only works because that code is a
 * warning; markless-allow cannot suppress errors. A dangling IDREF renders
 * nothing wrong at all: the page looks right, the relationship is simply
 * absent, and nothing downstream ever notices. That is the worst accessibility
 * bug class there is, so it stops the build and cannot be waived.
 */
export function unboundIdrefElementHandleDiagnostic(
	reference: PendingElementHandleIdref,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_IDREF_UNBOUND',
		title: 'element() handle is referenced but never bound',
		message: `Cannot resolve ${reference.attributeName}={${reference.source}} because "${reference.handleName}" is never bound with el={${reference.handleName}} in this component.`,
		why: 'An IDREF position names another element. With no el={handle} binding there is no element to name, so the compiler would emit an attribute pointing at nothing - a silently broken relationship that renders correctly and helps nobody.',
		span: reference.sourceSpan,
		suggestion: `Bind the handle to the element it names with el={${reference.handleName}}, or remove the ${reference.attributeName} attribute.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_IDREF_UNBOUND',
	});
}

/**
 * An IDREF position takes handles written directly: one, or a static array of
 * them where the platform defines the attribute as a list. Joins, choices, and
 * arrays the compiler cannot read at build time are refused rather than lowered.
 *
 * Refusal is a decision about ownership, not difficulty. A recombined value
 * would make the compiler mint ids it cannot see the order of, and id SPELLING
 * is not something these records own. A refusal is loud and reversible; a silent
 * join would bake one emitter's spelling into the graph.
 *
 * `reason` narrows the message for the two places a static list is still wrong:
 * an attribute HTML defines as single-valued, and a component tag, where the id
 * crosses the edge as one prop value rather than as markup this module writes.
 */
export function compositeIdrefElementHandleDiagnostic(input: {
	readonly attributeName: string;
	readonly source: string;
	readonly span?: SourceSpan;
	readonly reason?: 'single-valued' | 'component-edge';
}): SemanticGraphDiagnostic {
	const message =
		input.reason === 'single-valued'
			? `Cannot resolve ${input.attributeName}={${input.source}}. ${input.attributeName} names exactly one element, so it takes one element() handle rather than a list.`
			: input.reason === 'component-edge'
				? `Cannot resolve ${input.attributeName}={${input.source}}. The id crosses the component edge as one value, so a list of handles is only available on an element this component renders itself.`
				: `Cannot resolve ${input.attributeName}={${input.source}}. An IDREF position takes element() handles written directly, not a join, a choice between handles, or an array the compiler cannot read while compiling.`;
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_IDREF_COMPOSITE',
		title: 'One element() handle per IDREF attribute',
		message,
		why: 'The compiler resolves the relationship and the emitter mints the id. Combining handles would require the compiler to spell and order ids it cannot see, and id spelling is not something this record owns.',
		span: input.span,
		suggestion: `Reference one element() handle directly, as ${input.attributeName}={handle}.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_IDREF_COMPOSITE',
	});
}

/**
 * A handle bound inside a keyed repeat locates one element per row. Naming it
 * from an IDREF position asks which row, and this slice deliberately does not
 * answer: per-row identity belongs with the code that owns row identity.
 * Refusing keeps the ambiguity visible instead of resolving it to row one.
 */
export function rowOwnedIdrefElementHandleDiagnostic(
	reference: PendingElementHandleIdref,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_IDREF_ROW_OWNED',
		title: 'A repeated element() handle cannot be named by an IDREF',
		message: `Cannot resolve ${reference.attributeName}={${reference.source}} because "${reference.handleName}" is bound inside a keyed repeat, so it names one element per row rather than one element.`,
		why: 'Every row owns its own element and would need its own id. One authored handle cannot name one of them, and picking a row silently would make the relationship point at whichever row happened to render first.',
		span: reference.sourceSpan,
		suggestion:
			'Bind a separate element() handle outside the repeat for the element this attribute names, or move the relationship inside the row so each row names its own element.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_IDREF_ROW_OWNED',
	});
}

/**
 * The widget root is the component that resolves the factory, and it renders
 * BEFORE the token naming its own instance exists: that token is written into
 * the seed map the root hands its parts. A part reads it; the root cannot. The
 * same holds for a factory whose scope is not `subtree`, where one handle would
 * name one element per page rather than one per rendered widget.
 */
export function widgetRootIdrefElementHandleDiagnostic(
	reference: PendingElementHandleIdref,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_IDREF_WIDGET_ROOT',
		title: 'This shared() element() handle cannot be named by an IDREF here',
		message: `Cannot resolve ${reference.attributeName}={${reference.source}} because "${reference.handleName}" is declared in a shared() factory that is not { scope: 'subtree' }.`,
		why: 'A subtree-scoped factory is one graph per rendered widget, so the minted id has to carry which widget it belongs to. That token exists for every rendered widget, its root included, and never exists for an app-wide factory.',
		span: reference.sourceSpan,
		suggestion:
			"Give the factory { scope: 'subtree' } and keep both ends of the relationship inside one rendered widget.",
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_IDREF_WIDGET_ROOT',
	});
}

/**
 * An authored id on an element an IDREF names is written on both sides, so it
 * has to be one both can read: written out, or a prop. Any other would leave
 * the reference naming nothing.
 */
export function idrefElementHandleIdConflictDiagnostic(input: {
	readonly handleName: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_IDREF_ID_CONFLICT',
		title: 'The id of an element that another one names is worked out in place',
		message: `Cannot read the id of el={${input.handleName}} where another element names it: it is neither a fixed text nor a prop.`,
		why: 'What names the element writes the same id, and may be drawn first. A fixed text or a prop is known by then; a value worked out on the element is not.',
		span: input.span,
		suggestion:
			'Write the id as a fixed text or pass it in as a prop, or leave it out: Markless then gives the element one.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_IDREF_ID_CONFLICT',
	});
}

/** A build shows this only for a caller that hands the element an id that can change. */
export function elementOwnIdChangesDiagnostic(input: {
	readonly handleName: string;
	readonly componentName: string;
	readonly prop: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return {
		...semanticGraphDiagnostic({
			code: 'MARKLESS_ELEMENT_OWN_ID_CHANGES',
			severity: 'warning',
			title: 'This id is read once, but it can change',
			message: `The id of el={${input.handleName}} is read once, when the page is drawn: other elements name it.`,
			why: 'A label, a description or a button that names the element writes the same id. Following a later change on the element alone would leave them naming nothing, so none of them follows it.',
			span: input.span,
			suggestion: `Pass \`${input.prop}\` an id that stays the same.`,
			docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_OWN_ID_CHANGES',
		}),
		decidedByProps: { componentName: input.componentName, props: [input.prop], warns: true, atCallers: true },
	};
}

/** An id read from state on a part that a branch draws again, while what names the part stands outside it. */
export function elementOwnIdRedrawnDiagnostic(input: {
	readonly part: string;
	readonly source: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_OWN_ID_CHANGES',
		severity: 'warning',
		title: 'This id is not used, because it can change',
		message: `${input.part} gets its id from ${input.source}, which can change or is only known once the part is drawn, so Markless gives it one of its own.`,
		why: 'What names the part, such as its label, writes its id once, when the page is drawn. The branch the part stands in can be drawn again after the change, and the label would then name nothing.',
		span: input.span,
		suggestion: `Pass \`id\` an id that stays the same.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_OWN_ID_CHANGES',
	});
}

/** A part's id that is worked out in a component whose caller may write the part's label. */
export function elementOwnIdHiddenDiagnostic(input: {
	readonly part: string;
	readonly componentName: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_OWN_ID_HIDDEN',
		severity: 'warning',
		title: 'This id is not used, because its caller cannot read it',
		message: `${input.part} gets an id that <${input.componentName}> works out itself, so Markless gives it one of its own.`,
		why: `What names the part, such as its label, can be written where <${input.componentName}> is used. It is drawn from what is known there, so it could not write an id worked out inside.`,
		span: input.span,
		suggestion: `Write the id as a fixed text, or pass the whole id to <${input.componentName}> as a prop.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_OWN_ID_HIDDEN',
	});
}

/** One part, drawn in two arms that do not give it the same id. */
export function elementOwnIdPerArmDiagnostic(input: {
	readonly part: string;
	readonly ids: ReadonlyArray<string>;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
			code: 'MARKLESS_ELEMENT_OWN_ID_PER_ARM',
			severity: 'warning',
			title: 'This id is not used, because another branch does not give it',
			message: `${input.part} has the id ${input.ids[0]} in one branch and ${input.ids[1] ?? 'none'} in another, so Markless gives it one of its own in both.`,
			why: 'What names the part, such as its label, writes its id once, when the page is drawn. After the branch changes it would still write the first one, and name nothing.',
			span: input.span,
			suggestion: 'Give the part the same id in every branch.',
			docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_OWN_ID_PER_ARM',
	});
}

/**
 * `anchorName` / `positionAnchor` as an attribute. Refused rather than written:
 * neither is an HTML attribute, so a browser reading the emitted markup would
 * find `anchorname="..."` and ignore it, leaving the popup positioned against
 * its containing block and looking merely misplaced.
 */
export function cssAnchorAttributeDiagnostic(input: {
	readonly attributeName: string;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_CSS_ANCHOR_ATTRIBUTE',
		title: 'CSS anchoring is regular CSS',
		message: `Cannot write ${input.attributeName} as an attribute. CSS anchoring is regular CSS - declare anchor-name/position-anchor in a <style> block or your stylesheet.`,
		why: 'An element takes the attributes HTML defines. anchor-name and position-anchor are CSS properties with no HTML attribute of the same name, so nothing on the page would read them.',
		span: input.span,
		suggestion:
			'Declare the anchor in a <style> block in this file, or in your stylesheet, and select the element the way you select it for any other style.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_CSS_ANCHOR_ATTRIBUTE',
	});
}

export function elementHandleRenderReadDiagnostic(input: {
	readonly handleName: string;
	readonly source: string;
	readonly sourceSpan?: SourceSpan;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_RENDER_READ',
		title: 'DOM handles cannot be read while rendering',
		message: `Cannot render "${input.source}" because "${input.handleName}" is an element() handle, not serializable graph state.`,
		why: 'During initial render the browser DOM element does not exist, and browser resume does not rerun component bodies. Element handles are available to lazy event or behavior code after resume locates the host node.',
		span: input.sourceSpan,
		suggestion:
			'Read DOM properties inside an event handler or attach behavior, and render serializable state() or computed() data instead.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_RENDER_READ',
	});
}

/**
 * An IDREF names exactly ONE element, and an array-typed handle names a set.
 * Lifting the duplicate refusal for ordinary `el=` bindings answered "which
 * element does a resumed handle locate" with an order, but `aria-labelledby`
 * has no order to ride - it would have to pick a member, and picking silently
 * is the defect.
 */
export function pluralIdrefElementHandleDiagnostic(
	reference: PendingElementHandleIdref,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_ELEMENT_HANDLE_PLURAL_IDREF',
		title: 'An array-typed element() handle cannot fill this position',
		message: `Cannot resolve ${reference.attributeName}={${reference.source}} because "${reference.handleName}" is declared as an array (element<T[]>()), so it names an ordered set of elements rather than one.`,
		why: 'This attribute points at exactly one element. A handle declared with an array type argument may be bound on many elements, and an IDREF carries no order to say which member it means, so the compiler would have to pick one silently.',
		span: reference.sourceSpan,
		suggestion: `Declare a second, single element() handle for the one element this attribute points at and bind it there, leaving "${reference.handleName}" for the set.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_PLURAL_IDREF',
	});
}

export function duplicateElementHandleDiagnostic(
	binding: SemanticElementHandleBinding,
): SemanticGraphDiagnostic {
	const repeated = binding.keyedRepeatScopeIds.length > 0;
	return {
		code: 'MARKLESS_ELEMENT_HANDLE_DUPLICATE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'element() handle is bound more than once',
		message: repeated
			? `Cannot bind element handle "${binding.handleName}" inside a keyed repeat because one authored handle would point at many row host elements. ${DEBUGGING_PLAYBOOK_HINT}`
			: `Cannot bind element handle "${binding.handleName}" to multiple live host elements. ${DEBUGGING_PLAYBOOK_HINT}`,
		why: repeated
			? 'Each repeated row has its own DOM locator, so one handle declared as a single element cannot say which row it means.'
			: 'A resumed element handle declared as a single element must resolve to one current DOM locator. Binding it to multiple live elements would make lazy event code ambiguous.',
		primarySpan: binding.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		elementLocator: binding.hostNodeId,
		suggestions: [
			{
				// The widening is the type argument and nothing else, and it must be
				// written literally: the graph reads the spelling, not a resolved
				// type, so an alias for the array type still reads as one element.
				message: `Declare the handle as an ordered set by widening its type argument to an array - element<HTMLElement[]>() - written literally as T[], Array<T> or readonly T[]. Reads then answer every bound element in document order. Otherwise create a separate element() handle for each host element.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_HANDLE_DUPLICATE',
	};
}

export function rowHandleInsideBlockDiagnostic(
	binding: SemanticElementHandleBinding,
	block: string,
): SemanticGraphDiagnostic {
	const handle = `el={${binding.handleName}}`;
	return {
		code: 'MARKLESS_ROW_ELEMENT_HANDLE_UNSUPPORTED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'This is not a row-ownable element() handle',
		message: `Cannot bind ${handle} inside ${block} in a @for row: ${binding.handleName} would never hold this element. Put ${handle} on the row's own element, or on an element of the row around ${block}.`,
		why: 'The browser finds the elements of a row by their place in the row, and that place is only fixed for elements every row has. An element inside @if, @switch, @try or the children of a component has none.',
		primarySpan: binding.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		elementLocator: binding.hostNodeId,
		suggestions: [
			{
				message: `Write <span ${handle}> around ${block} instead of inside it. To use only some of the rows, check the row's item in the handler.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ROW_ELEMENT_HANDLE_UNSUPPORTED',
	};
}

export function unsupportedRowElementHandleDiagnostic(
	binding: SemanticElementHandleBinding,
): SemanticGraphDiagnostic {
	const nested = binding.keyedRepeatScopeIds.length > 1;
	return {
		code: 'MARKLESS_ROW_ELEMENT_HANDLE_UNSUPPORTED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'This is not a row-ownable element() handle',
		message: `Cannot bind el={${binding.handleName}} inside ${nested ? 'a @for nested in another @for row: nested rows own no element() handle slot yet' : 'a keyed repeat'}. A row host takes a declared element() handle, named directly (el={row}) or as one member off a shared() instance (el={select.optionEls}). ${DEBUGGING_PLAYBOOK_HINT}`,
		why: 'The keyed row record owns one host slot per authored handle and repeat key. Forwarded props, deeper paths, and nested repeat scopes do not identify one compiler-proven row-owned slot.',
		primarySpan: binding.sourceSpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		elementLocator: binding.hostNodeId,
		suggestions: [
			{
				message:
					'Declare the handle with const row = element<HTMLElement[]>() in this component or in the shared() factory the row reads, then bind el={row} - or el={family.row} - directly on the keyed row host.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ROW_ELEMENT_HANDLE_UNSUPPORTED',
	};
}

export function repeatKeyRequiredDiagnostic(input: {
	readonly node: SourceNode;
	readonly itemName: string;
	readonly collectionSource: string;
	/** The list is not state, such as a constant of the file. */
	readonly plain: boolean;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_REPEAT_KEY_REQUIRED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'This @for needs a key',
		message: !input.plain
			? `@for (const ${input.itemName} of ${input.collectionSource}) repeats reactive state without a key. When ${input.collectionSource} changes, the rows of this list have no identity to update, reorder, or resume by.`
			: `@for (const ${input.itemName} of ${input.collectionSource}) has no key. Every @for needs one, also over a list that is not state.`,
		why: 'A keyed loop item keeps its state, events, and DOM attached to the same logical item across reorder, insert, and delete; without a key there is no stable identity root.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message: `Add a stable domain key such as \`@for (const ${input.itemName} of ${input.collectionSource}; key ${input.itemName}.id)\`, or key by position with \`index i; key i\` when state should follow the slot.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_REPEAT_KEY_REQUIRED',
	} as SemanticGraphDiagnostic;
}

export function repeatCollectionUnreadableDiagnostic(input: {
	readonly node: SourceNode;
	readonly itemName: string;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_REPEAT_COLLECTION_UNREADABLE',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'This @for collection cannot be read',
		message: `@for (const ${input.itemName} of ...) has a collection the compiler could not read back as an expression, so the repeat has neither a state graph node nor an authored expression to take its rows from. It would render no rows at all.`,
		why: 'Rows come either from a reactive graph read or from the authored collection expression evaluated in module scope; a repeat with neither has no source of rows on the server or in the browser.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message: `Loop over a named collection, such as \`@for (const ${input.itemName} of items; key ${input.itemName}.id)\` where \`items\` is state, a module constant, or an import.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_REPEAT_COLLECTION_UNREADABLE',
	} as SemanticGraphDiagnostic;
}

// Same code as the unreadable-collection refusal: both say this @for has no
// source of rows it could evaluate. The text is specific to the undeclared root
// so the fix is the one the author actually needs.
export function repeatCollectionUndeclaredDiagnostic(input: {
	readonly node: SourceNode;
	readonly itemName: string;
	readonly collectionSource: string;
	readonly rootName: string;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_REPEAT_COLLECTION_UNREADABLE',
		title: 'This @for collection names nothing',
		message: `@for (const ${input.itemName} of ${input.collectionSource}) is rooted in \`${input.rootName}\`, which this module declares nowhere and imports nowhere. The repeat has no graph cell to read and no binding its authored expression could evaluate against.`,
		why: 'The collection expression is re-emitted into the server render module, where an undeclared name throws a ReferenceError on the first render.',
		span: sourceSpan(input.node, input.filename),
		suggestion: `Declare \`${input.rootName}\` as a \`state()\` cell or a \`computed()\` in this component or its shared family, or correct the spelling if it was meant to name one that exists.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_REPEAT_COLLECTION_UNREADABLE',
	});
}

const REACTIVE_READ_NOUN = {
	state: 'state cell',
	computed: 'computed value',
	prop: 'component prop',
} as const;

export function repeatFrozenRowsDiagnostic(input: {
	readonly node: SourceNode;
	readonly itemName: string;
	readonly collectionSource: string;
	readonly rootName: string;
	readonly readSource: string;
	readonly readKind: keyof typeof REACTIVE_READ_NOUN;
	readonly readBy: 'row' | 'list';
	/** The read is made by a function of the component the row calls. */
	readonly inFunction?: true;
	readonly nested: boolean;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const byRow = input.readBy === 'row';
	return semanticGraphDiagnostic({
		code: 'MARKLESS_REPEAT_ROWS_FROZEN',
		severity: byRow && !input.inFunction ? 'error' : 'warning',
		title: 'This @for renders its rows once and never updates them',
		message: `@for (const ${input.itemName} of ${input.collectionSource}) takes its rows from \`${input.rootName}\`, which is neither a state cell nor a computed, and the compiler cannot recompute it in the browser${input.nested ? ' from inside the row of the enclosing @for' : ' (it is built from a component-body value that only exists during the first render)'}. The ${byRow ? (input.inFunction ? 'row body calls a function that' : 'row body') : 'list'} reads \`${input.readSource}\`, a ${REACTIVE_READ_NOUN[input.readKind]} that can change after that render, and those rows would silently keep their first-render values.`,
		why: 'A keyed repeat updates its rows through the graph node its collection resolves to. A module constant or a `const` built from props, state and module values is turned into one automatically; a collection the browser cannot rebuild renders its rows once, so any reactive read inside a row would freeze at its first-render value.',
		span: sourceSpan(input.node, input.filename),
		suggestion: `Build the rows from values the browser can recompute: a module-level \`const ${input.rootName} = [...]\`, \`const ${input.rootName} = state([...])\`, or \`const ${input.rootName} = computed(() => ...)\` inside the component${input.nested ? ', declared outside the enclosing @for' : ''}; or keep the rows static by reading only \`${input.itemName}\` inside them.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_REPEAT_ROWS_FROZEN',
	});
}

export function timerInBodyDiagnostic(input: {
	readonly timer: 'setInterval' | 'setTimeout';
	readonly clear: 'clearInterval' | 'clearTimeout';
	readonly span: SourceSpan | undefined;
}): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_TIMER_IN_BODY',
		severity: 'warning',
		title: 'A component body is the wrong place for a timer',
		message: `This \`${input.timer}\` is in the component's body. A page drawn ahead, on a server or in a build, opens without starting it. In a part the browser draws itself it may start, and then nothing stops it when that part goes away.`,
		why: 'The body is there to draw the component. On a server it runs again for each visitor. In the browser only the lines behind a value the markup or a handler reads run, so a timer starts there only when it is one of them.',
		span: input.span,
		suggestion: `Start it in an \`attach\` on an element, which runs in the browser, and stop it when the element goes away: \`<main attach={() => { const timer = ${input.timer}(() => { … }, 1000); return () => ${input.clear}(timer); }}>\`.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_TIMER_IN_BODY',
	});
}

export function pageTitleIgnoredDiagnostic(span: SourceSpan | undefined): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_PAGE_TITLE_IGNORED',
		severity: 'warning',
		title: 'A page has a <title> that the browser passes over',
		message:
			'This page has its own <title>, but document.tsui has one too. The browser tab shows the one from document.tsui when someone opens this page.',
		why: 'document.tsui is drawn around every page, so its <title> comes first in the HTML, and a browser uses the first one it finds.',
		span,
		suggestion:
			'Remove the <title> from document.tsui and give each page its own. To keep one title for every page, remove this one.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_PAGE_TITLE_IGNORED',
	});
}

export function repeatKeyIsIndexDiagnostic(input: {
	readonly node: SourceNode;
	readonly itemName: string;
	readonly indexName: string;
	readonly collectionSource: string;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_REPEAT_KEY_IS_INDEX',
		severity: 'warning',
		phase: 'semantic-graph',
		title: 'Keying by index makes row identity follow the position',
		message: `key ${input.indexName} identifies each row of ${input.collectionSource} by its position, not by its data. If ${input.collectionSource} reorders, inserts, or deletes, any row-local state, event wiring, and DOM reuse stay with the slot number.`,
		why: 'The key is the identity root for a repeated graph scope; a positional key pins that scope to the slot, which is only correct when state genuinely belongs to the position.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message: `Key by a stable field of the item when state belongs to the item, such as \`@for (const ${input.itemName} of ${input.collectionSource}; key ${input.itemName}.id)\`. Keep \`key ${input.indexName}\` when state should follow the slot.`,
			},
			{
				message:
					'To silence this warning for one site, add `// markless-allow MARKLESS_REPEAT_KEY_IS_INDEX: state follows the slot intentionally` on the @for header line.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_REPEAT_KEY_IS_INDEX',
	} as SemanticGraphDiagnostic;
}

export function repeatKeyUnstableDiagnostic(input: {
	readonly keyNode: SourceNode;
	readonly itemName: string;
	readonly collectionSource: string;
	readonly keySource: string;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_REPEAT_KEY_UNSTABLE',
		severity: 'error',
		phase: 'semantic-graph',
		title: '@for key must identify the item stably',
		message: `key ${input.keySource} is not built from ${input.itemName} alone. A key may be the item (\`key ${input.itemName}\`), a path on it (\`key ${input.itemName}.id\`), a template literal or string + join of such paths (key \`\${${input.itemName}.id}:\${${input.itemName}.size}\`), or the row's position (\`index i; key i\`). Row state, event wiring, and DOM reuse follow the key, and the browser computes each row's key without loading page code, so a key that calls a function or reads anything besides the row item cannot match rows of ${input.collectionSource} with themselves.`,
		why: 'The key is the stable identity root for a repeated graph scope across reorder, insert, delete, and resume; a value that is not derived from the item or its position cannot identify anything.',
		primarySpan: sourceSpan(input.keyNode, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message: `Key by a stable field of ${input.itemName}, such as \`key ${input.itemName}.id\`, join fields into one string when no single field is unique, or key by position with \`index i; key i\` when state should follow the slot. A key a function computes can be stored on each item as a field.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_REPEAT_KEY_UNSTABLE',
	} as SemanticGraphDiagnostic;
}

export function repeatItemPatternUnsupportedDiagnostic(input: {
	readonly pattern: SourceNode;
	readonly patternSource: string;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_REPEAT_ITEM_PATTERN_UNSUPPORTED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'This @for loop name cannot be destructured this way',
		message: `@for (const ${input.patternSource} of ...) uses a default value, a rest element or a computed key. A destructured loop name may only pick array positions and named fields, so this list would render no rows.`,
		why: 'Each name a destructured loop name binds is read straight off the row item at a fixed position or field; a default, a rest element or a computed key has no fixed place on the item.',
		primarySpan: sourceSpan(input.pattern, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Loop with a plain name and read the fields off it, such as `@for (const row of rows; key row.id) { <li>{row.name ?? "none"}</li> }`.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_REPEAT_ITEM_PATTERN_UNSUPPORTED',
	} as SemanticGraphDiagnostic;
}

export function detachedContentDynamicDiagnostic(
	node: SourceNode,
	ownerTagName: string,
	state: Pick<WalkState, 'filename' | 'source'>,
): SemanticGraphDiagnostic {
	const source = expressionSource(node, state.source);
	const where =
		ownerTagName.toLowerCase() === 'template'
			? `<template> content is parsed into template.content, outside the page`
			: `the content of <${ownerTagName}> is parsed as text, not as elements`;
	return {
		code: 'MARKLESS_DETACHED_CONTENT_DYNAMIC',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'Content inside a <template> or a raw-text element must be static',
		message: `\`${source}\` inside <${ownerTagName}> needs the page to find it again in the browser, but ${where}, so no handler, binding, or component there can ever run or update.`,
		why: 'The browser resumes a server-rendered page by counting its elements in document order. The HTML parser keeps what a <template> or a raw-text element such as <noscript> holds out of that order, so nothing inside one can be located, and a handler or binding there would be silently dead.',
		primarySpan: sourceSpan(node, state.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message: `Keep the <${ownerTagName}> content to plain elements, text, and literal attribute values. Move anything interactive outside it, and clone the template content from a handler or attach if it must become live.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_DETACHED_CONTENT_DYNAMIC',
	};
}

export function attachHostElementRequiredDiagnostic(
	ownerTagName: string | null,
	value: SourceNode,
	state: Pick<WalkState, 'filename' | 'source'>,
): SemanticGraphDiagnostic {
	const source = expressionSource(value, state.source);
	const owner = ownerTagName ? `<${ownerTagName}>` : 'a non-host element';

	return {
		code: 'MARKLESS_ATTACH_HOST_ELEMENT_REQUIRED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'attach can only be bound to host elements',
		message: `Cannot bind attach={${source}} on component ${owner}. attach installs DOM behavior and needs a concrete host element owner.`,
		why: 'Element behaviors are resumed by locating the owning DOM element. A component is not a DOM locator and may render zero, one, or many host nodes.',
		primarySpan: sourceSpan(value, state.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Move attach={...} to a host element such as <canvas>, or make the component forward behavior to a known host element in its own TSUI body.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ATTACH_HOST_ELEMENT_REQUIRED',
	};
}

export function rowBehaviorInputUnsupportedDiagnostic(
	argument: SourceNode,
	state: Pick<WalkState, 'filename' | 'source'>,
): SemanticGraphDiagnostic {
	const source = expressionSource(argument, state.source);
	return {
		code: 'MARKLESS_ROW_BEHAVIOR_INPUT_UNSUPPORTED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'An attach argument reads its row in a way the browser cannot pass',
		message: `${source} is an argument of attach on an element in a @for row. A row's attach gets the row item or a field path in it (row, row.id, row.owner.name), a constant, or state, but ${source} reads the row another way, so the browser would pass undefined.`,
		why: 'Each row runs its attach with arguments read from that row when it starts and again whenever they change. The browser can read a field path of the row item, but not the row index, a row of an enclosing @for, or an expression computed from the row.',
		primarySpan: sourceSpan(argument, state.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message: `Pass the row item or a field of it, and compute ${source} inside the attach function from that.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ROW_BEHAVIOR_INPUT_UNSUPPORTED',
	};
}

/**
 * overlay marks structural elevation and carries no inputs, so its value has to
 * be readable at compile time. A non-literal is refused rather than lowered:
 * there is no dependency edge that could re-elevate the host when it changes.
 */
export function overlayValueUnsupportedDiagnostic(input: {
	readonly source: string;
	readonly carrier: 'attribute' | 'spread';
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	const bound =
		input.carrier === 'spread'
			? `Cannot carry overlay through {...${input.source}}`
			: `Cannot bind overlay={${input.source}}`;

	return semanticGraphDiagnostic({
		code: 'MARKLESS_OVERLAY_VALUE_UNSUPPORTED',
		title: 'overlay accepts only a literal',
		message: `${bound}. overlay must be written on the element itself as bare \`overlay\`, \`overlay={true}\`, or \`overlay={false}\`.`,
		why: 'Elevation is structural, not reactive. The overlay record carries no inputs, so it has no dependencies and can never re-run; a value that varies at runtime would have nothing to re-elevate the element.',
		span: input.span,
		suggestion:
			'Let `@if` decide whether the element exists and keep `overlay` a literal on the element inside the branch.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_OVERLAY_VALUE_UNSUPPORTED',
	});
}

/**
 * Mirrors MARKLESS_ATTACH_HOST_ELEMENT_REQUIRED. overlay cannot be prop-forwarded
 * either, because `overlay={props.overlay}` is non-literal by design - so a
 * component-level overlay would be useless but silent without this diagnostic.
 */
export function overlayHostElementRequiredDiagnostic(input: {
	readonly ownerTagName: string | null;
	readonly span?: SourceSpan;
}): SemanticGraphDiagnostic {
	const owner = input.ownerTagName ? `<${input.ownerTagName}>` : 'a non-host element';

	return semanticGraphDiagnostic({
		code: 'MARKLESS_OVERLAY_HOST_ELEMENT_REQUIRED',
		title: 'overlay can only be marked on host elements',
		message: `Cannot mark overlay on component ${owner}. overlay elevates one concrete host element above the rest of the UI and needs a host element owner.`,
		why: 'Elevation is applied to a DOM element. A component is not a DOM locator and may render zero, one, or many host nodes, and overlay cannot be forwarded to one as a prop because its value must be a literal.',
		span: input.span,
		suggestion:
			'Move overlay onto the host element that should be elevated, inside the component TSUI body.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_OVERLAY_HOST_ELEMENT_REQUIRED',
	});
}

type AttributeDisciplineNode = { readonly node: SourceNode; readonly filename: string };

export function eventSpreadUnsupportedDiagnostic(
	input: AttributeDisciplineNode & {
		readonly spreadSource: string;
		readonly keys: ReadonlyArray<string>;
	},
): SemanticGraphDiagnostic {
	const listed = input.keys.map((key) => `\`${key}\``).join(', ');
	return attributeDisciplineDiagnostic(input.node, input.filename, {
		code: 'MARKLESS_EVENT_SPREAD_UNSUPPORTED',
		severity: 'error',
		title: 'Event handlers cannot be spread onto an element',
		message: `{...${input.spreadSource}} spreads ${listed} onto an element. Events compile to static view records, so handlers inside a spread would be discarded.`,
		why: 'The compiler owns event discovery so the browser can resume without scanning markup; a runtime spread hides which events exist from the compiler.',
		suggestion:
			'Write event props directly, for example <input onClick={handlers.onClick} onInput={handlers.onInput} />, and keep spreads for plain static attributes.',
	});
}

export function spreadStaticSnapshotDiagnostic(
	input: AttributeDisciplineNode & {
		readonly spreadSource: string;
	},
): SemanticGraphDiagnostic {
	return attributeDisciplineDiagnostic(input.node, input.filename, {
		code: 'MARKLESS_SPREAD_STATIC_SNAPSHOT',
		severity: 'warning',
		title: 'Spread attributes render once',
		message: `{...${input.spreadSource}} copies attributes during initial render. When ${input.spreadSource} changes later, these attributes do not update.`,
		why: 'The compiler plans DOM-update records for graph-backed attributes it can see; a spread hides which attributes exist, so no update records are planned for it.',
		suggestion:
			'Bind attributes that change individually, such as <div id={menu.id} data-open={menu.open} />, and keep the spread only for initial attributes.',
	});
}

export function attributeObjectValueDiagnostic(
	input: AttributeDisciplineNode & {
		readonly attributeName: string;
		readonly valueSource: string;
		readonly eventSuggestion?: string;
	},
): SemanticGraphDiagnostic {
	const eventText = input.eventSuggestion
		? ` If this was meant to be an event, did you mean \`${input.eventSuggestion}\`?`
		: '';
	return attributeDisciplineDiagnostic(input.node, input.filename, {
		code: 'MARKLESS_ATTRIBUTE_OBJECT_VALUE',
		severity: 'error',
		title: input.eventSuggestion
			? 'Lowercase on* attributes are plain HTML attributes'
			: 'This attribute renders "[object Object]"',
		message: input.eventSuggestion
			? `\`${input.attributeName}={${input.valueSource}}\` is a plain attribute, not a Markless event. It would serialize the function source into HTML.${eventText}`
			: `\`${input.attributeName}={${input.valueSource}}\` writes an object into an attribute, so the page renders ${input.attributeName}="[object Object]".`,
		why: 'Attribute bindings serialize to plain text in HTML and DOM updates; only graph cells keep structured values across resume.',
		suggestion: input.eventSuggestion
			? `Use the event prop casing, for example \`${input.eventSuggestion}={...}\`, or serialize a string deliberately.`
			: 'Bind the field you mean, such as data-x={menu.open}, or serialize deliberately with a string value.',
	});
}

export function duplicateAttributeDiagnostic(input: {
	readonly tagName: string | null;
	readonly attributeName: string;
	readonly spellings: ReadonlyArray<string>;
	readonly duplicate: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const tag = input.tagName ? `<${input.tagName}>` : 'this element';
	const [first, second] = input.spellings;
	const written = first !== second ? `, written \`${first}\` and \`${second}\`,` : '';
	return attributeDisciplineDiagnostic(input.duplicate, input.filename, {
		code: 'MARKLESS_ATTRIBUTE_DUPLICATE',
		severity: 'error',
		title: 'Duplicate attribute on one element',
		message: `\`${input.attributeName}\`${written} appears twice on ${tag}. Only one can win, and render paths can disagree about which value is used.`,
		why: 'Duplicate attributes ship invalid HTML and make the element depend on parser and update semantics instead of one authored value.',
		suggestion: `Keep one \`${input.attributeName}\` attribute on this element.`,
	});
}

export function styleObjectUnsupportedDiagnostic(
	input: AttributeDisciplineNode & {
		readonly valueSource: string;
		readonly reason: string;
	},
): SemanticGraphDiagnostic {
	return attributeDisciplineDiagnostic(input.node, input.filename, {
		code: 'MARKLESS_STYLE_OBJECT_UNSUPPORTED',
		severity: 'error',
		title: 'This style object shape is not supported',
		message: `style={${input.valueSource}} uses ${input.reason}, which style objects do not support. Supported: an object literal written on the element, or an unmodified same-file \`const\` object literal referenced by name or flattened with \`...spread\`, with keys that are plain names or compile-time strings and values built from literals, state, computed values, props, row items and consts without calling a function.`,
		why: 'A style object is turned into CSS text while compiling, so every key must be readable from the source and every value must be one the compiler can recombine into the same text the server renders and the browser rewrites. Objects that are imported, held in state, mutated, aliased, or built at runtime cannot be frozen that way.',
		suggestion:
			'Write the declarations directly on the element, such as style={{ color: theme, marginTop: 8 }}, move the object into an unmodified same-file const, or pass a CSS string.',
	});
}

function attributeDisciplineDiagnostic(
	node: SourceNode,
	filename: string,
	input: {
		readonly code: SemanticGraphDiagnostic['code'];
		readonly severity: SemanticGraphDiagnostic['severity'];
		readonly title: string;
		readonly message: string;
		readonly why: string;
		readonly suggestion: string;
	},
): SemanticGraphDiagnostic {
	return {
		code: input.code,
		severity: input.severity,
		phase: 'semantic-graph',
		title: input.title,
		message: input.message,
		why: input.why,
		primarySpan: sourceSpan(node, filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [{ message: input.suggestion }],
		docsUrl: `https://markless.dev/errors/${input.code}`,
	};
}

// TSUI parses `module server { ... }` blocks and identifier-source imports,
// but this host has not implemented server/client splitting. Decision draft:
// docs/specs/framework/08-deferred-decisions.md "TSUI Submodule Host Boundary".
export function submoduleUnsupportedDiagnostic(
	kind: 'module-block' | 'identifier-import',
	name: string,
	node: SourceNode,
	filename: string,
): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_SUBMODULE_UNSUPPORTED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'TSUI submodules are not supported by this host yet',
		message:
			kind === 'module-block'
				? `The submodule block "module ${name} { ... }" has no server/client boundary semantics in markless yet; its code runs wherever this module runs.`
				: `The identifier-source import "import ... from ${name};" has no submodule resolution in markless yet; nothing is split out of the client bundle.`,
		why: 'TSUI defines submodule syntax but defers boundary semantics to the host. Until markless implements splitting, treating this as supported would silently ship server-intended code to the client.',
		primarySpan: sourceSpan(node, filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Move the code into a separate module with a string import specifier, or wait for the submodule host boundary decision in docs/specs/framework/08-deferred-decisions.md.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SUBMODULE_UNSUPPORTED',
	};
}

// A plain `else` after an @if arm still parses: TSUI reads it as sibling markup
// text plus a swallowed body, so the page renders the word "else" and the arm's
// escaped source instead of the branch the author wrote. Nothing downstream can
// recover the intent, so the spelling is refused at the graph.
export function branchElseSpellingDiagnostic(input: {
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_BRANCH_ELSE_SPELLING',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A branch alternative is spelled `else` instead of `@else`',
		message:
			'This `else` follows an @if arm but is not written as `@else`, so it is not read as a branch at all. TSUI parses it as literal text next to the @if, and the block after it becomes a separate expression, so the page renders the word "else" followed by the arm\'s own source as escaped text.',
		why: 'Markless branches are spelled with the `@` sigil — `@if`, `@else if`, `@else` — because that sigil is what tells the parser a construct starts here. Without it the parser has no branch to attach the alternative to, and the mistake is silent: the module compiles and ships visible garbage instead of failing.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{ message: 'Write the alternative as `@else { ... }`.' },
			{ message: 'For a chained condition, write `@else if (condition) { ... }`.' },
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_BRANCH_ELSE_SPELLING',
	};
}

export function controlFlowSpellingDiagnostic(input: {
	/** The block to write, as `@if (open) { ... }` in backticks. */
	readonly spelled: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_CONTROL_FLOW_SPELLING',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'An element is shown or repeated with JavaScript instead of an `@` block',
		message:
			'Use `@if` to show an element on a condition and `@for` to repeat it. This element stands in JavaScript, which cannot show it.',
		why: 'Markless builds elements into the page. They are not values that `&&`, `? :` or `.map()` could return. An `if` or a `for` without its `@` is ordinary code above the elements, and plain text between them.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{ message: `Write ${input.spelled} where the element should show, without braces around it.` },
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_CONTROL_FLOW_SPELLING',
	};
}

// TSUI reads arms in the order @try, @pending, @catch: an @pending after @catch ends the @try and parses as text plus a stray block.
export function asyncArmOrderDiagnostic(input: {
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_ASYNC_ARM_ORDER',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'An `@pending` arm is written after `@catch`',
		message:
			'This `@pending` follows the @catch arm of an @try. The arms of an @try go in the order @try, @pending, @catch, so the @try ends at its @catch and this `@pending` is read as literal text, with the block after it as a separate expression.',
		why: 'TSUI defines the order of the arms, and the parser has no @try left to attach a later `@pending` to. Building it anyway would put the word "@pending" and the arm\'s source on the page, with no waiting state.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Move the `@pending { ... }` arm before `@catch`: `@try { ... } @pending { ... } @catch (error) { ... }`.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_ARM_ORDER',
	};
}

export function asyncCatchWithoutTryDiagnostic(input: {
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_ASYNC_CATCH_WITHOUT_TRY',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'An `@catch` is written without an `@try` before it',
		message:
			'This `@catch` follows an element, not an @try block, so it is not read as a catch arm. TSUI parses it as literal text, and the block after it as a separate expression, so the page would show the words "@catch" and render the block as ordinary content.',
		why: 'An `@catch` arm belongs to the `@try` block written directly before it. Without one there is no block for it to catch errors from, and building it anyway would ship visible text instead of failing.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					'Wrap the content that can fail in an @try and put the arm after it: `@try { ... } @catch (error) { ... }`.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_CATCH_WITHOUT_TRY',
	};
}

export function htmlCommentShownDiagnostic(primarySpan: SourceSpan): SemanticGraphDiagnostic {
	return {
		code: 'MARKLESS_HTML_COMMENT_SHOWN',
		severity: 'warning',
		phase: 'semantic-graph',
		title: 'An HTML comment shows on the page as text',
		message: 'HTML comments show on the page as text. Write `{/* note */}`.',
		why: 'A .tsui file has no HTML comments: `<!--` between elements is ordinary text, and the elements and `{}` inside it are still used. Everyone who opens the page can read the note.',
		primarySpan,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{ message: "To show `<!--` on the page on purpose, write `{'<!--'}`." },
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_HTML_COMMENT_SHOWN',
	};
}

// A braced plain `else` after an @if arm stops the parser (TSUI1009), so it is named at the parse.
export function branchElseSpellingParseDiagnostic(input: {
	readonly span: SourceSpan | undefined;
	readonly parserMessage: string;
}): SemanticGraphDiagnostic {
	return {
		...branchElseSpellingDiagnostic({ node: {}, filename: input.span?.filename ?? '' }),
		phase: 'parse',
		message: `This \`else\` follows an @if arm but is not written as \`@else\`, so the parser cannot read it as the branch's alternative (@markless/yuku reported: ${input.parserMessage}).`,
		primarySpan: input.span,
	};
}

// Owner-adjustable: the spec is unambiguous that a bare container is not a
// template output node, but the in-repo @markless/ui families still spell arms
// that way. `warning` until that migration lands, then `error`.
export const BARE_ARM_INTERPOLATION_SEVERITY: 'error' | 'warning' = 'error';

export const BARE_ARM_INTERPOLATION_CODE = 'MARKLESS_BARE_ARM_INTERPOLATION' as const;

export function bareArmInterpolationDiagnostic(input: {
	readonly expressionSource: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const wrapped = `<>{${input.expressionSource}}</>`;
	return {
		code: BARE_ARM_INTERPOLATION_CODE,
		severity: BARE_ARM_INTERPOLATION_SEVERITY,
		phase: 'semantic-graph',
		title: 'A branch arm renders a bare expression instead of a fragment',
		message: `\`{${input.expressionSource}}\` stands alone as this arm's whole body. A standalone expression container is not a template output node, so the arm has no markup of its own and its text has nowhere to live but the element around it — which erases whatever the other arm rendered there.`,
		why: 'Template output is an element, a fragment, or a control-flow construct. A statement container that needs to render text says so with a fragment, which gives the text its own marker range inside the arm.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		source: `{${input.expressionSource}}`,
		suggestions: [{ message: `Wrap it in a fragment: ${wrapped}` }],
		docsUrl: `https://markless.dev/errors/${BARE_ARM_INTERPOLATION_CODE}`,
	};
}

export function fallbackSpan(filename: string): SourceSpan {
	return {
		filename,
		start: 0,
		end: 0,
	};
}

export function repeatRowHandlersUnwiredDiagnostic(input: {
	readonly node: SourceNode;
	readonly itemName: string;
	readonly collectionSource: string;
	readonly handlerName: string;
	readonly reason: UnwiredReason;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const loop = `@for (const ${input.itemName} of ${input.collectionSource})`;
	const { reason } = input;
	const detail =
		reason.kind === 'nested'
			? {
					message: `${loop} sits inside the rows of an enclosing \`@for (const ${reason.enclosingItemName} of ...)\` and renders rows with an ${input.handlerName} handler, but the browser cannot find these rows again inside each enclosing row. That needs a collection on the graph or a plain property path on \`${reason.enclosingItemName}\`, inside an enclosing @for whose own collection the browser can read again.`,
					suggestion: `Loop over a property of the enclosing row item, such as \`@for (const ${input.itemName} of ${reason.enclosingItemName}.items; key ...)\`, with the enclosing @for over state; or move the inner rows into their own component and render it in the enclosing row.`,
				}
			: reason.kind === 'render-local'
				? {
						message: `${loop} renders rows with an ${input.handlerName} handler, and \`${input.collectionSource}\` reads \`${reason.name}\`, a component-body local the browser cannot recompute. Only the first row's handler would be wired, and it would run without its \`${input.itemName}\`.`,
						suggestion: `Declare \`${reason.name}\` as \`const ${reason.name} = ...\` built only from module values, props, and state, so the compiler can recompute it; or put the rows on the graph: \`const rows = state(${input.collectionSource})\`, then loop over \`rows\`.`,
					}
				: {
						message: `${loop} renders rows with an ${input.handlerName} handler, but \`${input.collectionSource}\` is neither a graph read nor recomputable from module values, props, and state, so the browser cannot rebuild the rows. Only the first row's handler would be wired.`,
						suggestion: `Put the collection on the graph - \`const rows = state(${input.collectionSource})\` inside the component - and loop over \`rows\`.`,
					};
	return semanticGraphDiagnostic({
		code: 'MARKLESS_REPEAT_ROW_HANDLERS_UNWIRED',
		title: 'This @for row has an event handler the browser cannot wire',
		message: detail.message,
		why: 'A row handler receives its item from a collection the browser can read again: one on the graph, or a property path on the item of an enclosing keyed row.',
		span: sourceSpan(input.node, input.filename),
		suggestion: detail.suggestion,
		docsUrl: 'https://markless.dev/errors/MARKLESS_REPEAT_ROW_HANDLERS_UNWIRED',
	});
}

/** Why a post form inside a @try with a @catch is still sent by the browser: what this file cannot see about its component. */
export type NativeFormReason =
	| { readonly kind: 'exported' }
	| { readonly kind: 'value' }
	| { readonly kind: 'outside'; readonly parentComponentName?: string };

export function formLeavesPageDiagnostic(
	componentName: string,
	cause: NativeFormReason,
	span: SourceSpan | undefined,
): SemanticGraphDiagnostic {
	const reason =
		cause.kind === 'exported'
			? `<${componentName}> is exported, so another file could render it where no @catch shows a failed send`
			: cause.kind === 'value'
				? `<${componentName}> is also used as a value, not only as a tag, so the build cannot see every place it renders`
				: `<${componentName}> is also rendered ${cause.parentComponentName ? `in <${cause.parentComponentName}>` : 'by code outside a component'}, where this file cannot show a @try with a @catch around it`;
	const fix =
		cause.kind === 'exported'
			? `Stop exporting <${componentName}> and use it only in this file`
			: cause.kind === 'value'
				? `Use <${componentName}> only as a tag`
				: `Render <${componentName}> only inside a @try with a @catch`;
	return {
		code: 'MARKLESS_ASYNC_POST_FORM_LEAVES_PAGE',
		severity: 'warning',
		phase: 'semantic-graph',
		title: 'This form leaves the page when it is sent',
		message: `This form posts and has no submit handler, so the browser sends it and leaves the page to show the answer, even though it renders inside a @try with a @catch: ${reason}.`,
		why: 'Markless sends a form from the page only when every place its component renders has a @catch to show a failed send. Each file is compiled on its own, so all of those places must be visible in this file.',
		primarySpan: span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message: `${fix}, or write the form in the component that holds the @try. To keep the browser's own submit, add rel="external" to the form.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_POST_FORM_LEAVES_PAGE',
	};
}

export function catchErrorFieldLostDiagnostic(input: {
	readonly source: string;
	// The `@catch` binding as the author named it.
	readonly binding: string;
	readonly reads: { readonly field: string } | { readonly whole: true } | { readonly instanceof: true };
	// The component the value is passed to, when it is a prop.
	readonly child?: string;
	readonly node: SourceNode;
	readonly filename: string;
}): SemanticGraphDiagnostic {
	const kept = [...DURABLE_ERROR_FIELDS].join(' and ');
	const { binding, child, reads } = input;
	const field = 'field' in reads ? reads.field : undefined;
	const whole = 'whole' in reads;
	return semanticGraphDiagnostic({
		code: 'MARKLESS_CATCH_ERROR_FIELD_LOST',
		title: 'Only the name and message of a caught error reach the browser',
		message:
			field !== undefined
				? `\`${input.source}\` reads \`${field}\` from the \`@catch\` error, but a server-rendered page sends the browser only the error's ${kept}, so \`${field}\` would be missing once the page loads.`
				: whole
					? `\`${input.source}\` passes the whole \`@catch\` error to <${child}>, but a server-rendered page sends the browser only the error's ${kept}, so any other field <${child}> reads would be missing once the page loads.`
					: `\`${input.source}\` tests the \`@catch\` error with \`instanceof\`, but the browser gets the error back as its ${kept} only, not as an instance of its class, so the test is false there.`,
		why: 'A failure caught while the server renders the page travels to the browser as page data, and an Error keeps only its name and message there. Anything else, such as `cause`, a field your own error class adds, or the class itself, is dropped.',
		span: sourceSpan(input.node, input.filename),
		suggestion:
			field !== undefined && !child
				? `Read \`${binding}.message\` or \`${binding}.name\` instead, and put what the page needs into the message when you throw.`
				: whole || (child && field !== undefined)
					? `Pass <${child}> only what it shows, such as \`message={${binding}.message}\`, and put what the page needs into the message when you throw.`
					: `Tell errors apart by \`${binding}.name\` instead, and set \`name\` in your error class.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_CATCH_ERROR_FIELD_LOST',
	});
}

export function sharedSetterDiagnostic(name: string, node: Node, filename: string): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_SHARED_SETTER_UNSUPPORTED',
		title: 'A shared() value cannot have a setter',
		message: `This shared() returns \`set ${name}(…)\`, and assigning to it from a page would not run the setter.`,
		why: 'A handler changes shared state through the state itself or through a method, which the build copies into the handler. An assignment has no call to copy.',
		span: sourceSpan(node, filename),
		suggestion: `Write a method instead, such as \`set${name[0]!.toUpperCase()}${name.slice(1)}(value) { … }\`, and call it. If the setter only assigns the state, return the state as \`${name}\` and assign that.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_SETTER_UNSUPPORTED',
	});
}

export function sharedThisDiagnostic(
	name: string,
	getter: boolean,
	node: Node,
	filename: string,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_SHARED_THIS_UNSUPPORTED',
		title: 'A shared() value has no this',
		message: `\`${getter ? `get ${name}()` : `${name}()`}\` reads \`this\`, but its body is copied to where it is used, and there is no object there for \`this\` to be.`,
		why: 'A page reads shared state by the names the shared() function declares. The object it returns is never made in the browser.',
		span: sourceSpan(node, filename),
		suggestion: 'Name the state itself: `count` for `this.count`, or a function declared in the shared() function for `this.add()`.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_THIS_UNSUPPORTED',
	});
}

export function sharedImportUnknownDiagnostic(
	name: string,
	imported: string,
	node: Node,
	filename: string,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_SHARED_IMPORT_UNKNOWN',
		title: 'A shared() function returns an import the build knows no function for',
		message: `This shared() returns the imported \`${imported}\`, and the build cannot tell whether it is a function to call or a value to show.`,
		why: 'A returned function runs in a handler and a returned value is read by the page, so the two are built differently. The build sees the functions an imported file of the project exports itself, not those of a package or a file that passes them on.',
		span: sourceSpan(node, filename),
		suggestion: `For a function, write \`${name}: (...values) => ${imported}(...values)\`. For a value, write \`get ${name}() { return ${imported}; }\`.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_IMPORT_UNKNOWN',
	});
}

export function sharedCallUnnamedDiagnostic(
	name: string,
	source: string,
	span: SourceSpan | undefined,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_SHARED_CALL_UNBOUND',
		title: 'a shared() call must be bound to a name',
		message: `\`${source}\` is used where it is called, but a shared() value is followed only through a name of its own.`,
		why: 'Reads and writes of a shared instance resolve through the name the call was bound to. A call used in place names nothing, so its page would fail when it is asked for.',
		span,
		suggestion: `Bind the call at the top of the component, \`const ${name}Instance = ${source};\`, and use \`${name}Instance\` here.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_CALL_UNBOUND',
	});
}

export function sharedMethodInMarkupDiagnostic(
	instance: string,
	method: string,
	where: 'body' | 'markup',
	call: { readonly runs: string } | { readonly takesValues: boolean },
	span: SourceSpan | undefined,
): SemanticGraphDiagnostic {
	const takesValues = 'takesValues' in call && call.takesValues;
	if ('runs' in call)
		return semanticGraphDiagnostic({
			code: 'MARKLESS_SHARED_METHOD_IN_MARKUP',
			title: 'A method that changes a shared() value cannot run while the page is drawn',
			message: `${where === 'markup' ? 'Markup' : 'The component body'} calls \`${instance}.${method}\`, which does something instead of giving a value to show. It can run only in the browser.`,
			why: 'The body and markup of a component describe what the page shows, and a server or a build may draw it before anyone opens it. A change belongs to the moment something happens in the browser.',
			span,
			suggestion: `To run it when the page opens, put \`attach={() => ${call.runs}}\` on an element here. To run it on a press, call it in an event handler such as \`onClick\`.`,
			docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_METHOD_IN_MARKUP',
		});
	return semanticGraphDiagnostic({
		code: 'MARKLESS_SHARED_METHOD_IN_MARKUP',
		title: 'Markup cannot call a method of a shared() value',
		message: `${where === 'markup' ? 'Markup' : 'The component body'} calls \`${instance}.${method}(${takesValues ? '…' : ''})\`, but a method of a shared() value runs only from a handler.`,
		why: 'The page has to know which state a value in its markup reads, so it can update that value alone. A call to a method does not say.',
		span,
		suggestion: takesValues
			? `Declare \`${method}\` as a function outside shared() that takes the state it reads as well, and call that: \`${method}(${instance}.items, …)\`, with your own state for \`items\`.`
			: `Return it as a getter, \`get ${method}() { … }\`, and read \`${instance}.${method}\` without calling it.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_METHOD_IN_MARKUP',
	});
}

export function sharedReturnsTwiceDiagnostic(
	name: string,
	span: SourceSpan | undefined,
): SemanticGraphDiagnostic {
	return semanticGraphDiagnostic({
		code: 'MARKLESS_SHARED_RETURNS_TWICE',
		title: 'A shared() function must return in one place',
		message: `shared() definition "${name}" returns in more than one place, and the build cannot tell which one a page gets.`,
		why: 'What a shared() function returns is read while the page is built, so pages can be wired to its state and methods before any of it runs.',
		span,
		suggestion:
			'Return one object at the end, and put the condition inside its methods or getters, where it is asked each time.',
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_RETURNS_TWICE',
	});
}
