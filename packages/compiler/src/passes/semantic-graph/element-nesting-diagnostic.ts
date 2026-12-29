import type { SemanticGraphDiagnostic, SourceSpan } from '../../artifacts.ts';
import { impliedBetween, type BrokenNesting } from '../../html-nesting.ts';
import type { NestedElement } from './element-nesting.ts';

const BROKEN_NESTING_CODE = 'MARKLESS_ELEMENT_NESTING_BROKEN';

type Broken = {
	readonly rule: BrokenNesting['rule'];
	readonly inner: NestedElement;
	readonly outer: NestedElement;
	/** The module being compiled. */
	readonly filename: string;
	readonly span: SourceSpan | undefined;
	/** The component whose element `inner` is, where it is placed. */
	readonly drawnBy?: string;
};

export function brokenNestingDiagnostic(input: Broken): SemanticGraphDiagnostic {
	const { inner, outer, drawnBy } = input;
	const itself =
		drawnBy !== undefined &&
		inner.tag === outer.tag &&
		String(inner.place) === String(outer.place);
	const innerName = `\`<${inner.tag}>\`${writtenAt(inner, input.filename)}`;
	const outerName = `\`<${outer.tag}>\`${writtenAt(outer, input.filename)}`;
	const holder = `${inner.tag === outer.tag ? 'another' : article(outer.tag)} ${outerName}`;
	const draws = drawnBy
		? `This \`<${drawnBy}>\` draws ${article(inner.tag)} ${innerName}`
		: `This ${innerName} is`;
	const nested = itself
		? `This \`<${drawnBy}>\` draws the same ${innerName} again inside the outer one`
		: `${draws} inside ${holder}`;
	return {
		code: BROKEN_NESTING_CODE,
		severity: 'warning',
		phase: 'semantic-graph',
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		// Names the elements: where a build has several of these, it lists the titles only.
		title: nested,
		message: `${nested}. ${effect(input)}`,
		why: 'A browser moves an element out of one that cannot hold it, without a message. A row can then stay after it is removed, and a press can do nothing. Put the inner element where the outer one allows it: items in an `<li>` get a `<ul>` of their own, a `<p>` that holds a block becomes a `<div>`, two links, buttons or forms stand beside each other, and table rows go in a `<tbody>`.',
		...(input.span ? { primarySpan: input.span } : {}),
		suggestions: [{ message: advice(input) }],
		docsUrl: `https://markless.dev/errors/${BROKEN_NESTING_CODE}`,
	};
}

const article = (tag: string): string => (/^[aeio]|^(h[1-6r]|li)/.test(tag) ? 'an' : 'a');

function effect({ rule, inner, outer }: Broken): string {
	switch (rule) {
		case 'form':
			return 'The browser leaves the inner `<form>` out, so its fields belong to the outer one.';
		case 'in-table':
			return inner.tag === 'form'
				? 'The browser keeps that `<form>` empty and puts its content beside it.'
				: `The browser moves the \`<${inner.tag}>\` out, in front of the table.`;
		case 'table-part': {
			const between = impliedBetween(inner.tag, outer.tag);
			return between
				? `The browser puts a \`<${between}>\` between them that your code does not have.`
				: `The browser takes the \`<${inner.tag}>\` out of the \`<${outer.tag}>\`.`;
		}
		default:
			return `The browser ends the outer \`<${outer.tag}>\` there and puts the inner one beside it.`;
	}
}

const PART_HOLDERS: Readonly<Record<string, string>> = {
	tr: 'a `<tbody>`, `<thead>` or `<tfoot>`',
	td: 'a `<tr>`',
	th: 'a `<tr>`',
	col: 'a `<colgroup>`',
};

function advice({ rule, inner, outer }: Broken): string {
	switch (rule) {
		case 'list-item':
			return 'Give the inner items a list of their own: put a `<ul>` or `<ol>` around them, inside the outer `<li>`.';
		case 'definition':
			return `End the \`<${outer.tag}>\` before the \`<${inner.tag}>\`, or put a \`<dl>\` around the inner one.`;
		case 'paragraph':
			return `Make the outer \`<p>\` a \`<div>\`, or end the \`<p>\` before the \`<${inner.tag}>\`. A \`<p>\` holds text and elements within a line, such as \`<span>\` and \`<a>\`.`;
		case 'heading':
			return `End the \`<${outer.tag}>\` before the \`<${inner.tag}>\`. For a smaller line inside a heading, use a \`<span>\`.`;
		case 'link':
			return 'Put the two links beside each other, in a `<div>` for example.';
		case 'button':
			return 'Put the two buttons beside each other, in a `<div>` for example.';
		case 'form':
			return 'Put the two forms beside each other. A field or button elsewhere on the page can belong to a form through its `form` attribute, which names the id of the form.';
		case 'in-table':
			return inner.tag === 'form'
				? 'Put the `<form>` around the whole table, or inside one `<td>`.'
				: `Put the \`<${inner.tag}>\` inside a \`<td>\` or \`<th>\`, or outside the table.`;
		case 'table-part':
			return `Put the \`<${inner.tag}>\` directly in ${PART_HOLDERS[inner.tag] ?? 'a `<table>`'}${outer.tag === 'table' && inner.tag === 'tr' ? ', inside the `<table>`' : ''}.`;
	}
}

function writtenAt({ place }: NestedElement, filename: string): string {
	return place ? ` (${relativeTo(filename, place[1] ?? filename)}:${place[0]})` : '';
}

/** `file` as seen from the folder of `from`. */
function relativeTo(from: string, file: string): string {
	const base = from.split('/').slice(0, -1);
	const parts = file.split('/');
	let shared = 0;
	while (shared < base.length && shared < parts.length - 1 && base[shared] === parts[shared])
		shared++;
	return [...base.slice(shared).map(() => '..'), ...parts.slice(shared)].join('/');
}
