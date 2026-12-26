// Pass ids and their order come from the compiler's registry; only the plain-words line is ours.
import { defaultCompilerPasses } from '../../../../packages/compiler/src/pass-registry.ts';

const DOES: Readonly<Record<string, string>> = {
	'tsrx-semantic-graph': 'Reads the file into the semantic graph.',
	'state-lowering': 'Turns each read and write of state into a read and write in the graph.',
	'payload-arena': 'Plans the two records that come with the page: state and view.',
	'symbol-resolver': 'Plans one symbol for each event function and each update.',
	'render-data': 'Splits the markup into fixed HTML and the spots that change.',
	'public-render-plan': 'Collects scoped styles and plans what the render code may write.',
	'capture-analysis': 'Checks that each symbol reads only values that can be sent to the browser.',
	'protocol-state': 'Writes the state record.',
	'protocol-view': 'Writes the view record, with symbol IDs on each entry.',
	'public-render-module': 'Writes the code that renders the page, both before it is shown and in the browser.',
	'server-only-props': 'Stops the build if code that runs in the browser reads a prop, like http, that only exists before the page is shown.',
	'payload-scripts': 'Writes the markless/state and markless/view script tags.',
	'projection-arms': 'Notes each {children} inside an @if, @switch or @try part that is replaced when it changes.',
	'symbol-modules': 'Writes one file for each symbol.',
	'runtime-demand-map': 'Lists the Markless code each symbol and record needs to run.',
	'trigger-groups': 'Groups each event with the state, records and symbols it touches.',
	'symbol-resolver-module': 'Writes the code that loads a symbol by its ID.',
};

export type PassLine = { readonly id: string; readonly does: string };

export const passLines: ReadonlyArray<PassLine> = defaultCompilerPasses.map((pass) => ({
	id: pass.passId,
	does: DOES[pass.passId] ?? pass.description,
}));

export const describedPassIds: ReadonlyArray<string> = Object.keys(DOES);
