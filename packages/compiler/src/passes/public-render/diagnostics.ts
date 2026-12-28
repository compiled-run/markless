import type { Node } from '@markless/yuku/yuku';
import { sourceSpan } from '../../ast/source.ts';
import type { CompilerDiagnostic } from '../../diagnostics.ts';
import type { StaleChildrenBranch } from '../row-mint.ts';
import { DEBUGGING_PLAYBOOK_HINT } from '../../debugging-playbook.ts';

// The public render plan pass owns these diagnostic contract values. Tests and
// any other reader import them from here rather than restating the strings, so
// the contract has one source of truth.
export const PUBLIC_RENDER_PLAN_PASS_ID = 'public-render-plan' as const;
export const PUBLIC_RENDER_PHASE = 'public-render' as const;
export const PUBLIC_RENDER_UNSUPPORTED_CONSTRUCT_CODE =
	'MARKLESS_PUBLIC_RENDER_UNSUPPORTED_CONSTRUCT' as const;

export function gatePlanDisagreementDiagnostic(input: {
	readonly label: '@try' | '@if' | '@switch' | '@for';
	readonly message: string;
	readonly node: Node;
	readonly filename: string;
	readonly suggestion: string;
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_PUBLIC_RENDER_GATE_PLAN_DISAGREEMENT',
		severity: 'error',
		phase: 'public-render',
		title: `${input.label} passed render support checks but has no usable render plan`,
		message: input.message,
		why: 'The public render gate admitted this authored construct, so silently omitting its render plan would produce output that can fail or remain permanently unsettled at request time.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [{ message: input.suggestion }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_PUBLIC_RENDER_GATE_PLAN_DISAGREEMENT',
	};
}

// The public render module emitter renders only compiler-proven constructs.
// Anything else must be reported here so authored content never disappears
// from CSR/SSR output without an explanation the author can act on.
export function unsupportedRenderConstructDiagnostic(input: {
	readonly label: string;
	readonly message: string;
	readonly node: Node;
	readonly filename: string;
	readonly suggestion: string;
	readonly severity?: 'warning' | 'error';
}): CompilerDiagnostic {
	return {
		code: PUBLIC_RENDER_UNSUPPORTED_CONSTRUCT_CODE,
		severity: input.severity ?? 'error',
		phase: PUBLIC_RENDER_PHASE,
		title: `${input.label} is not rendered by the public render path yet`,
		message: `${input.message} ${DEBUGGING_PLAYBOOK_HINT}`,
		why: 'The public render module only emits compiler-proven output. Content inside an unsupported construct would silently disappear from rendered HTML, so the compiler reports it instead.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: PUBLIC_RENDER_PLAN_PASS_ID,
		artifactKeys: ['publicRenderPlan'],
		suggestions: [{ message: input.suggestion }],
		docsUrl: `https://markless.dev/errors/${PUBLIC_RENDER_UNSUPPORTED_CONSTRUCT_CODE}`,
	};
}

// D2/D4: when a settled @try/@catch arm cannot get a browser-side render
// module, the refusal is loud and speaks the author's words — the content
// still server-renders, but it cannot update in the browser after settle.
export function asyncArmRenderUnsupportedDiagnostic(input: {
	readonly message: string;
	readonly node: Node;
	readonly filename: string;
	readonly suggestion: string;
	readonly severity?: 'warning' | 'error';
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_ASYNC_ARM_RENDER_UNSUPPORTED',
		severity: input.severity ?? 'warning',
		phase: 'public-render',
		title: 'The settled @try content cannot render in the browser yet',
		message: input.message,
		why: 'The compiler emits a browser-side render module for @try/@catch content so it can update after the data settles. A shape the module cannot render would silently stay frozen, so the compiler reports it instead.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [{ message: input.suggestion }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ASYNC_ARM_RENDER_UNSUPPORTED',
	};
}

// A list that renders its served rows but can never grow still ships, and the
// set of shapes that reach this shrinks as row growth covers more of them, so
// this warns rather than blocks. Change this one constant to move it.
export const KEYED_REPEAT_ROW_MINT_UNSUPPORTED_SEVERITY: 'error' | 'warning' = 'warning';

export const KEYED_REPEAT_ROW_MINT_UNSUPPORTED_CODE =
	'MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED' as const;

/**
 * One clause of the row-template mint's refusal, in the author's own terms.
 *
 * A refused row still serves whatever the server rendered, and it still
 * reorders and removes. What it cannot do is GROW: an item appended to the
 * collection after resume has no markup, because the client carries no
 * renderer and the payload carries no template for it. Every channel is
 * otherwise silent about that, which is what this says out loud.
 */
export type KeyedRepeatRowMintRefusal =
	| { readonly kind: 'component'; readonly componentName: string }
	| { readonly kind: 'component-content'; readonly componentName: string }
	| ({ readonly kind: 'children-branch' } & StaleChildrenBranch)
	| { readonly kind: 'component-root-boundary'; readonly componentName: string }
	| { readonly kind: 'nested-construct'; readonly label: string }
	| { readonly kind: 'attribute'; readonly attributeName: string }
	| { readonly kind: 'style-object' }
	| { readonly kind: 'between-lists' }
	/** A value the page changes that a live row gives the browser no way to find again. */
	| {
			readonly kind: 'unplaced-value';
			readonly read: string;
			readonly attributeName?: string;
			readonly cause: 'beside-text' | 'uncounted';
	  }
	| {
			readonly kind: 'unfillable-read';
			/** The read in the author's own words, so the clause names it, not its category. */
			readonly read: string;
			readonly attributeName?: string;
	  };

export function keyedRepeatRowMintUnsupportedDiagnostic(input: {
	readonly itemName: string;
	readonly refusal: KeyedRepeatRowMintRefusal;
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	const cause = refusalCause(input.itemName, input.refusal);
	return {
		code: KEYED_REPEAT_ROW_MINT_UNSUPPORTED_CODE,
		severity: KEYED_REPEAT_ROW_MINT_UNSUPPORTED_SEVERITY,
		phase: PUBLIC_RENDER_PHASE,
		title: 'This list can never grow in the browser',
		message: `${cause.message} The browser cannot build a row like this for an item that arrives after the page loads: this list will render the rows the server sent, reorder them and remove them, and silently ignore every new one.`,
		why: 'The browser builds a new row from its markup, or by running the components in it, and then has to find every element in the row that handles an event or shows a value the page can change. A row it cannot draw, or cannot keep current once drawn, ships nothing to build from.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: PUBLIC_RENDER_PLAN_PASS_ID,
		artifactKeys: ['publicRenderPlan'],
		suggestions: [{ message: cause.suggestion }],
		docsUrl: `https://markless.dev/errors/${KEYED_REPEAT_ROW_MINT_UNSUPPORTED_CODE}`,
	};
}

export const KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE =
	'MARKLESS_KEYED_REPEAT_ROW_VALUE_UNPAINTED' as const;

export type KeyedRepeatRowValueUnpaintedCause =
	| { readonly kind: 'between-lists' }
	| { readonly kind: 'served-only-list'; readonly listSource: string }
	/** A constant list, whose served rows the browser only patches. */
	| {
			readonly kind: 'constant-list';
			readonly unplaced: { readonly read: string; readonly cause: 'beside-text' | 'uncounted' } | null;
	  }
	/** Text beside content that can bring text of its own, which a write could not tell apart. */
	| { readonly kind: 'beside-nodes' }
	/** A value among the children the row passes to a component. */
	| { readonly kind: 'children'; readonly componentName: string };

// A row value reading page state with no row markup to patch it would keep the served value forever.
export function keyedRepeatRowValueUnpaintedDiagnostic(input: {
	readonly itemName: string;
	readonly source: string;
	readonly attributeName?: string;
	readonly cause: KeyedRepeatRowValueUnpaintedCause;
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	const value = input.attributeName
		? `sets ${input.attributeName} from \`${input.source}\``
		: `renders \`${input.source}\``;
	if (input.cause.kind === 'constant-list')
		return constantListValueDiagnostic({ ...input, value, unplaced: input.cause.unplaced });
	if (input.cause.kind === 'beside-nodes') return textBesideNodesDiagnostic({ ...input, value });
	if (input.cause.kind === 'children')
		return childrenValueDiagnostic({ ...input, value, componentName: input.cause.componentName });
	const between = input.cause.kind === 'between-lists';
	return {
		code: KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE,
		severity: 'error',
		phase: PUBLIC_RENDER_PHASE,
		title: 'This value in a @for row never updates in the browser',
		message: between
			? `This @for row over ${input.itemName} ${value}, which reads page state, but the row has a value on an element that stands between two nested @for lists in one parent element. After the page loads, the browser finds that element by counting from one end of its parent, and the nested lists' rows on both sides leave no count, so the row ships no markup to patch and keeps every value the server rendered.`
			: `This @for row over ${input.itemName} ${value}, which reads page state, but the row also holds a nested @for over \`${input.cause.listSource}\`, which only the server renders. The browser can neither rebuild the row without losing those inner rows nor patch it in place, so the row would keep the value the server rendered.`,
		why: 'The browser updates a @for row from one row of markup the payload carries. A row this cannot address or rebuild ships no markup, so every value in it stays as the server rendered it.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: PUBLIC_RENDER_PLAN_PASS_ID,
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message: between
					? 'Wrap one of the two nested @for lists in its own element, so every element with a value in the row has nested rows on one side only.'
					: `Build the inner list from ${input.itemName} or from a computed, for example put the list on each item before the @for, so the browser holds it; or move the value that reads page state out of the row.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE}`,
	};
}

function constantListValueDiagnostic(input: {
	readonly itemName: string;
	readonly value: string;
	readonly unplaced: { readonly read: string; readonly cause: 'beside-text' | 'uncounted' } | null;
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	const { unplaced } = input;
	return {
		code: KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE,
		severity: 'warning',
		phase: PUBLIC_RENDER_PHASE,
		title: 'This value in a @for row never updates in the browser',
		message: `This @for row over ${input.itemName} ${input.value}, which reads page state. The browser has to find every value like that in a row it did not draw, and ${
			unplaced?.cause === 'beside-text'
				? `\`${unplaced.read}\` stands beside something else in the same element`
				: unplaced
					? `\`${unplaced.read}\` comes after a component or list whose number of elements is only known when it renders`
					: 'an @if, @switch or value in this row leaves it no way to'
		}, so the row can keep the value the server rendered.`,
		why: 'The browser updates a @for row from one row of markup the payload carries. A row this cannot address or rebuild ships no markup, so every value in it stays as the server rendered it.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: PUBLIC_RENDER_PLAN_PASS_ID,
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message:
					unplaced?.cause === 'beside-text'
						? `Give the value an element of its own, such as <span>{${unplaced.read}}</span>.`
						: unplaced
							? 'Put the element in front of that component or list, or wrap the component or list in an element of its own.'
							: 'Move the row into a component of its own and pass it the value as a prop.',
			},
		],
		docsUrl: `https://markless.dev/errors/${KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE}`,
	};
}

function childrenValueDiagnostic(input: {
	readonly itemName: string;
	readonly value: string;
	readonly source: string;
	readonly componentName: string;
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	return {
		code: KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE,
		severity: 'error',
		phase: PUBLIC_RENDER_PHASE,
		title: 'This value in a @for row never updates in the browser',
		message: `This @for row over ${input.itemName} ${input.value} among the children it passes to <${input.componentName}>, and that reads page state. The browser cannot draw those children again, so neither they nor the props of <${input.componentName}> would follow the state.`,
		why: 'The browser updates a row that renders a component by drawing the row again. Children that read page state directly cannot be drawn there, so the whole row would keep what the server rendered.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: PUBLIC_RENDER_PLAN_PASS_ID,
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message: `Move the element that shows \`${input.source}\` into a component of its own and pass it the value as a prop, or pass the value to <${input.componentName}> as a prop and show it there.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE}`,
	};
}

function textBesideNodesDiagnostic(input: {
	readonly itemName: string;
	readonly value: string;
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	return {
		code: KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE,
		severity: 'warning',
		phase: PUBLIC_RENDER_PHASE,
		title: 'This value in a @for row never updates in the browser',
		message: `This @for row over ${input.itemName} ${input.value} beside a component or a block that is not a single element. The row renders a component, so after the page loads the browser changes the row in place, by rewriting the text between two elements. Here it cannot tell the row's text from the text beside it, so when the value changes the row keeps the old one.`,
		why: 'The browser updates a @for row that renders a component without building it again, so the component keeps its state. It can replace text that stands alone in an element or between single elements.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: PUBLIC_RENDER_PLAN_PASS_ID,
		artifactKeys: ['publicRenderPlan'],
		suggestions: [{ message: 'Put the text in an element of its own, such as a <span>.' }],
		docsUrl: `https://markless.dev/errors/${KEYED_REPEAT_ROW_VALUE_UNPAINTED_CODE}`,
	};
}

export const ROW_BRANCH_FLIP_UNSUPPORTED_CODE = 'MARKLESS_ROW_BRANCH_FLIP_UNSUPPORTED' as const;

// A row that ships no markup has no way to show another arm, so its @if keeps the arm the server chose.
export function rowBranchFlipUnsupportedDiagnostic(input: {
	readonly itemName: string;
	readonly branchLabel: string;
	readonly testSource: string;
	readonly refusal: KeyedRepeatRowMintRefusal;
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	const cause = refusalCause(input.itemName, input.refusal);
	return {
		code: ROW_BRANCH_FLIP_UNSUPPORTED_CODE,
		severity: KEYED_REPEAT_ROW_MINT_UNSUPPORTED_SEVERITY,
		phase: PUBLIC_RENDER_PHASE,
		title: `This ${input.branchLabel} in a @for row never changes in the browser`,
		message: `${cause.message} So each row keeps the arm the server rendered for ${input.branchLabel} (${input.testSource}): when ${input.testSource} changes after the page loads, the row does not show the other arm.`,
		why: `A row flips its own ${input.branchLabel} from the row markup the payload carries: the test read per row, and each arm's elements, text and attributes. A row needing anything more ships no markup at all, so nothing can rebuild an arm in it.`,
		primarySpan: sourceSpan(input.node, input.filename),
		passId: PUBLIC_RENDER_PLAN_PASS_ID,
		artifactKeys: ['publicRenderPlan'],
		suggestions: [{ message: cause.suggestion }],
		docsUrl: `https://markless.dev/errors/${ROW_BRANCH_FLIP_UNSUPPORTED_CODE}`,
	};
}

export function keyedRepeatRowsUnplacedDiagnostic(input: {
	readonly itemName: string;
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_KEYED_REPEAT_ROWS_UNPLACED',
		severity: 'error',
		phase: PUBLIC_RENDER_PHASE,
		title: 'The browser cannot find this list’s rows',
		message: `This @for over ${input.itemName} shares its parent element with another @for, @if, @switch, @try or component both before and after it, so how many elements stand on either side of its rows is only known when the page renders. The browser would show the rows the server sent and never update them.`,
		why: 'After the page loads, the browser finds a list’s rows by counting the parent’s child elements from its start or from its end. That count needs every sibling on at least one side to be a plain element or text.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: PUBLIC_RENDER_PLAN_PASS_ID,
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message:
					'Wrap this @for, or the construct beside it, in its own element, so one side of the rows holds only plain elements and text.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_KEYED_REPEAT_ROWS_UNPLACED',
	};
}

export function keyedRepeatRowNotOneElementDiagnostic(input: {
	readonly itemName: string;
	readonly rowShape: string;
	readonly reason: string;
	readonly innerFor?: { readonly itemName: string; readonly collectionSource: string };
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_KEYED_REPEAT_ROW_NOT_ONE_ELEMENT',
		severity: 'error',
		phase: PUBLIC_RENDER_PHASE,
		title: 'Each row of this list must be one element',
		message: `Each row of this @for over ${input.itemName} renders ${input.rowShape}, and this list ${input.reason}. After the page loads, the browser follows a row that is not one element as everything between two comment markers, but not in a list like this one, so it would lose track of part of each row.`,
		why: 'A row that is not one element is tracked between two comment markers. A list inside another row, a row holding a nested @for, an @if or @switch, an element() handle, a behavior or an event that cancels before code loads, a list passed as children, and a list standing straight in an @if or @try arm still find their part of a row by counting elements, which a row of several nodes breaks.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: PUBLIC_RENDER_PLAN_PASS_ID,
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message: !input.innerFor
					? `Wrap each row in one element, such as \`<span>...</span>\`, so every row of ${input.itemName} is a single element.`
					: `Wrap the inner loop in one element, such as \`<div>@for (const ${input.innerFor.itemName} of ${input.innerFor.collectionSource}; ...) { ... }</div>\`, so every row of ${input.itemName} is that single element.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_KEYED_REPEAT_ROW_NOT_ONE_ELEMENT',
	};
}

export function keyedRepeatRowCanBeEmptyDiagnostic(input: {
	readonly itemName: string;
	readonly collectionSource: string;
	readonly branchLabel: string;
	readonly testSource: string;
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	const filter =
		input.branchLabel === '@if'
			? `const shown = computed(() => ${input.collectionSource}.filter((${input.itemName}) => ${input.testSource}));`
			: undefined;
	return {
		code: 'MARKLESS_KEYED_REPEAT_ROW_CAN_BE_EMPTY',
		severity: 'error',
		phase: PUBLIC_RENDER_PHASE,
		title: 'Each row of this list must render an element',
		message: `Each row of this @for over ${input.itemName} is one ${input.branchLabel} (${input.testSource}) with no ${input.branchLabel === '@if' ? '@else' : 'default case'}, so a row whose test fails renders nothing. After the page loads, the browser finds a list’s rows as one element each, so this list would show the rows the server sent and never update.`,
		why: 'The browser adds, moves and removes a list’s rows by counting the parent’s child elements, one element per row. A row that renders nothing has no element to count, so the browser cannot tell which rows are which.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: PUBLIC_RENDER_PLAN_PASS_ID,
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message: filter
					? `Filter the list before the @for instead: \`${filter}\` and \`@for (const ${input.itemName} of shown; ...)\`. Or give the @if an @else that renders one element.`
					: `Filter the list before the @for in a computed(), or give the @switch a default case that renders one element.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_KEYED_REPEAT_ROW_CAN_BE_EMPTY',
	};
}

function refusalCause(
	itemName: string,
	refusal: KeyedRepeatRowMintRefusal,
): { readonly message: string; readonly suggestion: string } {
	switch (refusal.kind) {
		case 'component':
			return {
				message: `This @for row renders <${refusal.componentName}>, and what <${refusal.componentName}> renders could not be seen from here, so a row built in the browser would not know what to register.`,
				suggestion: `Make sure the module declaring <${refusal.componentName}> is part of this build, or move <${refusal.componentName}> outside the @for and keep the row to plain elements and text read off ${itemName}.`,
			};
		case 'component-content':
			return {
				message: `This @for row renders <${refusal.componentName}>, and something <${refusal.componentName}> renders cannot be built in the browser for a new row.`,
				suggestion: `Keep <${refusal.componentName}> to elements, text, attributes and components that read only its props, or move <${refusal.componentName}> outside the @for.`,
			};
		case 'children-branch': {
			const { componentName, branchLabel, testSource } = refusal;
			const content = `the old content of the ${branchLabel} (${testSource}) inside <${componentName}>`;
			return {
				message: refusal.lastRowChanges
					? `When \`${testSource}\` changes, only the last row of this @for over ${itemName} changes, and the other rows keep showing ${content}.`
					: `When \`${testSource}\` or a value it shows changes, every row of this @for over ${itemName} keeps showing ${content}.`,
				suggestion: `Move the ${branchLabel} into a component of its own, pass it what it reads as props, and render that component inside <${componentName}>.`,
			};
		}
		case 'component-root-boundary':
			return {
				message: `This @for row is <${refusal.componentName}>, and <${refusal.componentName}> renders a @try at its top level, outside every element. The browser adds and moves a row as one element, so the @try's place in the page would be left behind.`,
				suggestion: `Put the @try inside an element in <${refusal.componentName}>, such as \`<li>@try { ... } @pending { ... }</li>\`, or wrap <${refusal.componentName}> in an element in the row.`,
			};
		case 'nested-construct':
			return {
				message: `This @for row holds ${refusal.label}, and a construct inside the row is wiring the browser would have to register per row.`,
				suggestion:
					refusal.label === '@if' || refusal.label === '@switch'
						? `Make the ${refusal.label} test read only ${itemName}, and keep its arms to elements, text and components that read only ${itemName}, so a new row can pick its own arm; or lift ${refusal.label} outside the @for.`
						: `Lift ${refusal.label} outside the @for, or keep the row to plain elements and text read off ${itemName}.`,
			};
		case 'attribute':
			return {
				message: `This @for row sets the ${refusal.attributeName} attribute from a value, and the row template fills text only.`,
				suggestion: `Render the value as text inside the row instead of as the ${refusal.attributeName} attribute, or wait for attribute rows.`,
			};
		case 'style-object':
			return {
				message: `This @for row over ${itemName} sets style from a style object that reads page state. The browser computes that object's CSS text only once the state it reads changes, so a row built before then would have no style to write.`,
				suggestion: `Write the style as a string expression over the same values, such as style={\`color: \${color}\`}.`,
			};
		case 'between-lists':
			return {
				message: `This @for row over ${itemName} has a value on an element that stands between two nested @for lists in one parent element, and the browser finds that element by counting from one end of its parent.`,
				suggestion:
					'Wrap one of the two nested @for lists in its own element, so the element holding the value has nested rows on one side only.',
			};
		case 'unplaced-value': {
			const value = refusal.attributeName
				? `sets ${refusal.attributeName} from \`${refusal.read}\``
				: `shows \`${refusal.read}\``;
			return refusal.cause === 'beside-text'
				? {
						message: `This @for row over ${itemName} ${value}, which reads page state, beside something else in the same element, so the browser cannot tell which part of that element to change.`,
						suggestion: `Give the value an element of its own, such as <span>{${refusal.read}}</span>.`,
					}
				: {
						message: `This @for row over ${itemName} ${value}, which reads page state, after a component or list whose number of elements is only known when it renders, so the browser cannot count to that element.`,
						suggestion:
							'Put the element in front of that component or list, or wrap the component or list in an element of its own.',
					};
		}
		case 'unfillable-read':
			return {
				message: `This @for row over ${itemName} ${refusal.attributeName ? `sets ${refusal.attributeName} from` : 'renders'} ${refusal.read}, which only rendering produces - the browser fills a row from ${itemName} and from state the page holds, and this is neither.`,
				suggestion: `Read the value off ${itemName} or off a state cell directly - move the expression into a computed, or put the value on the item before the list is built.`,
			};
	}
}

export function repeatRowStateScopeUnsupportedDiagnostic(input: {
	readonly apiName: 'state' | 'computed' | 'storage';
	readonly name: string;
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_STATE_REPEAT_ROW_SCOPE_UNSUPPORTED',
		severity: 'error',
		phase: 'public-render',
		title: 'Per-row state in keyed repeats is not supported yet',
		message: `${input.apiName}() creates "${input.name}" inside a keyed @for row. Per-row cells need per-row graph scopes, which do not exist yet.`,
		why: 'Keys give rows identity, but each row would need its own cell keyed by row identity across reorder and resume. The current graph payload can only plan stable component-owned cells.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message:
					'Lift the state to a collection on the parent: use one state() holding per-row data keyed by the row key.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_STATE_REPEAT_ROW_SCOPE_UNSUPPORTED',
	};
}

// Sibling @for loops sharing an item name compile fine - the row context answers
// both. A name that is one loop's ITEM and another's INDEX cannot: the emitted
// row readers share one scope, so the name would have to mean two things at once.
export function repeatBindingNameConflictDiagnostic(input: {
	readonly name: string;
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_REPEAT_BINDING_NAME_CONFLICT',
		severity: 'error',
		phase: 'public-render',
		title: 'Two @for loops give the same name two different meanings',
		message: `"${input.name}" is one @for loop's item and another @for loop's index in the same component. Rename one of them.`,
		why: 'Every @for expression in a component is compiled into readers that share one set of row bindings, so a name can bind to the row item or the row index, never to both.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message: `Rename this loop's binding - two loops may reuse a name freely as long as both use it the same way (both items, or both indexes).`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_REPEAT_BINDING_NAME_CONFLICT',
	};
}

// Spec 01-tsui-host-contract: children are an opaque compiler-owned template
// projection. Inspecting or transforming them React-style is diagnosed.
export function childrenOpacityDiagnostic(input: {
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_CHILDREN_OPAQUE',
		severity: 'error',
		phase: 'public-render',
		title: 'children cannot be inspected or transformed',
		message:
			'children is an opaque template projection: place it with {children}, wrap it, or pass it through — mapping, counting, indexing, or mutating it is not supported.',
		why: 'The compiler owns children projection; there is no render-output array to inspect, so React-style children access would silently misbehave.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{ message: 'Render {children} directly or move per-item rendering to the parent.' },
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_CHILDREN_OPAQUE',
	};
}

export const SERVER_DERIVE_UNREACHABLE_CODE = 'MARKLESS_SERVER_DERIVE_UNREACHABLE' as const;

/**
 * A `computed()` the server render reaches but cannot derive. The value it would
 * have carried is simply missing from the served HTML - an attribute reading it
 * disappears - so the refusal is loud rather than an empty attribute.
 */
export function serverDeriveUnreachableDiagnostic(input: {
	readonly name: string;
	readonly reason: 'cycle' | 'no-source';
}): CompilerDiagnostic {
	const cause =
		input.reason === 'cycle'
			? `"${input.name}" is part of a loop of computed values that read each other, so there is no order in which the server can work them out.`
			: `"${input.name}" is read while this page is rendered on the server, but the compiler has no expression to work it out from.`;
	return {
		code: SERVER_DERIVE_UNREACHABLE_CODE,
		severity: 'error',
		phase: 'public-render',
		title: 'This computed value cannot be worked out on the server',
		message: `${cause} Anything reading it would render as if the value were missing.`,
		why: 'Server rendering works each computed value out once and puts it in the state the page is served with. A value it cannot work out reads as undefined, and every attribute and piece of text built from it silently disappears from the HTML.',
		passId: PUBLIC_RENDER_PLAN_PASS_ID,
		artifactKeys: ['publicRenderModule'],
		suggestions: [
			{
				message:
					input.reason === 'cycle'
						? 'Break the loop: have one of these computed values read state directly instead of reading the other computed value.'
						: 'Compute the value from state the component can read, or pass it in as a prop.',
			},
		],
		docsUrl: `https://markless.dev/errors/${SERVER_DERIVE_UNREACHABLE_CODE}`,
	};
}

export function unsupportedRenderRootDiagnostic(input: {
	readonly message: string;
	readonly node: Node;
	readonly filename: string;
	readonly suggestion: string;
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_PUBLIC_RENDER_ROOT_UNSUPPORTED',
		severity: 'error',
		phase: 'public-render',
		title: 'This component root cannot be rendered yet',
		message: input.message,
		why: "Markless anchors each component's HTML and interactivity to a single root element. Without a supported root the component would silently render nothing, so the compiler stops with an error instead.",
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [{ message: input.suggestion }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_PUBLIC_RENDER_ROOT_UNSUPPORTED',
	};
}

export function noRenderableRootDiagnostic(input: {
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_PUBLIC_RENDER_ROOT_UNSUPPORTED',
		severity: 'warning',
		phase: 'public-render',
		title: 'No renderable component root was found',
		message:
			'No component with a TSUI template root was found, so the compiled module would render nothing.',
		why: 'The render module anchors one root component structure and its locators for resume; without a template root there is nothing to anchor.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message:
					'Export a TSUI component with an @{...} template body, or pass an explicit compiled component artifact when multiple roots exist.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_PUBLIC_RENDER_ROOT_UNSUPPORTED',
	};
}

export function unsupportedRenderBodyDiagnostic(input: {
	readonly node: Node;
	readonly filename: string;
	readonly message: string;
	readonly suggestion: string;
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_RENDER_BODY_UNSUPPORTED',
		severity: 'error',
		phase: 'public-render',
		title: 'Component body statement is not supported by the render module',
		message: input.message,
		why: 'Component bodies execute during initial render. A body statement the emitter cannot represent would otherwise be deleted from CSR and SSR output.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [{ message: input.suggestion }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_RENDER_BODY_UNSUPPORTED',
	};
}

export function undeclaredTemplateReadDiagnostic(input: {
	readonly name: string;
	readonly node: Node;
	readonly filename: string;
}): CompilerDiagnostic {
	const message = `${input.name} would throw ReferenceError when the render module runs because no prop, body declaration, module declaration, or import with that name is in scope.`;
	return {
		code: 'MARKLESS_TEMPLATE_READ_UNDECLARED',
		severity: 'error',
		phase: 'public-render',
		title: 'Template read is not declared in render scope',
		message,
		why: 'Public CSR and SSR render modules execute template expressions directly during initial render. An identifier that is not declared in the emitted render scope would crash instead of rendering HTML.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message: `Declare ${input.name} in the component body, pass it as a prop, import it, or hoist it to a module-scope declaration before reading it in the template.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_TEMPLATE_READ_UNDECLARED',
	};
}

export function conditionalComponentRootDiagnostic(input: {
	readonly node: Node;
	readonly filename: string;
	readonly componentName: string;
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_COMPONENT_ROOT_CONDITIONAL',
		severity: 'error',
		phase: 'public-render',
		title: 'Component root is conditional',
		message: `${input.componentName} has a second template return, so the public render module cannot choose one component root without deleting statement flow.`,
		why: 'Initial render executes component bodies, but resume needs one planned root with stable locators. Multiple or conditional template returns need branch records before they can render.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message:
					'Use a single root with @if/@else inside it, or return null before the one root for a guard clause.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_COMPONENT_ROOT_CONDITIONAL',
	};
}

export function elementGuardReturnUnsupportedDiagnostic(input: {
	readonly node: Node;
	readonly filename: string;
	readonly componentName: string;
}): CompilerDiagnostic {
	return {
		code: 'MARKLESS_ELEMENT_GUARD_RETURN_UNSUPPORTED',
		severity: 'error',
		phase: 'public-render',
		title: 'Element-valued guard returns are not supported',
		message: `${input.componentName} uses an element-valued guard return before its template root, so the public render plan cannot preserve both outcomes.`,
		why: 'The public render module needs one planned component root with stable locators. An earlier element-valued return creates another root whose conditional statement flow is not represented by that plan.',
		primarySpan: sourceSpan(input.node, input.filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [
			{
				message:
					'Rewrite the two outcomes as a root-level @if/@else template, or use return null when the guard should render nothing.',
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENT_GUARD_RETURN_UNSUPPORTED',
	};
}
