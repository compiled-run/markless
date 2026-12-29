import { analyzeModule, type AnalyzedModule } from '@markless/compiler';
import { readTextFiles } from './build/folder-files.ts';
import type { DevErrorPlace } from './dev-error/index.ts';

// Names the page's first drawing lacks: neither Node nor a Worker defines them.
// prettier-ignore
const BROWSER_ONLY_GLOBALS: ReadonlySet<string> = new Set([
	'window', 'document', 'localStorage', 'sessionStorage', 'location', 'history', 'navigator',
	'screen', 'visualViewport', 'innerWidth', 'innerHeight', 'outerWidth', 'outerHeight',
	'devicePixelRatio', 'scrollX', 'scrollY', 'pageXOffset', 'pageYOffset', 'matchMedia',
	'getComputedStyle', 'getSelection', 'requestAnimationFrame', 'cancelAnimationFrame',
	'requestIdleCallback', 'cancelIdleCallback', 'scrollTo', 'scrollBy', 'alert', 'confirm',
	'prompt', 'indexedDB', 'cookieStore', 'speechSynthesis', 'customElements', 'Image', 'Audio',
	'Option', 'DOMParser', 'XMLSerializer', 'XMLHttpRequest', 'FileReader', 'Notification',
	'MutationObserver', 'IntersectionObserver', 'ResizeObserver', 'Node', 'Element', 'HTMLElement',
	'SVGElement', 'AudioContext', 'MediaRecorder', 'SpeechRecognition',
]);

export async function browserGlobalInFile(place: DevErrorPlace): Promise<string | undefined> {
	const source = (await readTextFiles([place.filename])).get(place.filename);
	return source === undefined ? undefined : browserGlobalAt(source, place);
}

/** The browser's own global that the code at this place reads, when the file declares no such name. */
export function browserGlobalAt(
	source: string,
	{ filename, line, column }: DevErrorPlace,
): string | undefined {
	let module: AnalyzedModule;
	try {
		module = analyzeModule(source, { path: filename });
	} catch {
		return undefined;
	}
	const lines = source.split('\n');
	const start = lines.slice(0, line - 1).reduce((length, text) => length + text.length + 1, 0);
	const end = start + (lines[line - 1]?.length ?? 0);
	const at = start + column - 1;
	const onLine = module.references.filter(
		({ name, node, binding, inTypePosition }) =>
			binding === null &&
			!inTypePosition &&
			BROWSER_ONLY_GLOBALS.has(name) &&
			node.start >= start &&
			node.start < end,
	);
	// Compiled code can put an expression's place at its start rather than at the name in it.
	return (onLine.find(({ node }) => node.start >= at) ?? onLine.at(-1))?.name;
}
