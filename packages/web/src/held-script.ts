import type { InlineResumerSourceVariants } from './inline/resumer.ts';
import { INLINE_RESUMER_PAGE_TOKEN } from './inline/page-token.ts';

/** On a script served as references: the file holding every text a build's inline scripts are made of. */
export const HELD_SCRIPT_ATTRIBUTE = 'data-markless-held';
/** On a script served whole: the same file, then where each of those texts sits in this one (`file#index.start.length,…`). */
export const HELD_TEXTS_ATTRIBUTE = 'data-markless-texts';
/** A page fetch sends its document's HELD_TEXTS_ATTRIBUTE values: a script needing another text comes whole. */
export const HELD_TEXTS_HEADER = 'x-markless-texts';

// A control character marks a reference: JSON escapes it and no build script holds it.
const MARK = '\u0001';
const OPEN = `(h=>{let s=document.currentScript;import(s.getAttribute("${HELD_SCRIPT_ATTRIBUTE}")).then(m=>m.runHeldScript(s,h))})(`;

/** What a browser needs to read a `referringScript`: its attribute, where its JSON text starts, and the mark around a reference. */
export const HELD_REFERENCES = [HELD_SCRIPT_ATTRIBUTE, OPEN.length, MARK] as const;

/** Text a script element can hold. */
export function escapeInlineScript(value: string): string {
	return value.replace(/<\/script/gi, '<\\/script');
}

// A reference and its place in the page's list cost about as much as this many characters.
const SHORT = 16;

function eachSource(
	sources: InlineResumerSourceVariants,
	visit: (text: string) => string,
): InlineResumerSourceVariants {
	const { wakes, census } = sources;
	// The boots are given the loader and the census as they stand, and those that cancel events share a body: each text is held once.
	const seen = new Map<string, string>();
	const once = (text: string) => {
		if (!seen.has(text)) seen.set(text, visit(text));
		return seen.get(text)!;
	};
	const shared = [wakes?.moduleLoader, census].filter((text) => text !== undefined);
	const boot = (text: string, at = 0): string =>
		at < shared.length
			? text.split(shared[at]!).map((part) => boot(part, at + 1)).join(once(shared[at]!))
			: text
					.split(INLINE_RESUMER_PAGE_TOKEN)
					.map((part) => (part.length > SHORT ? once(part) : part))
					.join(INLINE_RESUMER_PAGE_TOKEN);
	const optional = (text: string | undefined) => (text === undefined ? undefined : visit(text));
	return {
		debug: sources.debug,
		executionLog: sources.executionLog,
		file: sources.file,
		census,
		event: boot(sources.event),
		syncPolicy: boot(sources.syncPolicy),
		markPolicy: sources.markPolicy && boot(sources.markPolicy),
		graphSyncPolicyOwner: boot(sources.graphSyncPolicyOwner),
		// Only a document with several islands serves it, and no island arrives in one.
		graphSyncPolicyConsumer: sources.graphSyncPolicyConsumer,
		defer: optional(sources.defer),
		wakes: wakes && {
			selfWake: visit(wakes.selfWake),
			returnWake: visit(wakes.returnWake),
			storageWake: visit(wakes.storageWake),
			moduleLoader: once(wakes.moduleLoader),
			// Only a page rendered ahead of time serves it, in a whole document.
			storagePaint: wakes.storagePaint,
		},
		globalRelay: optional(sources.globalRelay),
		// Few pages have a drag, so one that does carries these itself and no other page's file grows.
		dragData: sources.dragData,
		lateCapture: sources.lateCapture,
		// Only a whole document serves these.
		earlyCapture: sources.earlyCapture,
		earlyPolicy: sources.earlyPolicy,
		refilledFields: sources.refilledFields,
		fieldCapture: optional(sources.fieldCapture),
		inPlaceCheck: optional(sources.inPlaceCheck),
		inPlaceNavigation: optional(sources.inPlaceNavigation),
	};
}

const textsBySources = new WeakMap<InlineResumerSourceVariants, readonly string[]>();

/** The texts a build's inline scripts are assembled from, in the order `referencedSources` numbers them. */
export function heldScriptTexts(sources: InlineResumerSourceVariants): readonly string[] {
	let held = textsBySources.get(sources);
	if (!held) {
		const texts: string[] = [];
		eachSource(sources, (text) => (texts.push(escapeInlineScript(text)), text));
		textsBySources.set(sources, (held = texts));
	}
	return held;
}

const referencesBySources = new WeakMap<InlineResumerSourceVariants, InlineResumerSourceVariants>();

/** The same sources, each text replaced by a reference to its place in `heldScriptTexts`. */
export function referencedSources(
	sources: InlineResumerSourceVariants,
): InlineResumerSourceVariants {
	let named = referencesBySources.get(sources);
	if (!named) {
		let at = 0;
		named = eachSource(sources, () => `${MARK}${at++}${MARK}`);
		referencesBySources.set(sources, named);
	}
	return named;
}

/** The module at the file the attributes name. */
export function heldScriptsModule(sources: InlineResumerSourceVariants): string {
	return `export const heldScripts=${JSON.stringify(heldScriptTexts(sources))};export const runHeldScript=(${heldScriptRunner.toString()})(heldScripts);`;
}

// Self-contained: the module embeds its source.
function heldScriptRunner(texts: readonly string[]) {
	return (script: HTMLScriptElement, text: string): void => {
		const whole = document.createElement('script');
		for (const { name, value } of script.attributes) whole.setAttribute(name, value);
		whole.textContent = text
			.split('\u0001')
			.map((part, index) => (index % 2 ? texts[+part]! : part))
			.join('');
		script.replaceWith(whole);
	};
}

export type InlineScript = {
	readonly attribute?: readonly [name: string, value: string];
	readonly text: string;
};

/** A script in a page swapped into a document: run as it stands, it fetches the texts itself. */
export function referringScript(source: string, file: string): InlineScript {
	if (!source.includes(MARK)) return { text: escapeInlineScript(source) };
	return {
		attribute: [HELD_SCRIPT_ATTRIBUTE, file],
		text: `${OPEN}${JSON.stringify(escapeInlineScript(source))})`,
	};
}

/** A script in a whole document, where it holds its texts for the pages swapped in later. */
export function holdingScript(
	source: string,
	file: string,
	texts: readonly string[],
): InlineScript {
	return withTexts(escapeInlineScript(source), file, texts)!;
}

// Undefined while a text the script names is not held.
function withTexts(
	source: string,
	file: string,
	texts: Readonly<Record<number, string | undefined>>,
): InlineScript | undefined {
	const places: string[] = [];
	let text = '';
	for (const [index, part] of source.split(MARK).entries()) {
		const held = index % 2 ? texts[+part] : part;
		if (held === undefined) return undefined;
		if (index % 2) places.push(`${part}.${text.length}.${held.length}`);
		text += held;
	}
	return places.length
		? { attribute: [HELD_TEXTS_ATTRIBUTE, `${file}#${places.join()}`], text }
		: { text };
}

/** True when a document that sent `header` can write out every reference in `source`. */
export function holdsReferences(header: string, source: string, file: string): boolean {
	const held = new Set(
		header.split(' ').flatMap((attribute) => {
			const [from, places] = attribute.split('#');
			return from === file && places ? places.split(',').map((place) => place.split('.')[0]) : [];
		}),
	);
	return source.split(MARK).every((part, index) => index % 2 === 0 || held.has(part));
}
